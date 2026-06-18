const invoiceService = require('../services/invoice.service');
const xmlService = require('../services/xml.service');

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
    }

    const invoice = await invoiceService.createInvoice({
      customer_id,
      invoice_currency: invoice_currency || 'EUR',
      tax_point_date: tax_point_date || undefined,
      line_items,
    });

    res.status(201).json({
      message: 'Invoice created successfully',
      invoice,
    });
  } catch (err) {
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
    res.status(500).json({ error: err.message });
  }
}

/**
 * GET /invoices/xml/:invoiceId
 * Fetches the invoice from Zoho by its internal ID, converts to EN16931 UBL XML,
 * and returns it as application/xml with a Content-Disposition attachment header.
 */
async function getInvoiceXml(req, res) {
  const { invoiceId } = req.params;

  if (!invoiceId?.trim()) {
    return res.status(400).json({ error: 'Invoice ID is required' });
  }

  try {
    const xml = await xmlService.getInvoiceXml(invoiceId.trim());
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${invoiceId.trim()}.xml"`,
    );
    res.send(xml);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { createInvoice, getInvoice, getInvoiceXml };
