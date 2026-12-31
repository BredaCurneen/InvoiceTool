const axios = require('axios');
const { getValidAccessToken } = require('./auth.service');

function zohoInvoiceUrl() {
  const region = process.env.ZOHO_REGION || 'com';
  const domains = {
    com: 'https://www.zohoapis.com/invoice/v3',
    eu: 'https://www.zohoapis.eu/invoice/v3',
    in: 'https://www.zohoapis.in/invoice/v3',
    'com.au': 'https://www.zohoapis.com.au/invoice/v3',
    jp: 'https://www.zohoapis.jp/invoice/v3',
    ca: 'https://www.zohoapis.ca/invoice/v3',
    'com.cn': 'https://www.zohoapis.com.cn/invoice/v3',
    sa: 'https://www.zohoapis.sa/invoice/v3',
  };

  return domains[region] || domains.com;
}

async function createCustomer(payload) {
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not configured in .env');
  }

  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Could not obtain a valid Zoho access token — check ZOHO_REFRESH_TOKEN in .env');
  }

  // Build Zoho payload
  const contactPayload = {
    contact_name: payload.contact_name,
    company_name: payload.company_name || payload.contact_name,
    contact_type: "customer",
    billing_address: payload.billing_address,
    contact_persons: payload.contact_persons
  };

  //console.log("PAYLOAD:", contactPayload);

  const formBody = new URLSearchParams({
    JSONString: JSON.stringify(contactPayload),
  });

  const { data } = await axios.post(
    `${zohoInvoiceUrl()}/contacts`,
    formBody.toString(),
    {
      params: { organization_id: orgId },
      headers: {
        Authorization: `Zoho-oauthtoken ${token}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  );

  if (data.code !== 0) {
    const err = new Error(
      data.message || `Zoho returned error code ${data.code} while creating customer`
    );
    err.zohoCode = data.code;
    throw err;
  }

  return data;
}

async function getCustomers() {
  const orgId = process.env.ZOHO_ORG_ID;
  if (!orgId || orgId === 'your_org_id_here') {
    throw new Error('ZOHO_ORG_ID is not configured in .env');
  }

  const token = await getValidAccessToken();
  if (!token) {
    throw new Error('Could not obtain a valid Zoho access token — check ZOHO_REFRESH_TOKEN in .env');
  }

  const { data } = await axios.get(`${zohoInvoiceUrl()}/contacts`, {
    params: { organization_id: orgId, contact_type: 'customer' },
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });

  if (data.code !== 0) {
    const err = new Error(data.message || `Zoho returned error code ${data.code} while listing customers`);
    err.zohoCode = data.code;
    throw err;
  }

  return data.contacts ?? [];
}

module.exports = { createCustomer, getCustomers };
