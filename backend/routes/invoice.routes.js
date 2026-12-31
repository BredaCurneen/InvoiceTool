const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoice.controller');
const authenticate = require('../middleware/authenticate');
const authorise = require('../middleware/authorise');
const validate = require('../middleware/validate');
const { createInvoiceSchema } = require('../validation/invoice.schema');
const { createLimiter } = require('../middleware/rateLimiter');

// Create a new invoice in Zoho
// POST /invoices/create  { customer_id, line_items: [{ name, rate, quantity }] }
// Only authenticated ADMIN and STAFF users can create invoices 
router.post('/create', authenticate, authorise('ADMIN', 'STAFF'), createLimiter, validate(createInvoiceSchema), invoiceController.createInvoice);

// Look up a Zoho invoice by its invoice number (e.g. INV-000001)
// GET /invoices/get/:invoiceNumber
router.get('/get/:invoiceNumber', authenticate, authorise('ADMIN', 'STAFF'), invoiceController.getInvoice);

// Export a Zoho invoice as EN16931-compliant UBL XML.
// POST body must include { line_items } from the original Angular payload —
// Zoho does not return tax_percentage in its GET response, so tax data must
// come from the frontend. Angular will be updated to POST separately.
router.post('/xml/:invoiceId', authenticate, authorise('ADMIN', 'STAFF'), invoiceController.getInvoiceXml);

// GET /invoices/by-customer/:customerId
router.get('/by-customer/:customerId', authenticate, authorise('ADMIN', 'STAFF'), invoiceController.getInvoicesByCustomer);

module.exports = router;
