const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const Request = require('../models/Request');
const { asyncHandler } = require('../utils/asyncHandler');
const { queuePrediction, queueBatchPrediction } = require('../workers/mlWorker');
const { getCachedVerdict } = require('../utils/cache');
const { incrementCounter } = require('../utils/metrics');

// POST /predict - Single prediction
router.post('/predict', asyncHandler(async (req, res) => {
  const requestData = req.body;
  const requestId = requestData.request_id || uuidv4();

  // Check cache first
  const cachedResult = getCachedVerdict(requestData);
  if (cachedResult) {
    return res.json({
      request_id: requestId,
      status: "cached",
      verdict: cachedResult.verdict,
      model_result: cachedResult.model_result,
      cached_at: cachedResult.cached_at
    });
  }

  // Create normalized request object
  const normalizedRequest = {
    request_id: requestId,
    method: requestData.method,
    path: requestData.path,
    params: requestData.params || {},
    headers: requestData.headers || {},
    body: requestData.body || '',
    app_id: requestData.app_id || 'unknown',
    verdict: 'pending'
  };

  // Insert into database
  const dbRequest = new Request(normalizedRequest);
  await dbRequest.save();

  // Update metrics
  await incrementCounter('requests_total');

  // Queue ML job
  await queuePrediction(requestId);

  res.json({
    request_id: requestId,
    status: "queued"
  });
}));

// POST /predict_batch - Batch prediction
router.post('/predict_batch', asyncHandler(async (req, res) => {
  const requests = req.body;
  const batchId = uuidv4();
  
  if (!Array.isArray(requests)) {
    return res.status(400).json({
      error: "Invalid payload: expected array of requests",
      code: 400
    });
  }

  if (requests.length === 0) {
    return res.status(400).json({
      error: "Empty batch not allowed",
      code: 400
    });
  }

  // Prepare batch requests
  const batchRequests = requests.map(requestData => ({
    request_id: requestData.request_id || uuidv4(),
    method: requestData.method,
    path: requestData.path,
    params: requestData.params || {},
    headers: requestData.headers || {},
    body: requestData.body || '',
    app_id: requestData.app_id || 'unknown',
    verdict: 'pending'
  }));

  // Bulk insert into database
  await Request.insertMany(batchRequests);

  // Update metrics
  await incrementCounter('requests_total');

  // Queue batch job
  await queueBatchPrediction(batchId, batchRequests.map(r => r.request_id));

  res.json({
    batch_id: batchId,
    queued: batchRequests.length
  });
}));

module.exports = router;