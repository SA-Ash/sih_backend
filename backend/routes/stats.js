const express = require('express');
const router = express.Router();
const Request = require('../models/Request');
const Stat = require('../models/Stat');
const { optionalAdminAuth } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');

// GET /stats - Detailed statistics
router.get('/stats', optionalAdminAuth, asyncHandler(async (req, res) => {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  try {
    // Get daily aggregates
    const dailyStats = await Request.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }
          },
          count: { $sum: 1 },
          blocked: {
            $sum: { $cond: [{ $eq: ["$verdict", "block"] }, 1, 0] }
          },
          allowed: {
            $sum: { $cond: [{ $eq: ["$verdict", "allow"] }, 1, 0] }
          },
          pending: {
            $sum: { $cond: [{ $eq: ["$verdict", "pending"] }, 1, 0] }
          },
          unavailable: {
            $sum: { $cond: [{ $eq: ["$verdict", "model_unavailable"] }, 1, 0] }
          },
          avg_processing_time: { $avg: "$processing_time_ms" }
        }
      },
      {
        $sort: { "_id.day": -1 }
      },
      {
        $limit: 30
      }
    ]);

    // Get app-wise aggregates
    const appStats = await Request.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: "$app_id",
          count: { $sum: 1 },
          blocked: {
            $sum: { $cond: [{ $eq: ["$verdict", "block"] }, 1, 0] }
          },
          avg_score: { $avg: "$score" }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 20
      }
    ]);

    // Get score histogram
    const scoreHistogram = await Request.aggregate([
      {
        $match: {
          createdAt: { $gte: thirtyDaysAgo },
          score: { $ne: null }
        }
      },
      {
        $bucket: {
          groupBy: "$score",
          boundaries: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
          default: "other",
          output: {
            count: { $sum: 1 }
          }
        }
      }
    ]);

    // Format response
    const response = {
      by_day: dailyStats.map(stat => ({
        day: stat._id.day,
        count: stat.count,
        blocked: stat.blocked,
        allowed: stat.allowed,
        pending: stat.pending,
        model_unavailable: stat.unavailable,
        block_rate: stat.count > 0 ? (stat.blocked / stat.count).toFixed(3) : '0.000',
        avg_processing_time_ms: stat.avg_processing_time ? Math.round(stat.avg_processing_time) : null
      })),
      by_app: appStats.map(stat => ({
        app_id: stat._id || 'unknown',
        count: stat.count,
        blocked: stat.blocked,
        block_rate: stat.count > 0 ? (stat.blocked / stat.count).toFixed(3) : '0.000',
        avg_score: stat.avg_score ? stat.avg_score.toFixed(3) : null
      })),
      score_hist: {
        bins: scoreHistogram.reduce((acc, bucket) => {
          const key = bucket._id === "other" ? "1.0+" : `${bucket._id}-${bucket._id + 0.1}`;
          acc[key] = bucket.count;
          return acc;
        }, {})
      }
    };

    res.json(response);

  } catch (error) {
    console.error('Stats aggregation error:', error);
    res.status(500).json({
      error: 'Failed to generate statistics',
      code: 500
    });
  }
}));

module.exports = router;