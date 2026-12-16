import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";

function makeServer(repository) {
  return createApp({
    getDatabaseState: () => "connected",
    taskRepository: repository
  }).listen(0);
}

test("task API validates and creates tasks", async () => {
  const tasks = [];
  const repository = {
    list: async () => tasks,
    create: async (input) => ({ _id: "1", ...input }),
    update: async () => null,
    remove: async () => false
  };
  const server = makeServer(repository);
  const { port } = server.address();

  try {
    const invalid = await fetch(`http://127.0.0.1:${port}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "" })
    });
    assert.equal(invalid.status, 400);

    const created = await fetch(`http://127.0.0.1:${port}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Ship board", priority: "high" })
    });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).task.title, "Ship board");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("task API deletes a task from the authenticated workspace", async () => {
  let removed;
  const workspaceId = "64b7f0c2a1b2c3d4e5f60720";
  const taskId = "64b7f0c2a1b2c3d4e5f60718";
  const server = createApp({
    getDatabaseState: () => "connected",
    taskRepository: {
      list: async () => [],
      create: async () => null,
      update: async () => null,
      remove: async (id, workspace) => { removed = { id, workspace }; return { _id: id }; }
    },
    authMiddleware: (request, _response, next) => {
      request.workspaceId = workspaceId;
      next();
    }
  }).listen(0);
  const { port } = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/tasks/${taskId}`, { method: "DELETE" });
    assert.equal(response.status, 204);
    assert.deepEqual(removed, { id: taskId, workspace: workspaceId });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("task API ignores fields clients are not allowed to write", async () => {
  let updateInput;
  let createInput;
  const repository = {
    list: async () => [],
    create: async (input) => { createInput = input; return { _id: "1", ...input }; },
    update: async (_id, input) => { updateInput = input; return { _id: "1", ...input }; },
    remove: async () => false
  };
  const server = makeServer(repository);
  const { port } = server.address();

  try {
    const patched = await fetch(`http://127.0.0.1:${port}/api/tasks/64b7f0c2a1b2c3d4e5f60718`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Renamed", workspace: "someone-elses-workspace", createdAt: "2000-01-01" })
    });
    assert.equal(patched.status, 200);
    assert.deepEqual(updateInput, { title: "Renamed" });

    await fetch(`http://127.0.0.1:${port}/api/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "New", _id: "forged", workspace: "someone-elses-workspace" })
    });
    assert.deepEqual(createInput, { title: "New", workspace: undefined });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("task API enforces the same length limits as the schema", async () => {
  const repository = {
    list: async () => [],
    create: async (input) => ({ _id: "1", ...input }),
    update: async () => null,
    remove: async () => false
  };
  const server = makeServer(repository);
  const { port } = server.address();
  const post = (body) => fetch(`http://127.0.0.1:${port}/api/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const patch = (body) => fetch(`http://127.0.0.1:${port}/api/tasks/64b7f0c2a1b2c3d4e5f60718`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });

  try {
    const maxLengthTitle = await post({ title: "x".repeat(50) });
    assert.equal(maxLengthTitle.status, 201);

    const longTitle = await post({ title: "x".repeat(51) });
    assert.equal(longTitle.status, 400);
    assert.deepEqual((await longTitle.json()).details, ["title must be at most 50 characters"]);

    const longUpdatedTitle = await patch({ title: "x".repeat(51) });
    assert.equal(longUpdatedTitle.status, 400);

    const longNextAction = await post({ title: "Ok", nextAction: "x".repeat(501) });
    assert.equal(longNextAction.status, 400);

    const badDescription = await post({ title: "Ok", description: 42 });
    assert.deepEqual((await badDescription.json()).details, [
      "description must be a string with at most 2000 characters"
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("task project assignments must reference a project and its own subproject", async () => {
  const projectId = "64b7f0c2a1b2c3d4e5f60718";
  const subprojectId = "64b7f0c2a1b2c3d4e5f60719";
  const otherSubprojectId = "64b7f0c2a1b2c3d4e5f60720";
  let created;
  const projects = new Map([
    [projectId, { _id: projectId, parent: null }],
    [subprojectId, { _id: subprojectId, parent: projectId }],
    [otherSubprojectId, { _id: otherSubprojectId, parent: "64b7f0c2a1b2c3d4e5f60721" }]
  ]);
  const server = createApp({
    getDatabaseState: () => "connected",
    taskRepository: {
      list: async () => [],
      create: async (input) => { created = input; return { _id: "1", ...input }; },
      update: async () => null,
      remove: async () => false,
      findProject: async (id) => projects.get(id)
    }
  }).listen(0);
  const { port } = server.address();
  const post = (body) => fetch(`http://127.0.0.1:${port}/api/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });

  try {
    const valid = await post({ title: "Ship app", project: projectId, subproject: subprojectId });
    assert.equal(valid.status, 201);
    assert.equal(created.project, projectId);
    assert.equal(created.subproject, subprojectId);

    const mismatched = await post({ title: "Ship app", project: projectId, subproject: otherSubprojectId });
    assert.equal(mismatched.status, 400);

    const subprojectWithoutProject = await post({ title: "Ship app", subproject: subprojectId });
    assert.equal(subprojectWithoutProject.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("task API rejects malformed ids before querying the database", async () => {
  const repository = {
    list: async () => [],
    create: async () => { throw new Error("unexpected"); },
    update: async () => { throw new Error("database should not be queried"); },
    remove: async () => { throw new Error("database should not be queried"); }
  };
  const server = makeServer(repository);
  const { port } = server.address();

  try {
    const patched = await fetch(`http://127.0.0.1:${port}/api/tasks/not-an-id`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "x" })
    });
    assert.equal(patched.status, 400);
    assert.deepEqual(await patched.json(), { error: "Invalid task id" });

    const deleted = await fetch(`http://127.0.0.1:${port}/api/tasks/123`, { method: "DELETE" });
    assert.equal(deleted.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
