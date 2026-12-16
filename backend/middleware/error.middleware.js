function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Endpoint not found: ${req.originalUrl}`,
    error: 'NOT_FOUND',
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      message: 'Le fichier dépasse la taille maximale autorisée de 300 Mo.',
      error: 'FILE_TOO_LARGE',
    });
  }

  const statusCode = err.statusCode || 500;

  res.status(statusCode).json({
    success: false,
    message: err.message || 'An unexpected server error occurred.',
    error: err.error || err.name || 'SERVER_ERROR',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
