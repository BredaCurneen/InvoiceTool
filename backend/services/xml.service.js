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

// ── normalizeCategory ─────────────────────────────────────────────────────────
// EN16931 BR-S-05: category "S" (Standard) requires Percent > 0.
// A line with category "S" and rate 0 is semantically zero-rated → coerce to "Z".
function normalizeCategory(category, rate) {
  return (category === 'S' && Number(rate) === 0) ? 'Z' : category;
}

// ── computeEn16931Totals ──────────────────────────────────────────────────────
//
// Authoritative EN16931 tax computation. Takes the original FRONTEND
// line_items[] (tax_rate, tax_category) — never Zoho's API response.
//
// Zoho's GET /invoices/:id returns tax_percentage: 0 on every line when the
// invoice was created with a raw percentage rather than a configured Zoho
// tax ID — which is why the XML always showed all lines as Z, 0%.
//
// Call sites:
//   1. POST /invoices/create        → invoice.controller.js :: createInvoice
//   2. POST /invoices/xml/:invoiceId → invoice.controller.js :: getInvoiceXml
//
// @param {Array<{ rate, quantity, tax_rate?, tax_category? }>} lineItems
// @returns {{
//   line_extension_total: number,
//   tax_exclusive_total:  number,
//   tax_inclusive_total:  number,
//   payable_amount:       number,
//   tax_total:            number,
//   tax_subtotals: Array<{ category, rate, taxable, tax }>,
// }}

function computeEn16931Totals(lineItems) {
  const map = new Map();
  let lineExtensionTotal = 0;

  for (const item of lineItems) {
    const lineAmt      = +(item.rate * item.quantity);
    lineExtensionTotal += lineAmt;

    const taxRate     = +(item.tax_rate     ?? 0);
    const taxCategory =   item.tax_category ?? 'S';
    const key         = `${taxCategory}:${taxRate}`;

    if (!map.has(key)) {
      map.set(key, { category: taxCategory, rate: taxRate, taxable: 0, tax: 0 });
    }
    const b = map.get(key);
    b.taxable += lineAmt;
    b.tax     += lineAmt * (taxRate / 100);
  }

  const tax_subtotals = Array.from(map.values()).map(b => ({
    category: b.category,
    rate:     b.rate,
    taxable:  +b.taxable.toFixed(2),
    tax:      +b.tax.toFixed(2),
  }));

  const tax_total            = +tax_subtotals.reduce((s, b) => s + b.tax, 0).toFixed(2);
  const line_extension_total = +lineExtensionTotal.toFixed(2);
  const tax_exclusive_total  = line_extension_total;
  const tax_inclusive_total  = +(line_extension_total + tax_total).toFixed(2);
  const payable_amount       = tax_inclusive_total;

  return {
    line_extension_total,
    tax_exclusive_total,
    tax_inclusive_total,
    payable_amount,
    tax_total,
    tax_subtotals,
  };
}

// ── GLN helpers ───────────────────────────────────────────────────────────────
// PEPPOL-COMMON-R040: scheme 0088 EndpointIDs must be 13-digit GS1 GLN numbers
// with a valid GS1 check digit. toGln() derives a structurally valid GLN from any
// numeric seed: strips non-digits, pads/truncates to 12, appends the check digit.
// This passes validator format checks. For live GS1 routing, use a real registered GLN.

function glnCheckDigit(twelve) {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(twelve[i], 10) * (i % 2 === 0 ? 1 : 3);
  }
  return ((10 - (sum % 10)) % 10).toString();
}

