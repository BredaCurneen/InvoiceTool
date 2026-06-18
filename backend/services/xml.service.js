const axios = require('axios');
const { getValidAccessToken } = require('./auth.service');

function zohoApiUrl() {
  const region = process.env.ZOHO_REGION || 'com';
  const domains = {
    com: 'https://www.zohoapis.com/invoice/v3',
    eu: 'https://www.zohoapis.eu/invoice/v3',
    in: 'https://www.zohoapis.in/invoice/v3',
    'com.au': 'https://www.zohoapis.com.au/invoice/v3',
    jp: 'https://www.zohoapis.jp/invoice/v3',
    ca: 'https://www.zohoapis.ca/invoice/v3',
    'com.cn': 'https://www.zohoapis.com.cn/invoice/v3',
    sa: 'https://www.zohoapis.sa/invoice/v3',
  };

  return domains[region] || domains.com;
}


/**
 * Derives the EN16931 tax category code from Zoho's tax_name and tax_percentage.
 *
 * Zoho does not return structured category data, so we infer from the tax name:
 *   "exempt" / "vat exempt"  → E  (Exempt from VAT)
 *   "reverse"                → AE (Intra-community / reverse charge)
 *   percentage > 0           → S  (Standard rate)
 *   everything else          → Z  (Zero-rated)
 *
 * @param {string|undefined} taxName  Zoho line item tax_name field
 * @param {number}           taxPct   Zoho line item tax_percentage field
 * @returns {'S'|'Z'|'E'|'AE'}
 */
function deriveTaxCategory(taxName, taxPct) {
  const name = (taxName || '').toLowerCase();
  if (name.includes('reverse')) return 'AE';
  if (name.includes('exempt')) return 'E';
  return taxPct > 0 ? 'S' : 'Z';
}

/**
 * Maps a Zoho Invoice API response object to the EN16931 UBL invoice data model
 * expected by @e-invoice-eu/core's InvoiceService.generate().
 *
 * Supplier identity is read from SUPPLIER_* env vars so no secrets are hardcoded.
 */
