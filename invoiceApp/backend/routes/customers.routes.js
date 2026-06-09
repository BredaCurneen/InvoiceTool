const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customer.controller');

// POST /customers/create
router.post('/create', customerController.createCustomer);

module.exports = router;
