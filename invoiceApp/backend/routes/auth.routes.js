const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

// REQUIRED for Zoho OAuth to work
router.get('/callback', (req, res) => {
  const code = req.query.code;
  res.send(`Callback received. Use this code with POST /auth/exchange-token: ${code}`);
});

// Exchange a one-time grant code for access + refresh tokens
router.post('/exchange-token', authController.exchangeToken);

// Force-refresh the access token using the refresh_token in .env
router.post('/refresh-token', authController.refreshToken);

module.exports = router;

