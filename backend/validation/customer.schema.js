const { z } = require('zod');

// Validate billing address
const billingAddressSchema = z.object({

    address: z.string()
    .max(255)
    .optional(),

    city: z.string()
    .max(100)
    .optional(),

    state: z.string()
    .max(100)
    .optional(),

    zip: z.string()
    .max(30)
    .optional(),

    country: z.string()
    .max(100)
    .optional()

});

// Validate contact persons
const contactPersonSchema = z.object({

    first_name: z.string()
    .trim()
    .max(100)
    .optional(),

    last_name: z.string()
    .trim()
    .max(100)
    .optional(),

    email: z.union([
    z.email(),
    z.literal('')
    ]).optional()

});

const createCustomerSchema = z.object({

    contact_name: z.string()
    .trim()
    .min(1, 'Customer name is required')
    .max(200),

    company_name: z.string()
    .trim()
    .max(200)
    .optional(),

    billing_address: billingAddressSchema.optional(),

    contact_persons: z.array(contactPersonSchema)
    .max(20)
    .optional()
    
});

module.exports = {
    createCustomerSchema
};