const mongoose = require('mongoose');

const metricSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: ['requests_total', 'infer_calls', 'avg_infer_latency_ms', 'p95_latency_ms', 'anomalies_total']
  },
  value: {
    type: Number,
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  window: {
    type: String,
    enum: ['1min', '5min', '1hour', '1day'],
    default: '1min'
  }
}, {
  timestamps: true
});

metricSchema.index({ type: 1, timestamp: -1 });
metricSchema.index({ type: 1, window: 1, timestamp: -1 });

module.exports = mongoose.model('Metric', metricSchema);