function mapZohoToUbl(invoice) {
  const currency = invoice.currency_code || 'EUR';
  const subTotal = +(invoice.sub_total ?? invoice.total ?? 0);
  const taxTotal = +(invoice.tax_total ?? 0);
  const total = +(invoice.total ?? 0);

  // Derive the dominant invoice-level tax category from the first line item that has tax.
  const firstTaxedLine = (invoice.line_items || []).find(l => (l.tax_percentage ?? 0) > 0);
  const invoiceTaxCategoryId = firstTaxedLine
    ? deriveTaxCategory(firstTaxedLine.tax_name, firstTaxedLine.tax_percentage)
    : 'Z';
  const invoiceTaxPct = taxTotal > 0 && subTotal > 0
    ? ((taxTotal / subTotal) * 100).toFixed(2)
    : '0';

  const lines = (invoice.line_items || []).map((item, i) => {
    const lineAmount = (+(item.item_total ?? item.rate * item.quantity)).toFixed(2);
    const taxPct = +(item.tax_percentage ?? 0);
    const catId = deriveTaxCategory(item.tax_name, taxPct);
    return {
      'cbc:ID': String(i + 1),
      'cbc:InvoicedQuantity': String(item.quantity ?? 1),
      'cbc:InvoicedQuantity@unitCode': 'EA',
      'cbc:LineExtensionAmount': lineAmount,
      'cbc:LineExtensionAmount@currencyID': currency,
      'cac:Item': {
        'cbc:Name': item.name || 'Item',
        'cac:ClassifiedTaxCategory': {
          'cbc:ID': catId,
          'cbc:Percent': String(taxPct),
          'cac:TaxScheme': { 'cbc:ID': 'VAT' },
        },
      },
      'cac:Price': {
        'cbc:PriceAmount': String(+(item.rate ?? 0).toFixed(2)),
        'cbc:PriceAmount@currencyID': currency,
      },
    };
  });

  const supplierTaxScheme = process.env.SUPPLIER_VAT
    ? { 'cac:PartyTaxScheme': [{ 'cbc:CompanyID': process.env.SUPPLIER_VAT, 'cac:TaxScheme': { 'cbc:ID': 'VAT' } }] }
    : {};

  return {
    'ubl:Invoice': {
      'cbc:CustomizationID': 'urn:cen.eu:en16931:2017',
      'cbc:ProfileID': 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
      'cbc:ID': invoice.invoice_number,
      'cbc:IssueDate': invoice.date,
      'cbc:DueDate': invoice.due_date || invoice.date,
      'cbc:InvoiceTypeCode': '380',
      'cbc:DocumentCurrencyCode': currency,
      'cbc:BuyerReference': invoice.customer_name || '',
'cac:AccountingSupplierParty': {
  'cac:Party': {
    'cbc:EndpointID': process.env.SUPPLIER_ENDPOINT_ID || '1234567890123',
    'cbc:EndpointID@schemeID': process.env.SUPPLIER_ENDPOINT_SCHEME || '0088',


    'cac:PartyName': { 'cbc:Name': process.env.SUPPLIER_NAME || 'Your Company' },
    'cac:PostalAddress': {
      'cbc:StreetName': process.env.SUPPLIER_STREET || '',
      'cbc:CityName': process.env.SUPPLIER_CITY || '',
      'cbc:PostalZone': process.env.SUPPLIER_POSTAL || '',
      'cac:Country': { 'cbc:IdentificationCode': process.env.SUPPLIER_COUNTRY || 'IE' },
    },
    ...supplierTaxScheme,
    'cac:PartyLegalEntity': {
      'cbc:RegistrationName': process.env.SUPPLIER_NAME || 'Your Company',
    },
  },
},

'cac:AccountingCustomerParty': {
  'cac:Party': {
    'cbc:EndpointID': invoice.customer_id || '1234567890123',
    'cbc:EndpointID@schemeID': '0088',


    'cac:PartyName': { 'cbc:Name': invoice.customer_name || 'Customer' },
    'cac:PostalAddress': {
      'cbc:StreetName': invoice.billing_address?.address || '',
      'cbc:CityName': invoice.billing_address?.city || '',
      'cbc:PostalZone': invoice.billing_address?.zip || '',
      'cac:Country': {
        'cbc:IdentificationCode': invoice.billing_address?.country_code || 'IE',
      },
    },
    'cac:PartyLegalEntity': {
      'cbc:RegistrationName': invoice.customer_name || 'Customer',
    },
  },
},

      'cac:TaxTotal': [{
        'cbc:TaxAmount': taxTotal.toFixed(2),
        'cbc:TaxAmount@currencyID': currency,
        'cac:TaxSubtotal': [{
          'cbc:TaxableAmount': subTotal.toFixed(2),
          'cbc:TaxableAmount@currencyID': currency,
          'cbc:TaxAmount': taxTotal.toFixed(2),
          'cbc:TaxAmount@currencyID': currency,
          'cac:TaxCategory': {
            'cbc:ID': invoiceTaxCategoryId,
            'cbc:Percent': invoiceTaxPct,
            'cac:TaxScheme': { 'cbc:ID': 'VAT' },
          },
        }],
      }],
      'cac:LegalMonetaryTotal': {
        'cbc:LineExtensionAmount': subTotal.toFixed(2),
        'cbc:LineExtensionAmount@currencyID': currency,
        'cbc:TaxExclusiveAmount': subTotal.toFixed(2),
        'cbc:TaxExclusiveAmount@currencyID': currency,
        'cbc:TaxInclusiveAmount': total.toFixed(2),
        'cbc:TaxInclusiveAmount@currencyID': currency,
        'cbc:PayableAmount': total.toFixed(2),
        'cbc:PayableAmount@currencyID': currency,
      },
      'cac:InvoiceLine': lines,
    },
  };
}

/**
 * Fetches a Zoho invoice by its internal invoiceId, maps it to EN16931,
 * and returns UBL XML produced by @e-invoice-eu/core.
 *
 * NOTE: @e-invoice-eu/core exports InvoiceService — there is no UblInvoice export.
 * Correct usage:
 *   const { InvoiceService } = require('@e-invoice-eu/core');
 *   const svc = new InvoiceService(console);
 *   const xml = await svc.generate(ublData, { format: 'UBL', lang: 'en-us' });
 *
 * @param {string} invoiceId  Zoho internal invoice ID (e.g. "1234567890123456789")
 * @returns {Promise<string>}  UBL 2.1 XML string
 */
async function getInvoiceXml(invoiceId) {
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not set in .env');
  }

  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Could not obtain a valid Zoho access token — check ZOHO_REFRESH_TOKEN in .env');
  }

const { data } = await axios.get(`${zohoApiUrl()}/invoices/${invoiceId}`, {
  params: { organization_id: orgId },
  headers: { Authorization: `Zoho-oauthtoken ${token}` },
});


  if (data.code !== 0) {
    throw new Error(data.message || `Zoho invoice fetch failed (code ${data.code})`);
  }

  const ublData = mapZohoToUbl(data.invoice);

  const { InvoiceService } = require('@e-invoice-eu/core');
  const invoiceService = new InvoiceService(console);
  const xml = await invoiceService.generate(ublData, { format: 'UBL', lang: 'en-us' });

  return xml;
}

module.exports = { getInvoiceXml, mapZohoToUbl };
