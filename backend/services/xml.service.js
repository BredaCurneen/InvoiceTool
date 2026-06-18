const axios = require('axios');
const { getValidAccessToken } = require('./auth.service');

function zohoApiUrl() {
  const region = process.env.ZOHO_REGION || 'com';
  const domains = {
    com:    'https://www.zohoapis.com/invoice/v3',
    eu:     'https://www.zohoapis.eu/invoice/v3',
    in:     'https://www.zohoapis.in/invoice/v3',
    'com.au': 'https://www.zohoapis.com.au/invoice/v3',
    jp:     'https://www.zohoapis.jp/invoice/v3',
    ca:     'https://www.zohoapis.ca/invoice/v3',
    'com.cn': 'https://www.zohoapis.com.cn/invoice/v3',
    sa:     'https://www.zohoapis.sa/invoice/v3',
  };
  return domains[region] || domains.com;
}

// ── computeEN16931Totals ──────────────────────────────────────────────────────
//
// THE authoritative EN16931 tax computation.  Takes the original FRONTEND
// line_items[] (tax_rate, tax_category) — never Zoho's API response.
//
// Why not Zoho? Zoho's GET /invoices/:id returns tax_percentage: 0 on every
// line when the invoice was created with a raw percentage rather than a
// configured Zoho tax ID.  That is why the XML showed all lines as Z, 0%.
//
// Call sites:
//   1. POST /invoices/create  (in invoice.controller.js → createInvoice)
//   2. POST /invoices/xml/:invoiceId  (in invoice.controller.js → getInvoiceXml)
//
// @param {Array<{ rate, quantity, tax_rate?, tax_category? }>} lineItems
// @returns {{
//   taxSubtotals: Array<{ taxCategory, taxRate, taxableAmount, taxAmount }>,
//   taxTotal: number,
//   lineExtensionAmount: number,
//   taxExclusiveAmount: number,
//   taxInclusiveAmount: number,
//   payableAmount: number,
// }}

function computeEN16931Totals(lineItems) {
  const map = new Map();
  let lineExtensionTotal = 0;

  for (const item of lineItems) {
    const lineAmt     = +(item.rate * item.quantity);
    lineExtensionTotal += lineAmt;

    const taxRate     = +(item.tax_rate     ?? 0);
    const taxCategory =   item.tax_category ?? 'S';
    const key         = `${taxCategory}:${taxRate}`;

    if (!map.has(key)) {
      map.set(key, { taxCategory, taxRate, taxableAmount: 0, taxAmount: 0 });
    }
    const b = map.get(key);
    b.taxableAmount += lineAmt;
    b.taxAmount     += lineAmt * (taxRate / 100);
  }

  const taxSubtotals = Array.from(map.values()).map(b => ({
    taxCategory:   b.taxCategory,
    taxRate:       b.taxRate,
    taxableAmount: +b.taxableAmount.toFixed(2),
    taxAmount:     +b.taxAmount.toFixed(2),
  }));

  const taxTotal            = +taxSubtotals.reduce((s, b) => s + b.taxAmount, 0).toFixed(2);
  const lineExtensionAmount = +lineExtensionTotal.toFixed(2);
  const taxExclusiveAmount  = lineExtensionAmount;
  const taxInclusiveAmount  = +(lineExtensionAmount + taxTotal).toFixed(2);
  const payableAmount       = taxInclusiveAmount;

  return {
    taxSubtotals,
    taxTotal,
    lineExtensionAmount,
    taxExclusiveAmount,
    taxInclusiveAmount,
    payableAmount,
  };
}

// ── buildInvoiceJson ──────────────────────────────────────────────────────────
//
// Combines:
//   • zohoInvoice  — header data fetched from Zoho (dates, customer, IDs)
//   • frontendLines — original line_items[] from the Angular payload
//   • totals        — output of computeEN16931Totals(frontendLines)
//
// Zoho data is used for IDENTITY (who, when, what number).
// Frontend data is used for TAX (what rate, what category).

