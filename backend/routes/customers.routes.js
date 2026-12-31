const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customer.controller');
const authenticate = require('../middleware/authenticate');
const authorise = require('../middleware/authorise');
const validate = require('../middleware/validate');
const { createCustomerSchema } = require('../validation/customer.schema');
const { createLimiter } = require('../middleware/rateLimiter');

// GET /customers
router.get('/', authenticate, authorise('ADMIN', 'STAFF'), customerController.getCustomers);

// POST /customers/create
router.post('/create', authenticate, authorise('ADMIN', 'STAFF'), createLimiter, validate(createCustomerSchema), customerController.createCustomer);

module.exports = router;
