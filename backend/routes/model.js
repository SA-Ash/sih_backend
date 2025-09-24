const express = require('express');
const router = express.Router();
const axios = require('axios');
const Model = require('../models/Model');
const AuditLog = require('../models/AuditLog');
const { adminAuth, optionalAdminAuth } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');
const { emitModelSwitch } = require('../utils/websocket');

// GET /model_info - Model info (proxy + local)
router.get('/info', optionalAdminAuth, asyncHandler(async (req, res) => {
  let modelServerInfo = {};
  
  // Get info from model server
  try {
    const response = await axios.get(`${process.env.MODEL_SERVER_URL}/model_info`, {
      timeout: parseInt(process.env.MODEL_TIMEOUT_MS) || 200,
      headers: {
        'X-API-KEY': process.env.MODEL_API_KEY
      }
    });
    modelServerInfo = response.data;
  } catch (error) {
    modelServerInfo = { error: 'Model server unreachable' };
  }

  // Get active model from local database
  const activeModel = await Model.findOne({ active: true });

  // Get local cache info (basic stats)
  const localCache = {
    enabled: true,
    size: req.app.locals.cache?.size || 0,
    max_size: 10000
  };

  res.json({
    model_server: modelServerInfo,
    active_model: activeModel ? {
      version: activeModel.version,
      deployed_at: activeModel.deployed_at
    } : null,
    local_cache: localCache
  });
}));

// POST /model/switch - Switch model version
router.post('/switch', adminAuth, asyncHandler(async (req, res) => {
  const { version } = req.body;

  if (!version) {
    return res.status(400).json({
      error: "Version is required",
      code: 400
    });
  }

  try {
    // Deploy new model version on model server
    const deployResponse = await axios.post(
      `${process.env.MODEL_SERVER_URL}/deploy`,
      { version },
      {
        timeout: 30000, // Longer timeout for deployment
        headers: {
          'X-API-KEY': process.env.MODEL_API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );

    // Verify deployment by checking health
    await axios.get(`${process.env.MODEL_SERVER_URL}/health`, {
      timeout: 5000,
      headers: {
        'X-API-KEY': process.env.MODEL_API_KEY
      }
    });

    // Update local database - deactivate old models
    await Model.updateMany({}, { active: false });

    // Create or update new model entry
    await Model.findOneAndUpdate(
      { version },
      { 
        version,
        active: true,
        deployed_at: new Date(),
        config: deployResponse.data.config || {}
      },
      { upsert: true }
    );

    // Log audit event
    await AuditLog.create({
      action: 'model_switch',
      details: { version, previous_version: 'unknown' },
      admin_token_used: req.adminToken,
      ip_address: req.ip || 'unknown',
      user_agent: req.get('User-Agent') || 'unknown'
    });

    // Emit WebSocket event
    emitModelSwitch(version);

    res.json({
      deployed: true,
      version
    });

  } catch (error) {
    console.error('Model switch error:', error);
    
    if (error.code === 'ECONNABORTED' || error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        error: "Model server unavailable for deployment",
        code: 503
      });
    }

    res.status(500).json({
      error: "Failed to switch model: " + error.message,
      code: 500
    });
  }
}));

// POST /model/reload - Reload model
router.post('/reload', adminAuth, asyncHandler(async (req, res) => {
  try {
    // Call model server reload endpoint
    const response = await axios.post(
      `${process.env.MODEL_SERVER_URL}/reload`,
      {},
      {
        timeout: 30000, // Longer timeout for reload
        headers: {
          'X-API-KEY': process.env.MODEL_API_KEY,
          'Content-Type': 'application/json'
        }
      }
    );

    const currentVersion = response.data.version || 'unknown';

    // Log audit event
    await AuditLog.create({
      action: 'model_reload',
      details: { version: currentVersion },
      admin_token_used: req.adminToken,
      ip_address: req.ip || 'unknown',
      user_agent: req.get('User-Agent') || 'unknown'
    });

    res.json({
      reloaded: true,
      version: currentVersion
    });

  } catch (error) {
    console.error('Model reload error:', error);
    
    if (error.code === 'ECONNABORTED' || error.code === 'ECONNREFUSED') {
      return res.status(503).json({
        error: "Model server unavailable for reload",
        code: 503
      });
    }

    res.status(500).json({
      error: "Failed to reload model: " + error.message,
      code: 500
    });
  }
}));

module.exports = router;