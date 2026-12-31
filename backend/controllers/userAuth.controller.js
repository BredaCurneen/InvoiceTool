const userAuthService = require('../services/userAuth.service');
const { securityLog } = require('../utils/securityLogger');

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

        securityLog('LOGIN_SUCCESS',{
            status: 200
        });

        res.status(200).json(result);

    }catch(error){

        securityLog('LOGIN_FAILED',{
            status: 401
        });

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


module.exports = {
    register, 
    login,
    profile
}