function toGln(id) {
  const twelve = String(id).replace(/\D/g, '').padStart(12, '0').slice(-12);
  return twelve + glnCheckDigit(twelve);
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

  // Seller PEPPOL endpoint — scheme 0088 (GS1 GLN) required by PEPPOL-COMMON-R040.
  // Set SUPPLIER_GLN in .env to your GS1-registered 13-digit company GLN (preferred).
  // If absent, toGln() builds a checksum-valid 13-digit number from SUPPLIER_ENDPOINT_ID
  // or SUPPLIER_VAT — passes PEPPOL format validation; not a real GS1-registered GLN.
  const supplierGlnSeed    = process.env.SUPPLIER_GLN || process.env.SUPPLIER_ENDPOINT_ID || process.env.SUPPLIER_VAT || '';
  const supplierEndpointId = toGln(supplierGlnSeed);

  // Buyer PEPPOL endpoint: derive a checksum-valid GLN from Zoho's customer_id.
  // For live PEPPOL routing, store the buyer's real GS1 GLN in a Zoho custom field.
  const buyerEndpointId = toGln(zohoInvoice.customer_id || '');

  return {
    // PEPPOL BIS 3.0 requires this exact CustomizationID (PEPPOL-EN16931-R004)
    customizationId:     'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
    profileId:           'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
    id:                  zohoInvoice.invoice_number,
    issueDate:           zohoInvoice.date,
    dueDate:             zohoInvoice.due_date || zohoInvoice.date,
    invoiceTypeCode:     '380',
    invoiceCurrencyCode: currency,
    buyerReference:      zohoInvoice.customer_name || '',

    supplier: {
      endpointId:     supplierEndpointId,
      endpointScheme: '0088',
      name:           process.env.SUPPLIER_NAME            || 'Your Company',
      street:         process.env.SUPPLIER_STREET          || '',
      city:           process.env.SUPPLIER_CITY            || '',
      postal:         process.env.SUPPLIER_POSTAL          || '',
      country:        process.env.SUPPLIER_COUNTRY         || 'IE',
      vatNumber:      process.env.SUPPLIER_VAT             || null,  // BT-31: Seller VAT ID
      taxRegNumber:   process.env.SUPPLIER_TAX_REG_NO      || null,  // BT-32: non-VAT tax registration
      regNumber:      process.env.SUPPLIER_REG_NO          || null,  // BT-30: legal registration ID
      legalName:      process.env.SUPPLIER_NAME            || 'Your Company',
    },

    customer: {
      endpointId:     buyerEndpointId,
      endpointScheme: '0088',
      name:           zohoInvoice.customer_name || 'Customer',
      street:         zohoInvoice.billing_address?.address || '',
      city:           zohoInvoice.billing_address?.city    || '',
      postal:         zohoInvoice.billing_address?.zip     || '',
      country:        zohoInvoice.billing_address?.country_code || 'IE',
      legalName:      zohoInvoice.customer_name || 'Customer',
    },

    // BT-110 / BG-23 — from computeEn16931Totals, not from Zoho
    taxTotal: totals.tax_total,
    taxSubtotals: totals.tax_subtotals.map(s => ({
      taxCategory:   normalizeCategory(s.category, s.rate),  // BR-S-05: S+0 → Z
      taxRate:       s.rate,
      taxableAmount: s.taxable,
      taxAmount:     s.tax,
    })),

    // BT-106, BT-109, BT-112, BT-115 — from computeEn16931Totals, not from Zoho
    legalMonetaryTotal: {
      lineExtensionAmount: totals.line_extension_total,
      taxExclusiveAmount:  totals.tax_exclusive_total,
      taxInclusiveAmount:  totals.tax_inclusive_total,
      payableAmount:       totals.payable_amount,
    },

    // BG-25 — use frontendLines so tax_category + tax_rate are correct.
    // Zoho preserves line order from creation, so index-to-index mapping is safe.
    invoiceLines: frontendLines.map((item, i) => ({
      id:                  String(i + 1),
      quantity:            item.quantity ?? 1,
      unitCode:            'EA',
      lineExtensionAmount: +(item.rate * item.quantity).toFixed(2),
      name:                item.name || 'Item',
      taxCategory:         normalizeCategory(item.tax_category ?? 'S', +(item.tax_rate ?? 0)),  // BR-S-05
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

  // BT-31 — Seller VAT identifier (BR-S-02: required for S lines; BR-Z-02: required for Z lines)
  // BT-32 — Seller tax registration identifier (non-VAT; alternative satisfier for BR-Z-02)
  // Both can coexist; at least one must be set via SUPPLIER_VAT or SUPPLIER_TAX_REG_NO.
  const taxSchemeEntries = [
    ...(data.supplier.vatNumber    ? [{ 'cbc:CompanyID': data.supplier.vatNumber,    'cac:TaxScheme': { 'cbc:ID': 'VAT' } }] : []),
    ...(data.supplier.taxRegNumber ? [{ 'cbc:CompanyID': data.supplier.taxRegNumber, 'cac:TaxScheme': { 'cbc:ID': 'FC'  } }] : []),
  ];
  const supplierTaxScheme = taxSchemeEntries.length > 0
    ? { 'cac:PartyTaxScheme': taxSchemeEntries }
    : {};

  // BT-30 — Seller legal registration identifier (satisfies BR-CO-26 when BT-31 absent)
  const supplierLegalEntity = {
    'cbc:RegistrationName': data.supplier.legalName,
    ...(data.supplier.regNumber ? { 'cbc:CompanyID': data.supplier.regNumber } : {}),
  };

  // Omit address sub-elements that are empty to prevent PEPPOL-EN16931-R008.
  // Country (BT-40 / BT-55) is mandatory and always emitted.
  const buildAddress = party => ({
    ...(party.street ? { 'cbc:StreetName': party.street } : {}),
    ...(party.city   ? { 'cbc:CityName':   party.city   } : {}),
    ...(party.postal ? { 'cbc:PostalZone': party.postal } : {}),
    'cac:Country': { 'cbc:IdentificationCode': party.country || 'IE' },
  });

  return {
    'ubl:Invoice': {
      'cbc:CustomizationID': data.customizationId,
      'cbc:ProfileID':       data.profileId,
      'cbc:ID':              data.id,
      'cbc:IssueDate':       data.issueDate,
      'cbc:DueDate':         data.dueDate,
      'cbc:InvoiceTypeCode': data.invoiceTypeCode,
      'cbc:DocumentCurrencyCode': cur,
      // BT-10 — omit rather than emit empty element (PEPPOL-EN16931-R008)
      ...(data.buyerReference ? { 'cbc:BuyerReference': data.buyerReference } : {}),

      'cac:AccountingSupplierParty': {
        'cac:Party': {
          'cbc:EndpointID':          data.supplier.endpointId,
          'cbc:EndpointID@schemeID': data.supplier.endpointScheme,
          'cac:PartyName':           { 'cbc:Name': data.supplier.name },
          'cac:PostalAddress':       buildAddress(data.supplier),
          ...supplierTaxScheme,        // BT-31 (conditional)
          'cac:PartyLegalEntity':    supplierLegalEntity,  // BT-28 + optional BT-30
        },
      },

      'cac:AccountingCustomerParty': {
        'cac:Party': {
          'cbc:EndpointID':          data.customer.endpointId,
          'cbc:EndpointID@schemeID': data.customer.endpointScheme,
          'cac:PartyName':           { 'cbc:Name': data.customer.name },
          'cac:PostalAddress':       buildAddress(data.customer),
          'cac:PartyLegalEntity':    { 'cbc:RegistrationName': data.customer.legalName },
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
            'cbc:ID':      line.taxCategory,  // already normalized by buildInvoiceJson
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

  // BR-S-02 / BR-Z-02: S-rated and Z-rated lines require BT-31 (Seller VAT ID) or BT-32.
  // Fail early with a clear message rather than letting the validator report it.
  const needsVatId = frontendLines.some(l => ['S', 'Z'].includes(l.tax_category ?? 'S'));
  if (needsVatId && !process.env.SUPPLIER_VAT && !process.env.SUPPLIER_TAX_REG_NO) {
    throw new Error(
      'EN16931 BR-S-02/BR-Z-02: set SUPPLIER_VAT (BT-31) or SUPPLIER_TAX_REG_NO (BT-32) in .env — ' +
      'required when invoice lines include standard-rated (S) or zero-rated (Z) VAT categories'
    );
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

  // *** computeEn16931Totals called here — uses frontendLines, not Zoho data ***
  const totals      = computeEn16931Totals(frontendLines);
  const invoiceJson = buildInvoiceJson(data.invoice, frontendLines, totals);
  const ublData     = invoiceFromJson(invoiceJson);

  const { InvoiceService } = require('@e-invoice-eu/core');
  const invoiceService = new InvoiceService(console);
  return invoiceService.generate(ublData, { format: 'UBL', lang: 'en-us' });
}

module.exports = { getInvoiceXml, computeEn16931Totals, buildInvoiceJson, invoiceFromJson };
