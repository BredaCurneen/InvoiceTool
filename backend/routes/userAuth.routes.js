const express = require('express');
const router = express.Router();

const userAuthController = require('../controllers/userAuth.controller');
const authenticate = require('../middleware/authenticate');
const authorise = require('../middleware/authorise');

// Only ADMIN users can register new accounts
router.post('/register', authenticate, authorise('ADMIN'), userAuthController.register);
router.post('/login', userAuthController.login);
router.get('/profile', authenticate, userAuthController.profile);

// Only ADMIN can access this route
router.get('/admin-test', authenticate, authorise('ADMIN'), userAuthController.profile);

// Both ADMIN and STAFF can access this route
router.get('/staff-test', authenticate, authorise('ADMIN', 'STAFF'), userAuthController.profile);


module.exports =router;