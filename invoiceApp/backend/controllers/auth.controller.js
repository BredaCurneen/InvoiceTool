const authService = require('../services/auth.service');

/**
 * POST /auth/exchange-token
 * Body: { "code": "<one-time grant code from Zoho OAuth redirect>" }
 *
 * Returns access_token + refresh_token.
 * Copy the refresh_token into ZOHO_REFRESH_TOKEN in .env — you only need to do this once.
 */
async function exchangeToken(req, res) {
  try {
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'Grant code is required in request body: { "code": "..." }' });
    }

    const tokens = await authService.exchangeToken(code);

    res.json({
      message: 'Token exchange successful. Copy refresh_token into your .env file.',
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * POST /auth/refresh-token
 * No body required — uses ZOHO_REFRESH_TOKEN from .env.
 *
 * Useful for testing that your credentials are configured correctly.
 */
async function refreshToken(_req, res) {
  try {
    const tokens = await authService.refreshAccessToken();
    res.json({
      message: 'Access token refreshed successfully',
      access_token: tokens.access_token,
      expires_in: tokens.expires_in,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { exchangeToken, refreshToken };
