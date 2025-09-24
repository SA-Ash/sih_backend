const Metric = require('../models/Metric');

const updateMetric = async (type, value, window = '1min') => {
  try {
    await Metric.create({
      type,
      value,
      window,
      timestamp: new Date()
    });
  } catch (error) {
    console.error('Error updating metric:', error);
  }
};

const incrementCounter = async (type) => {
  await updateMetric(type, 1);
};

const recordLatency = async (latencyMs) => {
  await updateMetric('avg_infer_latency_ms', latencyMs);
};

const getMetrics = async () => {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  // Get recent metrics
  const recentMetrics = await Metric.find({
    timestamp: { $gte: oneHourAgo }
  });

  // Calculate aggregates
  const metrics = {
    requests_total: 0,
    infer_calls: 0,
    avg_infer_latency_ms: 0,
    p95_latency_ms: 0,
    anomalies_total: 0
  };

  const latencies = [];

  recentMetrics.forEach(metric => {
    if (metric.type === 'requests_total') {
      metrics.requests_total += metric.value;
    } else if (metric.type === 'infer_calls') {
      metrics.infer_calls += metric.value;
    } else if (metric.type === 'avg_infer_latency_ms') {
      latencies.push(metric.value);
    } else if (metric.type === 'anomalies_total') {
      metrics.anomalies_total += metric.value;
    }
  });

  // Calculate average latency
  if (latencies.length > 0) {
    metrics.avg_infer_latency_ms = Math.round(
      latencies.reduce((sum, lat) => sum + lat, 0) / latencies.length
    );

    // Calculate P95 latency
    latencies.sort((a, b) => a - b);
    const p95Index = Math.ceil(latencies.length * 0.95) - 1;
    metrics.p95_latency_ms = latencies[p95Index] || 0;
  }

  return metrics;
};

module.exports = {
  updateMetric,
  incrementCounter,
  recordLatency,
  getMetrics
};