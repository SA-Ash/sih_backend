const mongoose = require('mongoose');

const modelSchema = new mongoose.Schema({
  version: {
    type: String,
    required: true,
    unique: true
  },
  active: {
    type: Boolean,
    default: false
  },
  deployed_at: {
    type: Date,
    default: Date.now
  },
  config: {
    type: Object,
    default: {}
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Model', modelSchema);