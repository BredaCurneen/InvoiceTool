const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoice.controller');

// Create a new invoice in Zoho
// POST /invoices/create  { customer_id, line_items: [{ name, rate, quantity }] }
router.post('/create', invoiceController.createInvoice);

module.exports = router;
