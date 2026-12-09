import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createCollaborationRouter } from "../src/account-routes.js";

const WORKSPACE_ID = "64b7f0c2a1b2c3d4e5f60719";
const USER_ID = "64b7f0c2a1b2c3d4e5f60720";

function signedInAs(user) {
  return (request, _response, next) => {
    request.user = user;
    request.workspaceId = WORKSPACE_ID;
    request.membership = { role: "owner" };
    next();
  };
}

async function withCollaborationServer(models, callback) {
  const app = express();
  app.use(express.json());
  const auth = signedInAs({ _id: USER_ID, email: "owner@example.com", name: "Ana Owner" });
  app.use("/api/collaboration", createCollaborationRouter({ ...models, requireAuthMiddleware: auth, authOnlyMiddleware: auth }));
  const server = app.listen(0);
  try {
    const { port } = server.address();
    await callback(`http://127.0.0.1:${port}/api/collaboration`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("accepting an invitation never overwrites an existing member's role", async () => {
  let membershipUpdate;
  const models = {
    Invitation: {
      findOne: async () => ({ workspace: WORKSPACE_ID, email: "owner@example.com", role: "member", deleteOne: async () => {} })
    },
    Membership: {
      findOneAndUpdate: async (_filter, update) => { membershipUpdate = update; return {}; }
    },
    Activity: { create: async () => ({}) },
    Workspace: { findById: () => ({ select: () => ({ lean: async () => ({ name: "Team" }) }) }) }
  };

  await withCollaborationServer(models, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/invitations/some-token/accept`, { method: "POST" });
    assert.equal(response.status, 200);
    assert.deepEqual(membershipUpdate, { $setOnInsert: { role: "member" } });
  });
});

test("comments keep only mentions of workspace members and reject oversized bodies", async () => {
  const MEMBER_ID = "64b7f0c2a1b2c3d4e5f60721";
  const OUTSIDER_ID = "64b7f0c2a1b2c3d4e5f60722";
  let createdComment;
  let membershipQuery;
  const models = {
    Membership: {
      find: (query) => {
        membershipQuery = query;
        const members = query.user.$in.filter((id) => id === MEMBER_ID).map((user) => ({ user }));
        return { select: () => ({ lean: async () => members }) };
      }
    },
    Comment: { create: async (input) => { createdComment = input; return { _id: "comment-1", ...input }; } },
    Activity: { create: async () => ({}) }
  };

  await withCollaborationServer(models, async (baseUrl) => {
    const post = (body) => fetch(`${baseUrl}/tasks/64b7f0c2a1b2c3d4e5f60718/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    });

    const created = await post({ body: "Looks good", mentions: [MEMBER_ID, MEMBER_ID, OUTSIDER_ID, "junk", 42] });
    assert.equal(created.status, 201);
    assert.deepEqual(membershipQuery.user.$in, [MEMBER_ID, OUTSIDER_ID]);
    assert.deepEqual(createdComment.mentions, [MEMBER_ID]);

    const oversized = await post({ body: "x".repeat(2001) });
    assert.equal(oversized.status, 400);
  });
});

test("notes longer than the schema limit are rejected with 400", async () => {
  const models = { Note: { create: async () => { throw new Error("should not be called"); } }, Activity: { create: async () => ({}) } };
  await withCollaborationServer(models, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "x".repeat(5001) })
    });
    assert.equal(response.status, 400);
  });
});

// Fakes for everything POST /invitations touches, recording what it saved and sent.
function invitationModels() {
  const calls = { created: [], sent: [], activity: [] };
  const models = {
    User: { findOne: () => ({ select: () => ({ lean: async () => null }) }) },
    Membership: { exists: async () => false },
    Invitation: {
      exists: async () => false,
      create: async (input) => { calls.created.push(input); return { _id: "64b7f0c2a1b2c3d4e5f60730", ...input }; },
      deleteOne: async () => ({})
    },
    Workspace: { findById: () => ({ select: () => ({ lean: async () => ({ name: "Team" }) }) }) },
    Activity: { create: async (input) => { calls.activity.push(input); return {}; } },
    mailer: { sendInvitation: async (input) => { calls.sent.push(input); } }
  };
  return { models, calls };
}

function postInvitation(baseUrl, body) {
  return fetch(`${baseUrl}/invitations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

test("invitation notes over 500 characters or not text are rejected before anything is sent", async () => {
  const { models, calls } = invitationModels();
  await withCollaborationServer(models, async (baseUrl) => {
    const tooLong = await postInvitation(baseUrl, { email: "new@example.com", note: "x".repeat(501) });
    assert.equal(tooLong.status, 400);
    assert.deepEqual(await tooLong.json(), { error: "A note must be at most 500 characters" });

    const notText = await postInvitation(baseUrl, { email: "new@example.com", note: { html: "<b>hi</b>" } });
    assert.equal(notText.status, 400);

    assert.equal(calls.sent.length, 0);
    assert.equal(calls.created.length, 0);
  });
});

test("a valid invitation note is trimmed, saved, and mailed with the inviter's name", async () => {
  const { models, calls } = invitationModels();
  await withCollaborationServer(models, async (baseUrl) => {
    const response = await postInvitation(baseUrl, { email: "new@example.com", role: "member", note: "  Welcome to the team!\nSee you Monday  " });
    assert.equal(response.status, 201);

    assert.equal(calls.created[0].note, "Welcome to the team!\nSee you Monday");
    assert.equal(calls.created[0].invitedBy, USER_ID);
    assert.equal(calls.sent[0].note, "Welcome to the team!\nSee you Monday");
    assert.equal(calls.sent[0].inviterName, "Ana Owner");
    // The activity feed only records that a note existed, never its text.
    assert.deepEqual(calls.activity[0].metadata, { hasNote: true });
    assert.ok(!JSON.stringify(calls.activity[0]).includes("Welcome"));
  });
});

test("an invitation without a note is still accepted", async () => {
  const { models, calls } = invitationModels();
  await withCollaborationServer(models, async (baseUrl) => {
    const response = await postInvitation(baseUrl, { email: "new@example.com" });
    assert.equal(response.status, 201);
    assert.equal(calls.created[0].note, "");
    assert.deepEqual(calls.activity[0].metadata, { hasNote: false });
  });
});

test("GET /invitations/:token returns the note and only the inviter's name", async () => {
  let populated = [];
  const invitation = {
    email: "new@example.com",
    role: "member",
    workspace: { _id: WORKSPACE_ID, name: "Team" },
    note: "Welcome aboard",
    invitedBy: { _id: USER_ID, name: "Ana Owner" }
  };
  const query = {
    populate: (path, fields) => { populated.push([path, fields]); return query; },
    lean: async () => invitation
  };
  const models = { Invitation: { findOne: () => query } };
  await withCollaborationServer(models, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/invitations/some-token`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.invitation.note, "Welcome aboard");
    assert.equal(body.invitation.inviterName, "Ana Owner");
    assert.equal(body.invitation.invitedBy, undefined);
    assert.deepEqual(populated, [["workspace", "name"], ["invitedBy", "name"]]);
  });
});
