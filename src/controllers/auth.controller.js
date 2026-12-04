const authService = require("../services/auth.service");

// Controlador de inicio de sesión
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({
        message: "Debe proporcionar correo electrónico y contraseña",
      });
    }

    const token = await authService.loginUser(email, password);
    res.status(200).json({
      message: "Inicio de sesión exitoso",
      token,
    });
  } catch (error) {
    if (
      error.message.includes("Usuario no encontrado") ||
      error.message.includes("Contraseña incorrecta")
    ) {
      return res.status(401).json({ message: error.message });
    }
    next(error);
  }
};
