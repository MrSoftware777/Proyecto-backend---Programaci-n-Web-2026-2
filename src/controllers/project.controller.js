const projectService = require("../services/project.service");

exports.createProject = async (req, res, next) => {
  try {
    const project = await projectService.createProject(
      req.body || {},
      req.user.id,
    );
    res.status(201).json({ message: "Proyecto creado con éxito", project });
  } catch (error) {
    next(error);
  }
};

exports.getAllProjects = async (req, res, next) => {
  try {
    const { nombre } = req.query;
    const projects = await projectService.getAllProjects(req.user, { nombre });
    res
      .status(200)
      .json({ message: "Proyectos consultados con éxito", projects });
  } catch (error) {
    next(error);
  }
};

exports.getProjectsByUserId = async (req, res, next) => {
  try {
    const projects = await projectService.getProjectsByUserId(
      req.params.userId,
      req.user,
    );
    res.status(200).json({
      message: "Proyectos del usuario consultados con éxito",
      projects,
    });
  } catch (error) {
    next(error);
  }
};

exports.assignUsersToProject = async (req, res, next) => {
  try {
    const result = await projectService.assignUsersToProject(
      req.body || {},
      req.user.id,
    );
    res.status(200).json({
      message: "Usuario(s) asignado(s) al proyecto exitosamente",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

exports.removeUserFromProject = async (req, res, next) => {
  try {
    const result = await projectService.removeUserFromProject(
      req.body || {},
      req.user.id,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.updateProject = async (req, res, next) => {
  try {
    const project = await projectService.updateProject(
      req.params.id,
      req.body || {},
      req.user.id,
    );
    res
      .status(200)
      .json({ message: "Proyecto actualizado con éxito", project });
  } catch (error) {
    next(error);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const result = await projectService.deleteProject(
      req.params.id,
      req.user.id,
    );
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getProjectById = async (req, res, next) => {
  try {
    const project = await projectService.getProjectById(
      req.params.id,
      req.user,
    );
    res.status(200).json({ message: "Proyecto consultado con éxito", project });
  } catch (error) {
    next(error);
  }
};
