const { Op } = require("sequelize");
const Project = require("../models/project.model");
const User = require("../models/user.model");
const UserProject = require("../models/userProject.model");
const ROLES = require("../utils/constants");

// Utilidad interna para construir errores con código de estado HTTP
const createHttpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Relaciones estándar para retornar información completa del proyecto
const projectIncludes = [
  {
    model: User,
    as: "administrador",
    attributes: ["id", "nombre", "email"],
  },
  {
    model: User,
    as: "usuarios",
    attributes: ["id", "nombre", "email", "rol_id"],
    through: { attributes: [] },
  },
];

exports.createProject = async (data, adminFromToken) => {
  try {
    const { nombre, descripcion, administrador_id } = data;

    if (!nombre || !nombre.trim()) {
      throw createHttpError("El nombre del proyecto es obligatorio", 400);
    }

    // Validar administrador responsable del proyecto
    let assignedAdminId = adminFromToken;
    if (administrador_id) {
      const adminUser = await User.findByPk(administrador_id);
      if (!adminUser || adminUser.rol_id !== ROLES.ADMIN) {
        throw createHttpError(
          "El administrador asignado no existe o no tiene rol de administrador",
          400,
        );
      }
      assignedAdminId = adminUser.id;
    }

    const newProject = await Project.create({
      nombre: nombre.trim(),
      descripcion: descripcion ? descripcion.trim() : null,
      administrador_id: assignedAdminId,
    });

    return await Project.findByPk(newProject.id, { include: projectIncludes });
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al crear el proyecto: ${err.message}`, 500);
  }
};

exports.getAllProjects = async (userFromToken, filters = {}) => {
  try {
    const whereClause = {};

    if (filters.nombre && filters.nombre.trim()) {
      whereClause.nombre = { [Op.iLike]: `%${filters.nombre.trim()}%` };
    }

    // Administrador: solo proyectos bajo su administración
    if (userFromToken.rol_id === ROLES.ADMIN) {
      whereClause.administrador_id = userFromToken.id;
      return await Project.findAll({
        where: whereClause,
        include: projectIncludes,
        order: [["id", "ASC"]],
      });
    }

    // Usuario regular: solo proyectos en los que participa
    const assignments = await UserProject.findAll({
      where: { usuario_id: userFromToken.id },
      attributes: ["proyecto_id"],
    });
    const projectIds = assignments.map((item) => item.proyecto_id);

    if (projectIds.length === 0) {
      return [];
    }

    whereClause.id = { [Op.in]: projectIds };
    return await Project.findAll({
      where: whereClause,
      include: projectIncludes,
      order: [["id", "ASC"]],
    });
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al obtener los proyectos: ${err.message}`, 500);
  }
};

exports.getProjectsByUserId = async (targetUserId, userFromToken) => {
  try {
    const parsedTargetId = Number(targetUserId);
    const targetUser = await User.findByPk(parsedTargetId, {
      include: {
        model: Project,
        through: { attributes: [] },
        as: "proyectos",
        include: projectIncludes,
      },
    });

    if (!targetUser) {
      throw createHttpError("Usuario no encontrado", 404);
    }

    // Validar autorización según el rol del usuario autenticado
    if (
      userFromToken.rol_id === ROLES.USER &&
      parsedTargetId !== userFromToken.id
    ) {
      throw createHttpError(
        "Acceso denegado, no tiene permiso para consultar los proyectos de otro usuario",
        403,
      );
    }

    if (
      userFromToken.rol_id === ROLES.ADMIN &&
      targetUser.id !== userFromToken.id &&
      targetUser.administrador_id !== userFromToken.id
    ) {
      throw createHttpError(
        "Acceso denegado, este usuario no está bajo su administración",
        403,
      );
    }

    return targetUser.proyectos;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(
      `Error al obtener proyectos del usuario: ${err.message}`,
      500,
    );
  }
};

exports.assignUsersToProject = async (data, adminFromToken) => {
  try {
    const proyecto_id = data.proyecto_id || data.projectId || data.project_id;
    const rawUserIds = data.usuarios_ids || data.userIds;
    const singleUserId = data.usuario_id || data.userId || data.user_id;

    const userIds = Array.isArray(rawUserIds)
      ? rawUserIds.map(Number)
      : singleUserId
        ? [Number(singleUserId)]
        : [];

    if (!proyecto_id || userIds.length === 0) {
      throw createHttpError(
        "Se requiere proyecto_id y al menos un usuario_id",
        400,
      );
    }

    // Validar existencia y pertenencia del proyecto al administrador autenticado
    const project = await Project.findByPk(proyecto_id);
    if (!project) {
      throw createHttpError("Proyecto no encontrado", 404);
    }

    if (project.administrador_id !== adminFromToken) {
      throw createHttpError(
        "Acceso denegado, este proyecto no está bajo su administración",
        403,
      );
    }

    // Validar que todos los usuarios existan y pertenezcan a la administración correspondiente
    const createdAssignments = [];
    for (const usuario_id of userIds) {
      const user = await User.findByPk(usuario_id);
      if (!user) {
        throw createHttpError(`Usuario con ID ${usuario_id} no encontrado`, 404);
      }

      if (user.administrador_id !== adminFromToken) {
        throw createHttpError(
          `Acceso denegado, el usuario ${user.nombre} no está bajo su administración`,
          403,
        );
      }

      const existingAssignment = await UserProject.findOne({
        where: { usuario_id, proyecto_id },
      });

      if (existingAssignment) {
        if (userIds.length === 1) {
          throw createHttpError(
            "El usuario ya se encuentra asignado a este proyecto",
            409,
          );
        }
        continue;
      }

      const created = await UserProject.create({ usuario_id, proyecto_id });
      createdAssignments.push(created);
    }

    if (createdAssignments.length === 0) {
      throw createHttpError(
        "Los usuarios seleccionados ya se encuentran asignados a este proyecto",
        409,
      );
    }

    return userIds.length === 1 ? createdAssignments[0] : createdAssignments;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(
      `Error al asignar usuario al proyecto: ${err.message}`,
      500,
    );
  }
};

