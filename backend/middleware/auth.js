const { asyncHandler } = require('../utils/asyncHandler');

// Admin authentication middleware
const adminAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: "Admin authentication required",
      code: 401
    });
  }

  const token = authHeader.substring(7);
  
  if (token !== process.env.ADMIN_TOKEN) {
    return res.status(401).json({
      error: "Invalid admin token",
      code: 401
    });
  }

  req.adminToken = token;
  next();
});

// Optional admin auth - continues even if no valid token
const optionalAdminAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    if (token === process.env.ADMIN_TOKEN) {
      req.isAdmin = true;
      req.adminToken = token;
    }
  }
  
  next();
};

module.exports = {
  adminAuth,
  optionalAdminAuth
};