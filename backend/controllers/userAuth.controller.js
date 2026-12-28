const userAuthService = require('../services/userAuth.service');

const pool = require('../database/postgres');

async function register(req, res){
    try{
        const result = await userAuthService.register(req.body);

        res.status(201).json({
            message:'User registered successfully',
            user: result
        });

    }catch(error){
        res.status(400).json({
            error: error.message
        });

    }
}

    async function login(req, res){
    try{
        const { email, password } = req.body;
        
        const result = await userAuthService.login(
            email,
            password
        );

        res.status(200).json(result);

    }catch(error){
        res.status(400).json({
            error: error.message
        });

    }
}

function profile(req, res){
    res.status(200).json({
        user: req.user
    });
}

async function test(req, res) {
    try {
        const result = await pool.query('SELECT * FROM users');

        res.status(200).json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: error.message
        });
    }
}

module.exports ={
    register, 
    login,
    profile,
    test
}