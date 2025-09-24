require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const routes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');
const { initializeWorker } = require('./workers/mlWorker');
const { initializeWebSocket } = require('./utils/websocket');
const { initializeCache } = require('./utils/cache');

const app = express();
const PORT = process.env.PORT || 4000;

// Security middleware
app.use(helmet());
app.use(cors());
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000 // limit each IP to 1000 requests per windowMs
});
app.use(limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/', routes);

// Error handling
app.use(errorHandler);

// Start time for uptime calculation
const startTime = Date.now();
app.locals.startTime = startTime;

// MongoDB connection
// Initialize cache first (doesn't depend on MongoDB)
initializeCache();

// Initialize worker (has fallback for no Redis)
initializeWorker();

// Start server regardless of MongoDB status
const server = app.listen(PORT, () => {
  console.log(`WAF Backend running on port ${PORT}`);
});

// Initialize WebSocket
initializeWebSocket(server);

// Try to connect to MongoDB (non-blocking)
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
})
.then(() => {
  console.log('Connected to MongoDB');
})
.catch(err => {
  console.error('MongoDB connection failed:', err.message);
  console.log('Server running without MongoDB - database operations will fail gracefully');
});

module.exports = app;