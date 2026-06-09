const invoiceService = require('../services/invoice.service');

/**
 * POST /invoices/create
 * Body: {
 *   "customer_id": "string",          // Zoho numeric customer ID
 *   "line_items": [
 *     { "name": "string", "rate": number, "quantity": number }
 *   ]
 * }
 */
async function createInvoice(req, res) {
  try {
    const { customer_id, line_items } = req.body;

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
    }

    const invoice = await invoiceService.createInvoice({ customer_id, line_items });

    res.status(201).json({
      message: 'Invoice created successfully',
      invoice,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { createInvoice };
