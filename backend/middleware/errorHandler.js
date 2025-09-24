const errorHandler = (error, req, res, next) => {
  console.error('Error:', error);

  // MongoDB validation errors
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation error: ' + Object.values(error.errors).map(e => e.message).join(', '),
      code: 400
    });
  }

  // MongoDB duplicate key error
  if (error.code === 11000) {
    return res.status(409).json({
      error: 'Duplicate entry',
      code: 409
    });
  }

  // Axios timeout or network errors
  if (error.code === 'ECONNABORTED' || error.code === 'ECONNREFUSED') {
    return res.status(503).json({
      error: 'Model server unavailable',
      code: 503
    });
  }

  // Default error
  res.status(500).json({
    error: error.message || 'Internal server error',
    code: 500
  });
};

module.exports = {
  errorHandler
};
