const mongoose = require('mongoose');

const statSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: ['daily_summary', 'app_summary', 'score_histogram']
  },
  key: {
    type: String,
    required: true
  },
  data: {
    type: Object,
    required: true
  },
  date: {
    type: String, // YYYY-MM-DD format
    required: true
  }
}, {
  timestamps: true
});

statSchema.index({ type: 1, key: 1, date: 1 });
statSchema.index({ date: -1 });

module.exports = mongoose.model('Stat', statSchema);