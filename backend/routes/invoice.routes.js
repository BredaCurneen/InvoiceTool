const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoice.controller');

// Create a new invoice in Zoho
// POST /invoices/create  { customer_id, line_items: [{ name, rate, quantity }] }
router.post('/create', invoiceController.createInvoice);

// Look up a Zoho invoice by its invoice number (e.g. INV-000001)
// GET /invoices/get/:invoiceNumber
router.get('/get/:invoiceNumber', invoiceController.getInvoice);

// Export a Zoho invoice as EN16931-compliant UBL XML.
// POST body must include { line_items } from the original Angular payload —
// Zoho does not return tax_percentage in its GET response, so tax data must
// come from the frontend. Angular will be updated to POST separately.
router.post('/xml/:invoiceId', invoiceController.getInvoiceXml);

// GET /invoices/by-customer/:customerId
router.get('/by-customer/:customerId', invoiceController.getInvoicesByCustomer);

module.exports = router;
