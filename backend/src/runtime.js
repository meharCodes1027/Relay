import { createApp } from "./app.js";
import {
  connectDatabase,
  getDatabaseState
} from "./database.js";
import { Task } from "./task-model.js";
import { Project } from "./project-model.js";
import { User, Workspace, Membership, Invitation, Activity, Note, Comment } from "./collaboration-models.js";
import { requireAuth, requireWorkspace } from "./auth.js";
import { createAccountRouter, createCollaborationRouter } from "./account-routes.js";
import { createInsightsRouter } from "./insights-routes.js";
import { createAssistantRouter } from "./assistant-routes.js";
import { createAssistant } from "./assistant.js";
import { createMailer } from "./mailer.js";
import { escapeRegex } from "./validation.js";

let appPromise;

export function getApp() {
  if (!appPromise) {
    appPromise = createRuntimeApp();
  }
  return appPromise;
}

async function createRuntimeApp() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters");
  }

  const taskRepository = {
    list: async ({ search, status, workspace }) => {
      const query = {};
      if (status) query.status = status;
      if (search) query.title = { $regex: escapeRegex(search), $options: "i" };
      if (workspace) query.workspace = workspace;
      return Task.find(query).sort({ createdAt: -1 }).lean();
    },
    create: (input) => Task.create(input).then((task) => task.toObject()),
    update: (id, input, workspace) => Task.findOneAndUpdate({ _id: id, ...(workspace ? { workspace } : {}) }, input, { new: true, runValidators: true }).lean(),
    remove: (id, workspace) => Task.findOneAndDelete({ _id: id, ...(workspace ? { workspace } : {}) }),
    findProject: (id, workspace) => Project.findOne({ _id: id, workspace }).lean()
  };
  const projectRepository = {
    list: (workspace) => Project.find({ workspace }).sort({ name: 1 }).lean(),
    find: (id, workspace) => Project.findOne({ _id: id, workspace }).lean(),
    create: (input) => Project.create(input).then((project) => project.toObject()),
    update: (id, input, workspace) => Project.findOneAndUpdate({ _id: id, workspace }, input, { new: true, runValidators: true }).lean(),
    remove: (id, workspace) => Project.findOneAndDelete({ _id: id, workspace }),
    hasChildren: (id, workspace) => Project.exists({ parent: id, workspace }),
    hasTasks: (id, workspace) => Task.exists({ workspace, $or: [{ project: id }, { subproject: id }] })
  };

  const authMiddleware = requireAuth({ User, Membership });
  const mailer = createMailer();
  // null when LLM_API_KEY is empty: the route then answers 503 "not configured".
  const assistant = createAssistant();
  const scopedAuth = (request, response, next) => authMiddleware(request, response, (error) => {
    if (error) return next(error);
    return requireWorkspace(request, response, next);
  });
  const app = createApp({ getDatabaseState, taskRepository, projectRepository, authMiddleware: scopedAuth });
  app.use("/api/account", createAccountRouter({ User, Workspace, Membership, requireAuthMiddleware: authMiddleware }));
  app.use("/api/collaboration", createCollaborationRouter({
    Workspace, Membership, Invitation, Activity, Note, Comment, User, requireAuthMiddleware: scopedAuth, authOnlyMiddleware: authMiddleware, mailer
  }));
  app.use("/api/insights", createInsightsRouter({ Task, Activity, requireAuthMiddleware: scopedAuth }));
  app.use("/api/assistant", createAssistantRouter({ Task, assistant, requireAuthMiddleware: scopedAuth }));
  await connectDatabase(process.env.MONGODB_URI);
  return app;
}
