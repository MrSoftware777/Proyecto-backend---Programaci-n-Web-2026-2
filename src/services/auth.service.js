const User = require("../models/user.model");
const RolePermission = require("../models/rolePermission.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");

dotenv.config();
const SECRET_KEY = process.env.JWT_SECRET;

exports.loginUser = async (email, password) => {
  try {
    // Verificar si el usuario existe
    const user = await User.findOne({ where: { email } });
    if (!user) {
      throw new Error("Usuario no encontrado");
    }

    // Verificar si la contraseña coincide con el hash almacenado
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new Error("Contraseña incorrecta");
    }

    // Consultar los permisos asociados al rol del usuario
    const rolePermissions = await RolePermission.findAll({
      where: { rol_id: user.rol_id },
      attributes: ["permiso_id"],
    });
    const permisos = rolePermissions.map((rp) => rp.permiso_id);

    // Generar token JWT con datos de sesión, rol y permisos
    const token = jwt.sign(
      {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        rol_id: user.rol_id,
        permisos,
      },
      SECRET_KEY,
      { expiresIn: "1h" },
    );

    return token;
  } catch (err) {
    throw new Error(`Error al iniciar sesión: ${err.message}`);
  }
};
