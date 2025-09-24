const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
  request_id: {
    type: String,
    required: true,
    unique: true
  },
  method: {
    type: String,
    required: true
  },
  path: {
    type: String,
    required: true
  },
  params: {
    type: Object,
    default: {}
  },
  headers: {
    type: Object,
    default: {}
  },
  body: {
    type: String,
    default: ''
  },
  model_result: {
    type: Object,
    default: null
  },
  verdict: {
    type: String,
    enum: ['pending', 'allow', 'block', 'model_unavailable'],
    default: 'pending'
  },
  app_id: {
    type: String,
    default: 'unknown'
  },
  score: {
    type: Number,
    default: null
  },
  processing_time_ms: {
    type: Number,
    default: null
  }
}, {
  timestamps: true
});

requestSchema.index({ request_id: 1 });
requestSchema.index({ verdict: 1 });
requestSchema.index({ createdAt: -1 });
requestSchema.index({ app_id: 1 });
requestSchema.index({ score: 1 });

module.exports = mongoose.model('Request', requestSchema);