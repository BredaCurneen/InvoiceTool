const axios = require('axios');
const { getValidAccessToken } = require('./auth.service');

function zohoApiUrl() {
  const region = process.env.ZOHO_REGION || 'com';
  // EU uses zohoapis.eu, all others follow zohoapis.<region>
  return `https://www.zohoapis.${region}`;
}

/**
 * Creates an invoice in Zoho Invoice.
 *
 * @param {object} invoiceData  - { customer_id: string, line_items: LineItem[] }
 * @typedef {{ name: string, rate: number, quantity: number }} LineItem
 */
async function createInvoice(invoiceData) {
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not set in .env');
  }

  const token = await getValidAccessToken();

  // Zoho Invoice API v3 expects the payload as a URL-encoded JSONString field
  const body = new URLSearchParams({ JSONString: JSON.stringify(invoiceData) });

  const { data } = await axios.post(
    `${zohoApiUrl()}/invoice/v3/invoices`,
    body.toString(),
    {
      params: { organization_id: orgId },
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  );

  // Zoho returns code 0 for success
  if (data.code !== 0) {
    throw new Error(data.message || 'Zoho Invoice API returned an error');
  }

  return data.invoice;
}

/**
 * Looks up an invoice in Zoho by its human-readable invoice number (e.g. "INV-000001").
 *
 * Two-step: search by invoice_number to get the invoice_id, then fetch full detail.
 * Returns the full invoice object, or null if no match is found.
 *
 * @param {string} invoiceNumber  - The invoice number string from the URL param.
 * @returns {Promise<object|null>}
 */
async function getInvoice(invoiceNumber) {
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not set in .env');
  }

  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Could not obtain a valid Zoho access token — check ZOHO_REFRESH_TOKEN in .env');
  }

  // Step 1: search the invoice list by invoice_number (unique per org)
  const searchRes = await axios.get(`${zohoApiUrl()}/invoice/v3/invoices`, {
    params: { organization_id: orgId, invoice_number: invoiceNumber },
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });

  if (searchRes.data.code !== 0) {
    throw new Error(searchRes.data.message || `Zoho search failed (code ${searchRes.data.code})`);
  }

  const list = searchRes.data.invoices;
  if (!list || list.length === 0) {
    return null; // controller maps this to 404
  }

  // Step 2: fetch full invoice detail using the numeric invoice_id
  const invoiceId = list[0].invoice_id;
  const detailRes = await axios.get(`${zohoApiUrl()}/invoice/v3/invoices/${invoiceId}`, {
    params: { organization_id: orgId },
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });

  if (detailRes.data.code !== 0) {
    throw new Error(detailRes.data.message || `Zoho detail fetch failed (code ${detailRes.data.code})`);
  }

  return detailRes.data.invoice;
}

module.exports = { createInvoice, getInvoice };
