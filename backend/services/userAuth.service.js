const pool = require('../database/postgres');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken')

const { encrypt, decrypt, emailLookup } = require('../utils/encryption');

// register users
async function register(userData){
    const{
        email,
        password,
        role,
        first_name,
        last_name
    } = userData;

    // Validate required fields
    if (!email || !password || !first_name || !last_name){
        throw new Error(`All required fields must be provided`);
    }

    // only allow recognised roles
    const validRoles = ['ADMIN', 'STAFF'];

    if (!validRoles.includes(role)){
        throw new Error('Invalid user role');
    }

    //Normalise email
    const normalisedEmail = email.trim().toLowerCase();

    //Generate secure emaill lookup
    const lookup = emailLookup(normalisedEmail);

    // Check if email already exists
    const existingUser = await pool.query(
        'SELECT id FROM users WHERE email_lookup = $1',
        [lookup]
    );

    if(existingUser.rows.length > 0){
        throw new Error('User already exists');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Encrypt personal information
    const encryptedEmail = encrypt(normalisedEmail);
    const encryptedFirstName = encrypt(first_name);
    const encryptedLastName = encrypt(last_name);

    // Store new user
    const result = await pool.query(
        `INSERT INTO users (
        email_encrypted,
        email_lookup,
        password_hash,
        role,
        first_name_encrypted,
        last_name_encrypted
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, role, created_at `,
        [
            encryptedEmail,
            lookup,
            passwordHash,
            role,
            encryptedFirstName,
            encryptedLastName
        ]
    );

    return result.rows[0];
}

//Login using encrypted email lookup
async function login(email, password){
    if(typeof email !== 'string' || typeof password !== 'string'){
        throw new Error('Invalid email or password');
    }

    const lookup = emailLookup(email);

    //Find the user using the secure email lookup
    const result = await pool.query(
        `SELECT id, email_encrypted, password_hash, role
        FROM users 
        WHERE email_lookup = $1`,
        [lookup]
    );
    if (result.rows.length === 0){
        throw Error('Invalid email or password');
    }
    
    const user = result.rows[0];
    
    const validPassword = await bcrypt.compare(
        password,
        user.password_hash
    );
    
    if (!validPassword){
        throw new Error('Invalid email or password');
    }

    // Decrypt email for the JWT payload
    const decrptedEmail = decrypt(user.email_encrypted);
    
    const token = jwt.sign(
        {
            id: user.id,
            email: decrptedEmail,
            role: user.role
        },
        process.env.JWT_SECRET,
        {
            expiresIn: '1h'
        }
    );
    
    return {
        token
    };
}


module.exports = {
    login, register
};