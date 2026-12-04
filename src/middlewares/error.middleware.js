// Middleware global para centralizar el manejo de errores HTTP
const errorHandler = (err, req, res, next) => {
  console.error(err.stack);
  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 ? "Algo salió mal" : err.message || "Error en la solicitud";

  res.status(statusCode).json({
    message,
    error: err.message,
  });
};

module.exports = errorHandler;
