const express = require('express');
const router = express.Router();

const serviceRoutes = require('./service');
const predictRoutes = require('./predict');
const modelRoutes = require('./model');
const metricsRoutes = require('./metrics');
const statsRoutes = require('./stats');

router.use('/', serviceRoutes);
router.use('/', predictRoutes);
router.use('/model', modelRoutes);
router.use('/', metricsRoutes);
router.use('/', statsRoutes);

module.exports = router;