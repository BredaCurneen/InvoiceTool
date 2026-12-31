const customerService = require('../services/customer.service');
const { securityLog } = require('../utils/securityLogger');

async function createCustomer(req, res) {
  const body = req.body ?? {};

  // ───────────────────────────────────────────────────────────────
  // 1. Extract primary contact person + email
  // ───────────────────────────────────────────────────────────────
  const primaryPerson = Array.isArray(body.contact_persons)
    ? body.contact_persons[0]
    : null;

  const email = primaryPerson?.email?.trim();

  // ───────────────────────────────────────────────────────────────
  // 2. Validate required fields
  // ───────────────────────────────────────────────────────────────
  if (!body.contact_name || typeof body.contact_name !== 'string' || !body.contact_name.trim()) {
    return res.status(400).json({
      error: 'contact_name is required and must be a non-empty string'
    });
  }

  if (!email) {
    return res.status(400).json({
      error: 'email is required and must be a non-empty string'
    });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({
      error: 'email is not a valid email address'
    });
  }

  // ───────────────────────────────────────────────────────────────
  // 3. Build Zoho payload (MUST include contact_type)
  // ───────────────────────────────────────────────────────────────
  const contactPayload = {
    contact_name: body.contact_name.trim(),
    company_name: body.company_name?.trim() || undefined,
    contact_type: "customer",
    billing_address: body.billing_address || undefined,
    contact_persons: body.contact_persons?.map(p => ({
      first_name: p.first_name?.trim(),
      last_name: p.last_name?.trim() || undefined,
      email: p.email?.trim()
    }))
  };

  //console.log("Sending to Zoho:", contactPayload);
  console.log('Creating customer in Zoho Invoice');

  // ───────────────────────────────────────────────────────────────
  // 4. Call Zoho
  // ───────────────────────────────────────────────────────────────
  try {
    const result = await customerService.createCustomer(contactPayload);

    securityLog('CUSTOMER_CREATED', {
      userId: req.user?.id,
      status:201
    });

    return res.status(201).json(result);
  } catch (err) {
    const status = err.zohoCode !== undefined ? 422 : 500;
    return res.status(status).json({
      error: err.message,
      ...(err.zohoCode !== undefined && { zoho_code: err.zohoCode })
    });
  }
}

async function getCustomers(req, res) {
  try {
    const contacts = await customerService.getCustomers();
    res.json({ contacts });
  } catch (err) {
    console.error('[GET /customers]', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = { createCustomer, getCustomers };
