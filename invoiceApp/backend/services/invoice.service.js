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

module.exports = { createInvoice };
