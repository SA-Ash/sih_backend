const express = require('express');
const router = express.Router();
const { optionalAdminAuth } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');
const { getMetrics } = require('../utils/metrics');

// GET /metrics - Performance metrics
router.get('/metrics', optionalAdminAuth, asyncHandler(async (req, res) => {
  const metrics = await getMetrics();
  res.json(metrics);
}));

module.exports = router;