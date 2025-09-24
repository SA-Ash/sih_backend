const Queue = require('bull');
const axios = require('axios');
const Request = require('../models/Request');
const { emitPredictionResult } = require('../utils/websocket');
const { setCachedVerdict } = require('../utils/cache');
const { incrementCounter, recordLatency } = require('../utils/metrics');

let predictionQueue;
let batchPredictionQueue;

const initializeWorker = async () => {
  try {
    // Initialize queues
    predictionQueue = new Queue('prediction queue', process.env.REDIS_URL || 'redis://127.0.0.1:6379');
    batchPredictionQueue = new Queue('batch prediction queue', process.env.REDIS_URL || 'redis://127.0.0.1:6379');

    // Process single predictions
    predictionQueue.process(async (job) => {
      const { requestId } = job.data;
      await processPrediction(requestId);
    });

    // Process batch predictions
    batchPredictionQueue.process(async (job) => {
      const { batchId, requestIds } = job.data;
      await processBatchPrediction(batchId, requestIds);
    });

    console.log('ML Worker initialized');
  } catch (error) {
    console.error('Failed to initialize ML Worker:', error);
    // Fallback to in-memory processing if Redis is unavailable
    console.log('Using in-memory fallback for job processing');
  }
};

const processPrediction = async (requestId) => {
  const startTime = Date.now();
  
  try {
    // Get request from database
    const request = await Request.findOne({ request_id: requestId });
    if (!request) {
      console.error(`Request ${requestId} not found`);
      return;
    }

    await incrementCounter('infer_calls');

    // Prepare payload for ML server
    const payload = {
      request_id: request.request_id,
      method: request.method,
      path: request.path,
      params: request.params,
      headers: request.headers,
      body: request.body
    };

    try {
      // Call ML server
      const response = await axios.post(
        `${process.env.MODEL_SERVER_URL}/predict`,
        payload,
        {
          timeout: parseInt(process.env.MODEL_TIMEOUT_MS) || 200,
          headers: {
            'X-API-KEY': process.env.MODEL_API_KEY,
            'Content-Type': 'application/json'
          }
        }
      );

      const modelResult = response.data;
      const verdict = determineVerdict(modelResult);
      const processingTime = Date.now() - startTime;

      // Update request in database
      await Request.updateOne(
        { request_id: requestId },
        {
          model_result: modelResult,
          verdict: verdict,
          score: modelResult.score || null,
          processing_time_ms: processingTime
        }
      );

      // Update cache
      setCachedVerdict(payload, verdict, modelResult);

      // Record metrics
      await recordLatency(processingTime);
      if (verdict === 'block') {
        await incrementCounter('anomalies_total');
      }

      // Emit WebSocket event
      emitPredictionResult(requestId, verdict, modelResult);

    } catch (mlError) {
      console.error(`ML server error for request ${requestId}:`, mlError.message);
      
      const processingTime = Date.now() - startTime;
      
      // Handle timeout or ML server unavailable
      await Request.updateOne(
        { request_id: requestId },
        {
          verdict: 'model_unavailable',
          processing_time_ms: processingTime,
          model_result: { error: 'ML server timeout or unavailable' }
        }
      );

      // Update cache with unavailable verdict
      setCachedVerdict(payload, 'model_unavailable');

      // Emit WebSocket event
      emitPredictionResult(requestId, 'model_unavailable', null);
    }

  } catch (error) {
    console.error(`Error processing prediction for ${requestId}:`, error);
  }
};

const processBatchPrediction = async (batchId, requestIds) => {
  console.log(`Processing batch ${batchId} with ${requestIds.length} requests`);

  try {
    // Try batch endpoint first
    const requests = await Request.find({ 
      request_id: { $in: requestIds } 
    });

    const payload = requests.map(request => ({
      request_id: request.request_id,
      method: request.method,
      path: request.path,
      params: request.params,
      headers: request.headers,
      body: request.body
    }));

    try {
      const response = await axios.post(
        `${process.env.MODEL_SERVER_URL}/predict_batch`,
        payload,
        {
          timeout: (parseInt(process.env.MODEL_TIMEOUT_MS) || 200) * 5, // 5x timeout for batch
          headers: {
            'X-API-KEY': process.env.MODEL_API_KEY,
            'Content-Type': 'application/json'
          }
        }
      );

      const results = response.data;
      
      // Update all requests
      for (const result of results) {
        const verdict = determineVerdict(result);
        
        await Request.updateOne(
          { request_id: result.request_id },
          {
            model_result: result,
            verdict: verdict,
            score: result.score || null
          }
        );

        // Update cache and emit events
        const originalRequest = requests.find(r => r.request_id === result.request_id);
        if (originalRequest) {
          setCachedVerdict(originalRequest, verdict, result);
          emitPredictionResult(result.request_id, verdict, result);
        }
      }

    } catch (batchError) {
      console.log('Batch endpoint failed, falling back to individual processing');
      
      // Fallback to individual processing
      for (const requestId of requestIds) {
        await processPrediction(requestId);
      }
    }

  } catch (error) {
    console.error(`Error processing batch ${batchId}:`, error);
  }
};

const determineVerdict = (modelResult) => {
  if (!modelResult || typeof modelResult.score !== 'number') {
    return 'allow'; // Default to allow if no valid score
  }

  // Example logic - adjust thresholds as needed
  if (modelResult.score >= 0.7) {
    return 'block';
  } else {
    return 'allow';
  }
};

const queuePrediction = async (requestId) => {
  if (predictionQueue) {
    await predictionQueue.add({ requestId }, {
      attempts: 3,
      backoff: 'exponential',
      delay: 0
    });
  } else {
    // Fallback to immediate processing
    setImmediate(() => processPrediction(requestId));
  }
};

const queueBatchPrediction = async (batchId, requestIds) => {
  if (batchPredictionQueue) {
    await batchPredictionQueue.add({ batchId, requestIds }, {
      attempts: 3,
      backoff: 'exponential',
      delay: 0
    });
  } else {
    // Fallback to immediate processing
    setImmediate(() => processBatchPrediction(batchId, requestIds));
  }
};

module.exports = {
  initializeWorker,
  queuePrediction,
  queueBatchPrediction,
  processPrediction,
  processBatchPrediction
};