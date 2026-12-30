const { z } = require('zod');

// Validate each invoice line item
const lineItemSchema = z.object({

    name: z.string()
    .trim()
    .min(1, 'Item name is required')
    .max(200, 'Item name is too long'),

    rate: z.number()
    .finite()
    .nonnegative('Rate cannot be negative'),

    quantity: z.number()
    .finite()
    .positive('Quantity must be greater than zero'),

    tax_rate: z.number()
    .finite()
    .min(0, 'Tax rate cannot be negative')
    .max(100, 'Tax rate cannot exceed 100')
    .optional(),

    tax_category: z.enum(['S', 'Z', 'E', 'AE', 'K', 'O'])
    .optional()

});

// Validate the invoice request
const createInvoiceSchema = z.object({

    customer_id: z.string()
    .trim()
    .regex(/^\d+$/, 'Customer ID must contain only digits')
    .min(1, 'Customer ID is required'),

    line_items: z.array(lineItemSchema)
    .min(1, 'At least one line item is required')
    .max(100, 'Too many line items'),

    invoice_currency: z.enum(['EUR', 'GBP', 'USD', 'CHF', 'SEK', 'NOK', 'DKK'])
    .default('EUR')
});

module.exports ={
    createInvoiceSchema
};