function buildInvoiceJson(zohoInvoice, frontendLines, totals) {
  const currency = zohoInvoice.currency_code || 'EUR';

  return {
    customizationId:     'urn:cen.eu:en16931:2017',
    profileId:           'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
    id:                  zohoInvoice.invoice_number,
    issueDate:           zohoInvoice.date,
    dueDate:             zohoInvoice.due_date || zohoInvoice.date,
    invoiceTypeCode:     '380',
    invoiceCurrencyCode: currency,
    buyerReference:      zohoInvoice.customer_name || '',

    supplier: {
      endpointId:     process.env.SUPPLIER_ENDPOINT_ID     || '1234567890123',
      endpointScheme: process.env.SUPPLIER_ENDPOINT_SCHEME || '0088',
      name:           process.env.SUPPLIER_NAME            || 'Your Company',
      street:         process.env.SUPPLIER_STREET          || '',
      city:           process.env.SUPPLIER_CITY            || '',
      postal:         process.env.SUPPLIER_POSTAL          || '',
      country:        process.env.SUPPLIER_COUNTRY         || 'IE',
      vatNumber:      process.env.SUPPLIER_VAT             || null,
      legalName:      process.env.SUPPLIER_NAME            || 'Your Company',
    },

    customer: {
      endpointId:     zohoInvoice.customer_id || '1234567890123',
      endpointScheme: '0088',
      name:           zohoInvoice.customer_name || 'Customer',
      street:         zohoInvoice.billing_address?.address || '',
      city:           zohoInvoice.billing_address?.city    || '',
      postal:         zohoInvoice.billing_address?.zip     || '',
      country:        zohoInvoice.billing_address?.country_code || 'IE',
      legalName:      zohoInvoice.customer_name || 'Customer',
    },

    // BT-110 / BG-23 — from computeEN16931Totals, not from Zoho
    taxTotal:     totals.taxTotal,
    taxSubtotals: totals.taxSubtotals,

    // BT-106, BT-109, BT-112, BT-115 — from computeEN16931Totals, not from Zoho
    legalMonetaryTotal: {
      lineExtensionAmount: totals.lineExtensionAmount,
      taxExclusiveAmount:  totals.taxExclusiveAmount,
      taxInclusiveAmount:  totals.taxInclusiveAmount,
      payableAmount:       totals.payableAmount,
    },

    // BG-25 — use frontendLines so tax_category + tax_rate are correct.
    // Zoho preserves line order from creation, so index-to-index mapping is safe.
    invoiceLines: frontendLines.map((item, i) => ({
      id:                  String(i + 1),
      quantity:            item.quantity ?? 1,
      unitCode:            'EA',
      lineExtensionAmount: +(item.rate * item.quantity).toFixed(2),
      name:                item.name || 'Item',
      taxCategory:         item.tax_category ?? 'S',
      taxRate:             +(item.tax_rate    ?? 0),
      priceAmount:         +(item.rate        ?? 0),
    })),
  };
}

// ── invoiceFromJson ───────────────────────────────────────────────────────────
//
// Converts a camelCase EN16931 intermediate object into the cbc:/cac: UBL
// namespace structure expected by @e-invoice-eu/core's InvoiceService.generate().

