import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";

const projectId = "64b7f0c2a1b2c3d4e5f60718";
const subprojectId = "64b7f0c2a1b2c3d4e5f60719";

function makeServer(repository) {
  const app = createApp({
    getDatabaseState: () => "connected",
    projectRepository: repository,
    authMiddleware: (_request, _response, next) => {
      _request.workspaceId = "64b7f0c2a1b2c3d4e5f60720";
      next();
    }
  });
  return app.listen(0);
}

test("projects and one-level subprojects are workspace-scoped", async () => {
  const created = [];
  const repository = {
    list: async (workspace) => {
      assert.equal(workspace, "64b7f0c2a1b2c3d4e5f60720");
      return [];
    },
    find: async (id, workspace) => {
      assert.equal(workspace, "64b7f0c2a1b2c3d4e5f60720");
      if (id === projectId) return { _id: projectId, parent: null };
      if (id === subprojectId) return { _id: subprojectId, parent: projectId };
      return null;
    },
    create: async (input) => {
      created.push(input);
      return { _id: subprojectId, ...input };
    },
    update: async () => null,
    remove: async () => null,
    hasChildren: async () => false,
    hasTasks: async () => false
  };
  const server = makeServer(repository);
  const { port } = server.address();

  try {
    const listed = await fetch(`http://127.0.0.1:${port}/api/projects`);
    assert.equal(listed.status, 200);

    const subproject = await fetch(`http://127.0.0.1:${port}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "  Mobile app  ", parent: projectId })
    });
    assert.equal(subproject.status, 201);
    assert.equal(created[0].name, "Mobile app");
    assert.equal(created[0].parent, projectId);

    const nested = await fetch(`http://127.0.0.1:${port}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Nested", parent: subprojectId })
    });
    assert.equal(nested.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("project deletion requires removing subprojects and reassigning tasks first", async () => {
  let children = true;
  let tasks = true;
  let removed = false;
  const repository = {
    list: async () => [],
    find: async () => ({ _id: projectId, parent: null }),
    create: async () => null,
    update: async () => null,
    remove: async () => { removed = true; },
    hasChildren: async () => children,
    hasTasks: async () => tasks
  };
  const server = makeServer(repository);
  const { port } = server.address();
  const remove = () => fetch(`http://127.0.0.1:${port}/api/projects/${projectId}`, { method: "DELETE" });

  try {
    assert.equal((await remove()).status, 409);
    children = false;
    assert.equal((await remove()).status, 409);
    tasks = false;
    assert.equal((await remove()).status, 204);
    assert.equal(removed, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
