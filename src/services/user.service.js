const { Op } = require("sequelize");
const User = require("../models/user.model");
const ROLES = require("../utils/constants");
const bcrypt = require("bcryptjs");

// Utilidad interna para construir errores con código de estado HTTP
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

exports.createUser = async (
  nombre,
  email,
  password,
  rol_id,
  administrador_id,
) => {
  try {
    if (!nombre || !email || !password || !rol_id) {
      throw createHttpError(
        "Todos los campos obligatorios deben ser proporcionados",
        400,
      );
    }

    if (![ROLES.ADMIN, ROLES.USER].includes(Number(rol_id))) {
      throw createHttpError("El rol especificado no es válido", 400);
    }

    // Validar unicidad del correo electrónico
    const userExists = await User.findOne({ where: { email } });
    if (userExists) {
      throw createHttpError("El email ya está en uso", 409);
    }

    // Validar administrador asignado si corresponde
    if (administrador_id) {
      const adminUser = await User.findByPk(administrador_id);
      if (!adminUser || adminUser.rol_id !== ROLES.ADMIN) {
        throw createHttpError(
          "El administrador asignado no existe o no tiene rol de administrador",
          400,
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create({
      nombre,
      email,
      password: hashedPassword,
      rol_id,
      administrador_id,
    });

    const userResponse = newUser.toJSON();
    delete userResponse.password;
    return userResponse;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al crear el usuario: ${err.message}`, 500);
  }
};

exports.updateUser = async (
  id,
  nombre,
  email,
  rol_id,
  administrador_id,
  admin_from_token,
) => {
  try {
    const user = await User.findByPk(id);

    if (!user) {
      throw createHttpError("Usuario no encontrado", 404);
    }

    // Verificar que el usuario pertenezca al administrador autenticado
    if (user.administrador_id !== admin_from_token) {
      throw createHttpError(
        "Acceso denegado, este usuario no está bajo su administración",
        403,
      );
    }

    if (email && email !== user.email) {
      const userExists = await User.findOne({ where: { email } });
      if (userExists) {
        throw createHttpError("El email ya está en uso", 409);
      }
    }

    await user.update({
      nombre,
      email,
      rol_id,
      administrador_id,
    });

    const userResponse = user.toJSON();
    delete userResponse.password;
    return userResponse;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al actualizar el usuario: ${err.message}`, 500);
  }
};

exports.getAllUsersByAdministradorId = async (
  administrador_id,
  filters = {},
) => {
  try {
    const whereClause = { administrador_id };

    // Aplicar filtros dinámicos por nombre y correo electrónico
    if (filters.nombre && filters.nombre.trim()) {
      whereClause.nombre = { [Op.iLike]: `%${filters.nombre.trim()}%` };
    }

    if (filters.email && filters.email.trim()) {
      whereClause.email = { [Op.iLike]: `%${filters.email.trim()}%` };
    }

    const users = await User.findAll({
      where: whereClause,
      attributes: { exclude: ["password"] },
      order: [["id", "ASC"]],
    });
    return users;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al obtener los usuarios: ${err.message}`, 500);
  }
};

exports.deleteUser = async (id, admin_from_token) => {
  try {
    const user = await User.findByPk(id);

    if (!user) {
      throw createHttpError("Usuario no encontrado", 404);
    }

    // Verificar que el usuario pertenezca al administrador autenticado
    if (user.administrador_id !== admin_from_token) {
      throw createHttpError(
        "Acceso denegado, este usuario no está bajo su administración",
        403,
      );
    }

    await user.destroy();
    return { message: "Usuario eliminado con éxito" };
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al eliminar el usuario: ${err.message}`, 500);
  }
};

exports.getAllUsersByRolId = async (rol_id) => {
  try {
    const users = await User.findAll({
      where: { rol_id },
      attributes: { exclude: ["password"] },
      order: [["id", "ASC"]],
    });
    return users;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al obtener los usuarios: ${err.message}`, 500);
  }
};
