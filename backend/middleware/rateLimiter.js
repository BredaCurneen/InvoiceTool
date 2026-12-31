const { rateLimit } = require('express-rate-limit');

//Limit login attempts
const loginLimiter = rateLimit({
    // 15-minute window
    windowMS: 15 * 60 * 1000,

    // Maximum 5 requests per IP address
    limit: 5,

    //Return standard rate-limit headers
    standardHeaders: 'draft-8',

    //Disable older X-RateLimit headers
    legacyHeaders: false,

    // Response when limit is exceeded
    message: {
        message:'Too many login attempts. Please try again later.'
    }
});

// Limit invoice and customer creation requests
const createLimiter = rateLimit({
        // 15-minute window
    windowMS: 15 * 60 * 1000,

    // Maximum 30 requests per IP address
    limit: 30,

    //Return standard rate-limit headers
    standardHeaders: 'draft-8',

    //Disable older X-RateLimit headers
    legacyHeaders: false,

    // Response when limit is exceeded
    message: {
        message:'Too many requests. Please try again later.'
    }
});

module.exports = {
    loginLimiter,
    createLimiter
}