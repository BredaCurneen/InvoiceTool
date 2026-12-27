const express = require('express');
const router = express.Router();

const userAuthController = require('../controllers/userAuth.controller');

router.post('/register', userAuthController.register);
router.post('/login', userAuthController.login);
router.get('/test', userAuthController.test);

module.exports =router;