exports.removeUserFromProject = async (data, adminFromToken) => {
  try {
    const usuario_id = data.usuario_id || data.userId || data.user_id;
    const proyecto_id = data.proyecto_id || data.projectId || data.project_id;

    if (!usuario_id || !proyecto_id) {
      throw createHttpError(
        "Se requiere usuario_id y proyecto_id",
        400,
      );
    }

    // Validar existencia y pertenencia del proyecto al administrador autenticado
    const project = await Project.findByPk(proyecto_id);
    if (!project) {
      throw createHttpError("Proyecto no encontrado", 404);
    }

    if (project.administrador_id !== adminFromToken) {
      throw createHttpError(
        "Acceso denegado, este proyecto no está bajo su administración",
        403,
      );
    }

    // Validar pertenencia del usuario a la administración correspondiente
    const user = await User.findByPk(usuario_id);
    if (!user) {
      throw createHttpError("Usuario no encontrado", 404);
    }

    if (
      user.administrador_id !== null &&
      user.administrador_id !== adminFromToken
    ) {
      throw createHttpError(
        "Acceso denegado, este usuario no está bajo su administración",
        403,
      );
    }

    const result = await UserProject.destroy({
      where: {
        usuario_id,
        proyecto_id,
      },
    });
    if (result === 0) {
      throw createHttpError("Asignación no encontrada", 404);
    }
    return { message: "Usuario removido del proyecto exitosamente" };
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(
      `Error al remover usuario del proyecto: ${err.message}`,
      500,
    );
  }
};

exports.updateProject = async (id, data, adminFromToken) => {
  try {
    const project = await Project.findByPk(id);
    if (!project) {
      throw createHttpError("Proyecto no encontrado", 404);
    }

    // Verificar que el proyecto pertenezca al administrador autenticado
    if (project.administrador_id !== adminFromToken) {
      throw createHttpError(
        "Acceso denegado, este proyecto no está bajo su administración",
        403,
      );
    }

    const updatePayload = {};
    if (data.nombre !== undefined) updatePayload.nombre = data.nombre.trim();
    if (data.descripcion !== undefined) {
      updatePayload.descripcion = data.descripcion;
    }
    if (data.administrador_id !== undefined) {
      const adminUser = await User.findByPk(data.administrador_id);
      if (!adminUser || adminUser.rol_id !== ROLES.ADMIN) {
        throw createHttpError(
          "El administrador asignado no existe o no tiene rol de administrador",
          400,
        );
      }
      updatePayload.administrador_id = adminUser.id;
    }

    await project.update(updatePayload);
    return await Project.findByPk(project.id, { include: projectIncludes });
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al actualizar el proyecto: ${err.message}`, 500);
  }
};

exports.deleteProject = async (id, adminFromToken) => {
  try {
    const project = await Project.findByPk(id);
    if (!project) {
      throw createHttpError("Proyecto no encontrado", 404);
    }

    // Verificar que el proyecto pertenezca al administrador autenticado
    if (project.administrador_id !== adminFromToken) {
      throw createHttpError(
        "Acceso denegado, este proyecto no está bajo su administración",
        403,
      );
    }

    await project.destroy();
    return { message: "Proyecto eliminado con éxito" };
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al eliminar el proyecto: ${err.message}`, 500);
  }
};

exports.getProjectById = async (id, userFromToken) => {
  try {
    const project = await Project.findByPk(id, { include: projectIncludes });
    if (!project) {
      throw createHttpError("Proyecto no encontrado", 404);
    }

    // Validar autorización según el rol y la relación con el proyecto
    if (userFromToken.rol_id === ROLES.ADMIN) {
      if (project.administrador_id !== userFromToken.id) {
        throw createHttpError(
          "Acceso denegado, este proyecto no está bajo su administración",
          403,
        );
      }
    } else {
      const isAssigned = project.usuarios.some(
        (user) => user.id === userFromToken.id,
      );
      if (!isAssigned) {
        throw createHttpError(
          "Acceso denegado, no está asignado a este proyecto",
          403,
        );
      }
    }

    return project;
  } catch (err) {
    if (err.statusCode) throw err;
    throw createHttpError(`Error al obtener el proyecto: ${err.message}`, 500);
  }
};
