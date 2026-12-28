// Load environment variables first — before any other require
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth.routes');
const invoiceRoutes = require('./routes/invoice.routes');
const customerRoutes = require('./routes/customers.routes');
const userAuthRoutes = require('./routes/userAuth.routes');

const app = express();

// Allow requests from the Angular dev server
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:4200' }));
app.use(express.json());

// Mount route groups
app.use('/auth', authRoutes);
app.use('/invoices', invoiceRoutes);
app.use('/customers', customerRoutes);
app.use('/user-auth', userAuthRoutes);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