function invoiceFromJson(data) {
  const cur = data.invoiceCurrencyCode;
  const amt = n => String((+n).toFixed(2));

  const supplierTaxScheme = data.supplier.vatNumber
    ? { 'cac:PartyTaxScheme': [{ 'cbc:CompanyID': data.supplier.vatNumber, 'cac:TaxScheme': { 'cbc:ID': 'VAT' } }] }
    : {};

  return {
    'ubl:Invoice': {
      'cbc:CustomizationID': data.customizationId,
      'cbc:ProfileID':       data.profileId,
      'cbc:ID':              data.id,
      'cbc:IssueDate':       data.issueDate,
      'cbc:DueDate':         data.dueDate,
      'cbc:InvoiceTypeCode': data.invoiceTypeCode,
      'cbc:DocumentCurrencyCode': cur,
      'cbc:BuyerReference':  data.buyerReference,

      'cac:AccountingSupplierParty': {
        'cac:Party': {
          'cbc:EndpointID':          data.supplier.endpointId,
          'cbc:EndpointID@schemeID': data.supplier.endpointScheme,
          'cac:PartyName':           { 'cbc:Name': data.supplier.name },
          'cac:PostalAddress': {
            'cbc:StreetName': data.supplier.street,
            'cbc:CityName':   data.supplier.city,
            'cbc:PostalZone': data.supplier.postal,
            'cac:Country':    { 'cbc:IdentificationCode': data.supplier.country },
          },
          ...supplierTaxScheme,
          'cac:PartyLegalEntity': { 'cbc:RegistrationName': data.supplier.legalName },
        },
      },

      'cac:AccountingCustomerParty': {
        'cac:Party': {
          'cbc:EndpointID':          data.customer.endpointId,
          'cbc:EndpointID@schemeID': data.customer.endpointScheme,
          'cac:PartyName':           { 'cbc:Name': data.customer.name },
          'cac:PostalAddress': {
            'cbc:StreetName': data.customer.street,
            'cbc:CityName':   data.customer.city,
            'cbc:PostalZone': data.customer.postal,
            'cac:Country':    { 'cbc:IdentificationCode': data.customer.country },
          },
          'cac:PartyLegalEntity': { 'cbc:RegistrationName': data.customer.legalName },
        },
      },

      // One cac:TaxSubtotal per BG-23 bucket
      'cac:TaxTotal': [{
        'cbc:TaxAmount':            amt(data.taxTotal),
        'cbc:TaxAmount@currencyID': cur,
        'cac:TaxSubtotal': data.taxSubtotals.map(s => ({
          'cbc:TaxableAmount':             amt(s.taxableAmount),
          'cbc:TaxableAmount@currencyID':  cur,
          'cbc:TaxAmount':                 amt(s.taxAmount),
          'cbc:TaxAmount@currencyID':      cur,
          'cac:TaxCategory': {
            'cbc:ID':      s.taxCategory,
            'cbc:Percent': String(s.taxRate),
            'cac:TaxScheme': { 'cbc:ID': 'VAT' },
          },
        })),
      }],

      'cac:LegalMonetaryTotal': {
        'cbc:LineExtensionAmount':            amt(data.legalMonetaryTotal.lineExtensionAmount),
        'cbc:LineExtensionAmount@currencyID': cur,
        'cbc:TaxExclusiveAmount':             amt(data.legalMonetaryTotal.taxExclusiveAmount),
        'cbc:TaxExclusiveAmount@currencyID':  cur,
        'cbc:TaxInclusiveAmount':             amt(data.legalMonetaryTotal.taxInclusiveAmount),
        'cbc:TaxInclusiveAmount@currencyID':  cur,
        'cbc:PayableAmount':                  amt(data.legalMonetaryTotal.payableAmount),
        'cbc:PayableAmount@currencyID':       cur,
      },

      'cac:InvoiceLine': data.invoiceLines.map(line => ({
        'cbc:ID':                             String(line.id),
        'cbc:InvoicedQuantity':               String(line.quantity),
        'cbc:InvoicedQuantity@unitCode':      line.unitCode,
        'cbc:LineExtensionAmount':            amt(line.lineExtensionAmount),
        'cbc:LineExtensionAmount@currencyID': cur,
        'cac:Item': {
          'cbc:Name': line.name,
          'cac:ClassifiedTaxCategory': {
            'cbc:ID':      line.taxCategory,
            'cbc:Percent': String(line.taxRate),
            'cac:TaxScheme': { 'cbc:ID': 'VAT' },
          },
        },
        'cac:Price': {
          'cbc:PriceAmount':            amt(line.priceAmount),
          'cbc:PriceAmount@currencyID': cur,
        },
      })),
    },
  };
}

// ── getInvoiceXml ─────────────────────────────────────────────────────────────
//
// Fetches Zoho invoice header data, then generates EN16931 UBL XML using the
// ORIGINAL frontend line_items for tax computation (not Zoho's response).
//
// CALL SITE — invoice.controller.js → getInvoiceXml handler:
//   const xml = await xmlService.getInvoiceXml(invoiceId, req.body.line_items);
//
// @param {string} invoiceId     Zoho internal invoice ID
// @param {Array}  frontendLines Original line_items[] from the Angular POST body

async function getInvoiceXml(invoiceId, frontendLines) {
  if (!Array.isArray(frontendLines) || frontendLines.length === 0) {
    throw new Error('line_items are required to generate EN16931 XML with correct tax data');
  }

  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not set in .env');
  }

  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Could not obtain a valid Zoho access token — check ZOHO_REFRESH_TOKEN in .env');
  }

  const { data } = await axios.get(`${zohoApiUrl()}/invoices/${invoiceId}`, {
    params:  { organization_id: orgId },
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });

  if (data.code !== 0) {
    throw new Error(data.message || `Zoho invoice fetch failed (code ${data.code})`);
  }

  // *** computeEN16931Totals called here — uses frontendLines, not Zoho data ***
  const totals      = computeEN16931Totals(frontendLines);
  const invoiceJson = buildInvoiceJson(data.invoice, frontendLines, totals);
  const ublData     = invoiceFromJson(invoiceJson);

  const { InvoiceService } = require('@e-invoice-eu/core');
  const invoiceService = new InvoiceService(console);
  return invoiceService.generate(ublData, { format: 'UBL', lang: 'en-us' });
}

module.exports = { getInvoiceXml, computeEN16931Totals, buildInvoiceJson, invoiceFromJson };
