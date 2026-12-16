import { Router } from "express";
import { isObjectId } from "./validation.js";

function validateProjectBody(body, partial = false) {
  const errors = [];
  if (!partial || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length === 0) {
      errors.push("name is required");
    } else if (body.name.trim().length > 120) {
      errors.push("name must be at most 120 characters");
    }
  }
  if (!partial && body.parent !== undefined && body.parent !== null && !isObjectId(body.parent)) {
    errors.push("parent must be a valid project id");
  }
  return errors;
}

export function createProjectRouter({ repository }) {
  const router = Router();

  router.param("id", (request, response, next, id) => {
    if (!isObjectId(id)) {
      response.status(400).json({ error: "Invalid project id" });
      return;
    }
    next();
  });

  router.get("/", async (request, response, next) => {
    try {
      response.json({ projects: await repository.list(request.workspaceId) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/", async (request, response, next) => {
    try {
      const errors = validateProjectBody(request.body);
      if (errors.length) {
        response.status(400).json({ error: "Invalid project", details: errors });
        return;
      }

      const parentId = request.body.parent ?? null;
      if (parentId) {
        const parent = await repository.find(parentId, request.workspaceId);
        if (!parent || parent.parent) {
          response.status(400).json({ error: "Subprojects must belong to a project in this workspace" });
          return;
        }
      }

      const project = await repository.create({
        name: request.body.name.trim(),
        parent: parentId,
        workspace: request.workspaceId
      });
      response.status(201).json({ project });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/:id", async (request, response, next) => {
    try {
      const errors = validateProjectBody(request.body, true);
      if (errors.length) {
        response.status(400).json({ error: "Invalid project", details: errors });
        return;
      }
      const project = await repository.update(
        request.params.id,
        { name: request.body.name.trim() },
        request.workspaceId
      );
      if (!project) {
        response.status(404).json({ error: "Project not found" });
        return;
      }
      response.json({ project });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/:id", async (request, response, next) => {
    try {
      const project = await repository.find(request.params.id, request.workspaceId);
      if (!project) {
        response.status(404).json({ error: "Project not found" });
        return;
      }
      if (await repository.hasChildren(request.params.id, request.workspaceId)) {
        response.status(409).json({ error: "Delete this project's subprojects first" });
        return;
      }
      if (await repository.hasTasks(request.params.id, request.workspaceId)) {
        response.status(409).json({ error: "Move this project's tasks to another project before deleting it" });
        return;
      }
      await repository.remove(request.params.id, request.workspaceId);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
