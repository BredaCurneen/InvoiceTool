const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

// Load keys from environment variables
function getEncryptionKey() {
    const key = Buffer.from(process.env.PII_ENCRYPTION_KEY || '', 'hex' );

    if(key.length !== 32){
        throw new Error('PII_ENCRYPTION_KEY must be a 32-byte hexadecimal key');
        }
        return key;
    }

function getLookupKey() {
    const key = Buffer.from(process.env.PII_LOOKUP_KEY || '', 'hex' );

    if(key.length !== 32){
        throw new Error('PII_LOOKUP_KEY must be a 32-byte hexadecimal key');
        
    }
    return key;
}

// Encrypt personal information
function encrypt(text){
    if (text === null || text === undefined ){
        return null;
    }

    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);

    const encrypted = Buffer.concat([
        cipher.update(String(text), 'utf8'),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    return [
        iv.toString('hex'),
        authTag.toString('hex'),
        encrypted.toString('hex')
    ].join(':');
}

//Decrypt personal information
function decrypt(value){
    if(value === null || value === undefined){
        return null;
    }

    const [ivHex, tagHex, encryptedHex] = value.split(':');

    const decipher = crypto.createDecipheriv(
        ALGORITHM,
        getEncryptionKey(),
        Buffer.from(ivHex, 'hex')
    );

    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encryptedHex, 'hex')),
        decipher.final()
    ]);

    return decrypted.toString('utf8');
}

//Creeate a secure lookup value for email addresses
function emailLookup(email){
    const normalisedEmail = email.trim().toLowerCase();

    return crypto
    .createHmac('sha256', getLookupKey())
    .update(normalisedEmail)
    .digest('hex');
}

module.exports = {
    encrypt,
    decrypt,
    emailLookup
};