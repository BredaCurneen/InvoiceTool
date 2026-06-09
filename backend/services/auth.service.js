const axios = require('axios');

// In-memory token cache — survives only while the process is running.
// In production, persist the access token to a database or encrypted file.
let cachedAccessToken = null;
let tokenExpiresAt = null; // Unix ms

function zohoAccountsUrl() {
  const region = process.env.ZOHO_REGION || 'com';
  return `https://accounts.zoho.${region}`;
}

/**
 * Exchange a one-time authorisation grant code for access + refresh tokens.
 * Call this ONCE after the initial Zoho OAuth redirect.
 * Save the returned refresh_token to ZOHO_REFRESH_TOKEN in .env.
 */
async function exchangeToken(grantCode) {
  const params = new URLSearchParams({
    code: grantCode,
    client_id: process.env.ZOHO_CLIENT_ID,
    client_secret: process.env.ZOHO_CLIENT_SECRET,
    redirect_uri: process.env.ZOHO_REDIRECT_URI,
    grant_type: 'authorization_code',
  });

  // Send params in the POST body per RFC 6749 — Zoho EU rejects query-string delivery
  const { data } = await axios.post(
    `${zohoAccountsUrl()}/oauth/v2/token`,
    params.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (data.error || !data.access_token) {
    throw new Error(
      `Zoho token exchange failed: ${data.error || 'no access_token in response'}`
    );
  }

  _cacheToken(data);
  return data; // caller should save data.refresh_token to .env
}

/**
 * Use the refresh token from .env to obtain a fresh access token.
 * Called automatically by getValidAccessToken() when the cached token expires.
 */
async function refreshAccessToken() {
  const refreshToken = process.env.ZOHO_REFRESH_TOKEN;
  if (!refreshToken || refreshToken === 'paste_your_refresh_token_here') {
    throw new Error(
      'ZOHO_REFRESH_TOKEN is not set in .env. ' +
        'Complete the OAuth flow via POST /auth/exchange-token first.'
    );
  }

  const params = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: process.env.ZOHO_CLIENT_ID,
    client_secret: process.env.ZOHO_CLIENT_SECRET,
    grant_type: 'refresh_token',
  });

  // Send params in the POST body per RFC 6749 — Zoho EU rejects query-string delivery
  const { data } = await axios.post(
    `${zohoAccountsUrl()}/oauth/v2/token`,
    params.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (data.error || !data.access_token) {
    throw new Error(
      `Zoho token refresh failed: ${data.error || 'no access_token in response'}`
    );
  }

  _cacheToken(data);
  return data;
}

/**
 * Returns a guaranteed-valid access token, refreshing automatically when needed.
 * Used by invoice.service.js before every API call.
 */
async function getValidAccessToken() {
  // Refresh 60 seconds before actual expiry to avoid race conditions
  const isExpired =
    !cachedAccessToken || !tokenExpiresAt || Date.now() > tokenExpiresAt - 60_000;

  if (isExpired) {
    await refreshAccessToken();
  }

  return cachedAccessToken;
}

function _cacheToken(data) {
  cachedAccessToken = data.access_token;
  // Zoho returns expires_in in seconds; default 3600 (1 hour)
  tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
}

module.exports = { exchangeToken, refreshAccessToken, getValidAccessToken };
