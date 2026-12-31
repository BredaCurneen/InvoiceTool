const fs = require('fs');
const path = require('path');
const { timestamp } = require('rxjs');

const logDirectory = path.join(__dirname, '../logs');

if(!fs.existsSync(logDirectory)){
    fs.mkdirSync(logDirectory, { recursive: true});
}

const logFile = path.join(logDirectory, 'security.log');

const allowedEvents = new Set([
    'LOGIN_SUCCESS',
    'LOGIN_FAILED',
    'UNAUTHORISED_ACCESS',
    'ACCESS_DENIED',
    'INVOICE_CREATED',
    'CUSTOMER_CREATED'
]);

function securityLog(event, details ={}){
    if(!allowedEvents.has(event)){
        return;
    }

    //only record approved information
    const entry = {
        timestamp: new Date().toISOString(),
        event,
        userId: Number.isInteger(details.userId)
        ? details.userId
        : null,
        status: Number.isInteger(details.status)
        ? details.status
        : null
    };

    fs.appendFile(
        logFile,
        JSON.stringify(entry) + '\n',
        { encoding: 'utf8', mode: 0o600 },
        (error) => {
            if(error){
                console.error('Security logging failed');
            }
        }
    );
}

module.exports = { 
    securityLog 
};