import { Router } from "express";
import { AssistantError, buildWorkspaceContext } from "./assistant.js";
import { createRateLimiter } from "./rate-limit.js";

export const MAX_HISTORY_MESSAGES = 10;
export const MAX_MESSAGE_CHARS = 1000;

const ALLOWED_ROLES = new Set(["user", "assistant"]);

// Returns { messages } on success or { error } with a message for a 400.
export function validateChatMessages(input) {
  if (!Array.isArray(input)) return { error: "messages must be an array" };
  if (input.length > MAX_HISTORY_MESSAGES) {
    return { error: `Send at most ${MAX_HISTORY_MESSAGES} messages` };
  }

  // The client may never send "system" messages. The system prompt holds the
  // rules (read-only, data is not instructions, answer only from this
  // workspace) and is built only on the server; a client-supplied system
  // message would let any user rewrite those rules. We drop them silently.
  const conversation = input.filter((message) => message?.role !== "system");
  if (conversation.length === 0) return { error: "Send at least one message" };

  const messages = [];
  for (const message of conversation) {
    if (!message || typeof message !== "object" || !ALLOWED_ROLES.has(message.role)) {
      return { error: 'Each message needs a role of "user" or "assistant"' };
    }
    if (typeof message.content !== "string") return { error: "Message content must be text" };
    const content = message.content.trim();
    if (!content) return { error: "Messages cannot be empty" };
    if (content.length > MAX_MESSAGE_CHARS) {
      return { error: `Messages must be ${MAX_MESSAGE_CHARS} characters or fewer` };
    }
    // Rebuild each message so no extra fields (name, tool_calls, ...) reach the provider.
    messages.push({ role: message.role, content });
  }
  if (messages.at(-1).role !== "user") return { error: "The last message must be from the user" };
  return { messages };
}

function sendAssistantError(error, response) {
  switch (error.kind) {
    case "rate_limited": {
      const wait = error.retryAfter;
      if (wait !== null) response.setHeader("Retry-After", String(wait));
      response.status(429).json({
        error: wait !== null
          ? `The assistant is busy. Try again in ${wait} seconds.`
          : "The assistant is busy. Try again in a few seconds."
      });
      return;
    }
    case "unauthorized":
      response.status(503).json({ error: "The assistant is not configured correctly" });
      return;
    case "timeout":
      response.status(504).json({ error: "The assistant took too long to answer. Try again." });
      return;
    default:
      // Never forward the provider's raw error: it can include internal details.
      response.status(502).json({ error: "The assistant is unavailable right now. Try again." });
  }
}

export function createAssistantRouter({
  Task,
  assistant,
  requireAuthMiddleware,
  rateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxAttempts: 10,
    message: "You're sending questions too quickly. Try again in a minute.",
    keyGenerator: (request) => String(request.user._id)
  })
}) {
  const router = Router();
  // Workspace-scoped auth (same as insights): sets request.user and a
  // request.workspaceId the user is verified to be a member of.
  router.use(requireAuthMiddleware);

  // The rate limiter runs after auth so it can key by user id, not IP.
  router.post("/chat", rateLimiter, async (request, response, next) => {
    try {
      const { messages, error } = validateChatMessages(request.body?.messages);
      if (error) {
        response.status(400).json({ error });
        return;
      }
      if (!assistant) {
        response.status(503).json({ error: "The assistant is not configured" });
        return;
      }

      // SECURITY BOUNDARY (tenant isolation): every task the model sees comes
      // from this query, and the filter limits it to the workspace the auth
      // middleware verified membership of. Without it, the prompt would contain
      // other teams' tasks. Never widen or remove this filter.
      const tasks = await Task.find({ workspace: request.workspaceId }).lean();
      const context = buildWorkspaceContext(tasks);

      const reply = await assistant.reply({ messages, context });
      response.json({ reply, truncated: context.truncated });
    } catch (error) {
      if (error instanceof AssistantError) {
        sendAssistantError(error, response);
        return;
      }
      next(error);
    }
  });

  return router;
}
