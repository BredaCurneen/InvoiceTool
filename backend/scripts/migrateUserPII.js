const pool = require('../database/postgres');

const { encrypt, decrypt, emailLookup } = require('../utils/encryption');

async function migrateUserPII(){
    try{
        const result = await pool.query(
            `SELECT id, email, first_name, last_name
            FROM users
            WHERE email_encrypted IS NULL`
        );

        console.log(`Found ${result.rows.length} users to migrate`);

        for (const user of result.rows){
            await pool.query(
                `UPDATE users
                SET email_encrypted= $1,
                    email_lookup = $2,
                    first_name_encrypted = $3,
                    last_name_encrypted = $4
                WHERE id = $5`,
                [
                    encrypt(user.email),
                    emailLookup(user.email),
                    encrypt(user.first_name),
                    encrypt(user.last_name),
                    user.id
                ]
            );
        }
        console.log('PII migration completed successfully');
    } catch (error){
        console.error('PII migration failed:', error.message)
    } finally {
        await pool.end();
    }
}

migrateUserPII();