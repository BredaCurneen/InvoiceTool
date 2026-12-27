const pool = require('../database/postgres');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken')

async function login(email, password){
const result = await pool.query(
    'SELECT * FROM users WHERE email = $1',
    [email]
);
if (result.rows.length === 0){
    throw Error('User not found');
}

const user = result.rows[0];

const validPassword = await bcrypt.compare(
    password,
    user.password_hash
)

if (!validPassword){
    throw new Error('Invalid password');
}

const token = jwt.sign(
    {
        id: user.id,
        email: user.email,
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

async function getUsers() {
    const result = await pool.query('SELECT * FROM users')

}

module.exports = {
    getUsers, login
};