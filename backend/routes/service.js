const express = require('express');
const router = express.Router();
const axios = require('axios');
const mongoose = require('mongoose');
const { asyncHandler } = require('../utils/asyncHandler');

// GET / - Service info
router.get('/', asyncHandler(async (req, res) => {
  const uptime = Math.floor((Date.now() - req.app.locals.startTime) / 1000);
  
  res.json({
    name: "waf-backend",
    version: "1.0",
    uptime
  });
}));

// GET /health - Health check
router.get('/health', asyncHandler(async (req, res) => {
  const result = {
    status: "ok",
    mongo: false,
    model_server: "unreachable",
    ts: new Date().toISOString()
  };

  // Check MongoDB
  try {
    await mongoose.connection.db.admin().ping();
    result.mongo = true;
  } catch (error) {
    result.status = "degraded";
  }

  // Check Model Server
  try {
    await axios.get(`${process.env.MODEL_SERVER_URL}/health`, {
      timeout: 2000,
      headers: {
        'X-API-KEY': process.env.MODEL_API_KEY
      }
    });
    result.model_server = "ok";
  } catch (error) {
    result.status = "degraded";
  }

  const statusCode = result.status === "ok" ? 200 : 503;
  res.status(statusCode).json(result);
}));

module.exports = router;