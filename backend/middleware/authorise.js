const { securityLog } = require('../utils/securityLogger');

function authorise(...allowedRoles){
    return (req, res, next) => {

        // Check that the user is authenticated
        if(!req.user){

            securityLog('UNAUTHORISED_ACCESS', {
                userId: req.user?.id,
                status: 401
            });

            return res.status(401).json({
                message: 'Authentication required'
            });
        }

        // Check whether the user's role is allowed
        if (!allowedRoles.includes(req.user.role)){

            securityLog('ACCESS_DENIED', {
                userId: req.user?.id,
                status: 403
            });

            return res.status(403).json({
                message: 'Access denied: Insufficient Permissions'
            });
        }

        //User has permission to access the route
        next();
    };
}

module.exports = authorise;