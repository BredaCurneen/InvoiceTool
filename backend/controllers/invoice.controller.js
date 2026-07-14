const invoiceService = require('../services/invoice.service');
const xmlService = require('../services/xml.service');
const { computeEn16931Totals } = xmlService;

/**
 * Computes EN16931-required tax subtotals and monetary totals from front-end line items.
 *
 * EN16931 BT-106  LineExtensionAmount sum  → line_extension_total
 * EN16931 BT-109  TaxExclusiveAmount       → tax_exclusive_total  (= line_extension_total here;
 *                                             add allowances/charges if you introduce them later)
 * EN16931 BT-110  TaxTotal                 → tax_total
 * EN16931 BT-112  TaxInclusiveAmount       → tax_inclusive_total
 * EN16931 BG-23   VATBreakdown             → tax_subtotals[]
 *   BT-116  TaxableAmount
 *   BT-117  TaxAmount
 *   BT-118  TaxCategoryCode
 *   BT-119  TaxRate
 *
 * @param {Array<{rate: number, quantity: number, tax_rate?: number, tax_category?: string}>} lineItems
 * @returns {{
 *   tax_subtotals: Array<{tax_category: string, tax_rate: number, taxable_amount: number, tax_amount: number}>,
 *   tax_total: number,
 *   line_extension_total: number,
 *   tax_exclusive_total: number,
 *   tax_inclusive_total: number,
 * }}
 */
function computeTotals(lineItems) {
  const subtotalMap = new Map();
  let lineExtensionTotal = 0;

  for (const item of lineItems) {
    const lineAmt = +(item.rate * item.quantity);
    lineExtensionTotal += lineAmt;

    const taxRate = item.tax_rate ?? 0;
    const taxCategory = item.tax_category ?? 'S';
    const key = `${taxCategory}:${taxRate}`;

    if (!subtotalMap.has(key)) {
      subtotalMap.set(key, { tax_category: taxCategory, tax_rate: taxRate, taxable_amount: 0, tax_amount: 0 });
    }
    const bucket = subtotalMap.get(key);
    bucket.taxable_amount += lineAmt;
    bucket.tax_amount += lineAmt * (taxRate / 100);
  }

  const tax_subtotals = Array.from(subtotalMap.values()).map(b => ({
    tax_category:   b.tax_category,
    tax_rate:       b.tax_rate,
    taxable_amount: +b.taxable_amount.toFixed(2),
    tax_amount:     +b.tax_amount.toFixed(2),
  }));

  const tax_total            = +tax_subtotals.reduce((s, b) => s + b.tax_amount, 0).toFixed(2);
  const line_extension_total = +lineExtensionTotal.toFixed(2);
  const tax_exclusive_total  = line_extension_total;
  const tax_inclusive_total  = +(line_extension_total + tax_total).toFixed(2);

  return { tax_subtotals, tax_total, line_extension_total, tax_exclusive_total, tax_inclusive_total };
}

/**
 * POST /invoices/create
 * Body: {
 *   "customer_id": "string",
 *   "invoice_currency": "EUR",          // optional, defaults to EUR
 *   "tax_point_date": "2026-06-11",     // optional ISO date
 *   "line_items": [
 *     { "name": "string", "rate": number, "quantity": number,
 *       "tax_rate": number, "tax_category": "S"|"Z"|"E"|"AE" }
 *   ]
 * }
 */
