const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoice.controller');

// Create a new invoice in Zoho
// POST /invoices/create  { customer_id, line_items: [{ name, rate, quantity }] }
router.post('/create', invoiceController.createInvoice);

// Look up a Zoho invoice by its invoice number (e.g. INV-000001)
// GET /invoices/get/:invoiceNumber
router.get('/get/:invoiceNumber', invoiceController.getInvoice);

// Export a Zoho invoice as EN16931-compliant UBL XML
// GET /invoices/xml/:invoiceId  (invoiceId is the Zoho internal numeric ID)
router.get('/xml/:invoiceId', invoiceController.getInvoiceXml);

module.exports = router;