async function createInvoice(req, res) {
  try {
    const { customer_id, invoice_currency, tax_point_date, line_items } = req.body;

    if (!customer_id) {
      return res.status(400).json({ error: 'customer_id is required' });
    }

    if (!Array.isArray(line_items) || line_items.length === 0) {
      return res.status(400).json({ error: 'line_items must be a non-empty array' });
    }

    for (const [i, item] of line_items.entries()) {
      if (!item.name) {
        return res.status(400).json({ error: `line_items[${i}].name is required` });
      }
      if (item.rate === undefined || item.rate < 0) {
        return res.status(400).json({ error: `line_items[${i}].rate must be >= 0` });
      }
      if (!item.quantity || item.quantity < 1) {
        return res.status(400).json({ error: `line_items[${i}].quantity must be >= 1` });
      }
      if (item.tax_rate !== undefined && (item.tax_rate < 0 || item.tax_rate > 100)) {
        return res.status(400).json({ error: `line_items[${i}].tax_rate must be between 0 and 100` });
      }
      const VALID_TAX_CATEGORIES = ['S', 'Z', 'E', 'AE', 'K', 'O'];
      if (item.tax_category !== undefined && !VALID_TAX_CATEGORIES.includes(item.tax_category)) {
        return res.status(400).json({ error: `line_items[${i}].tax_category must be one of: ${VALID_TAX_CATEGORIES.join(', ')}` });
      }
    }

    // *** computeEn16931Totals call site 1: POST /invoices/create ***
    const totals = computeEn16931Totals(line_items);

    const invoice = await invoiceService.createInvoice({
      customer_id,
      invoice_currency: invoice_currency || 'EUR',
      tax_point_date: tax_point_date || undefined,
      line_items,
      ...totals,
    });

    res.status(201).json({
      message: 'Invoice created successfully',
      invoice,
      totals,
    });
  } catch (err) {
    console.error('[POST /invoices/create]', err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /invoices/get/:invoiceNumber
 * Returns the full Zoho invoice JSON for the given invoice number.
 * 404 if no matching invoice is found in Zoho.
 */
async function getInvoice(req, res) {
  const { invoiceNumber } = req.params;

  if (!invoiceNumber?.trim()) {
    return res.status(400).json({ error: 'Invoice number is required' });
  }

  try {
    const invoice = await invoiceService.getInvoice(invoiceNumber.trim());

    if (!invoice) {
      return res.status(404).json({
        error: `No invoice found with number "${invoiceNumber.trim()}"`,
      });
    }

    res.json(invoice);
  } catch (err) {
    console.error('[GET /invoices/get]', err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /invoices/xml/:invoiceId
 * Body: { line_items: [{ name, rate, quantity, tax_rate, tax_category }] }
 *
 * Accepts the original frontend line_items in the POST body so that
 * computeEN16931Totals can use the correct tax_rate/tax_category values.
 * This is necessary because Zoho's GET /invoices/:id response returns
 * tax_percentage: 0 on all lines, which causes all tax to appear as Z, 0%.
 *
 * Angular will be updated separately to POST instead of GET.
 */
async function getInvoiceXml(req, res) {
  const { invoiceId } = req.params;

  if (!invoiceId?.trim()) {
    return res.status(400).json({ error: 'Invoice ID is required' });
  }

  const { line_items } = req.body;
  if (!Array.isArray(line_items) || line_items.length === 0) {
    return res.status(400).json({ error: 'line_items are required in the request body' });
  }

  try {
    // *** computeEn16931Totals call site 2: POST /invoices/xml/:invoiceId ***
    // xmlService.getInvoiceXml calls computeEn16931Totals(frontendLines) internally.
    const xml = await xmlService.getInvoiceXml(invoiceId.trim(), line_items);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${invoiceId.trim()}.xml"`,
    );
    res.send(xml);
  } catch (err) {
    console.error('[POST /invoices/xml]', err);
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /invoices/by-customer/:customerId
 * Returns all Zoho invoices for the given customer ID.
 */
async function getInvoicesByCustomer(req, res) {
  const { customerId } = req.params;
  if (!customerId?.trim()) {
    return res.status(400).json({ error: 'customerId is required' });
  }
  try {
    const invoices = await invoiceService.getInvoicesByCustomer(customerId.trim());
    res.json({ invoices });
  } catch (err) {
    console.error('[GET /invoices/by-customer]', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = { createInvoice, getInvoice, getInvoiceXml, getInvoicesByCustomer };
