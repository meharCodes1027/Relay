import { FormEvent, KeyboardEvent as ReactKeyboardEvent, StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type View = "Focus" | "Projects" | "Inbox" | "Insights";
type Status = "todo" | "in_progress" | "blocked" | "done";
type Task = {
  _id: string;
  title: string;
  project?: string | null;
  subproject?: string | null;
  description: string;
  status: Status;
  priority: "low" | "medium" | "high";
  dueDate?: string | null;
  blockedReason?: string;
  nextAction?: string;
};
type Project = { _id: string; name: string; parent?: string | null };
type FocusItem = { task: Task; signals: { type: string; label: string; reason: string }[] };
type AuthResponse = {
  token: string;
  user: { id: string; email: string; name: string };
  workspace?: { id: string; name: string };
};
type Workspace = { _id?: string; id?: string; name: string; role?: string };
type InsightReport = {
  totalTasks: number;
  completedTasks: number;
  activeTasks: number;
  completionRate: number;
  activityLast30Days: number;
};
type Activity = { _id: string; action: string; createdAt: string; user?: { name: string } };

const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

function apiFetch(path: string, init?: RequestInit) {
  return fetch(`${API_URL}${path}`, init);
}

async function readJsonResponse<T>(response: Response): Promise<T> {
  const body = await response.text();
  if (!body) {
    throw new Error(
      response.status >= 500
        ? "The API is unavailable. Make sure the backend and MongoDB are running."
        : `The API returned an empty response (${response.status}).`
    );
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(`The API returned an unexpected response (${response.status}).`);
  }
}

const navigation: { label: View; icon: string }[] = [
  { label: "Projects", icon: "▣" },
  { label: "Focus", icon: "◎" },
  { label: "Inbox", icon: "⌁" },
  { label: "Insights", icon: "◒" }
];

function LandingPage() {
  return (
    <div className="landing-page">
      <header className="landing-nav">
        <a className="landing-brand" href="/">
          <span className="brand-mark brand-mark--light" aria-hidden="true">R</span>
          <span>relay</span>
        </a>
        <nav className="landing-links" aria-label="Landing page navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#principles">Principles</a>
          <a href="/app">Sign in</a>
        </nav>
        <a className="landing-nav-cta" href="/app?mode=register">Get started <span aria-hidden="true">↗</span></a>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-kicker"><span className="kicker-line" /> Momentum for the work that matters</p>
            <h1>Know what is stuck.<br /><em>Move what matters.</em></h1>
            <p className="landing-lede">
              Relay gives small teams a clear view of work that needs attention, why it is slowing down, and what to do next.
            </p>
            <div className="landing-actions">
              <a className="landing-primary-button" href="/app?mode=register">Start with your workspace <span aria-hidden="true">→</span></a>
              <a className="landing-text-link" href="#how-it-works">See how it works <span aria-hidden="true">↓</span></a>
            </div>
            <p className="landing-note"><span aria-hidden="true">✦</span> Calm project clarity, without the noise.</p>
          </div>
          <div className="landing-demo" aria-label="Illustration of the Relay focus queue">
            <div className="demo-window">
              <div className="demo-window-top"><span className="demo-dots">● ● ●</span><span>Northstar / Focus</span><span>···</span></div>
              <div className="demo-window-body">
                <div className="demo-sidebar"><strong>relay</strong><span className="demo-sidebar-active">◎ Focus <b>4</b></span><span>▣ Projects</span><span>⌁ Inbox</span><span>◒ Insights</span></div>
                <div className="demo-content"><small>WEDNESDAY, OCTOBER 29</small><h2>Good morning, Maya.</h2><p>Here’s what deserves your attention today.</p><div className="demo-card"><div className="demo-card-top"><span>FOCUS QUEUE</span><span className="demo-badge">NEEDS ATTENTION</span></div><h3>Finalize onboarding flow</h3><div className="demo-signal"><b>Next action missing</b><span>There is no recorded next action for this task.</span></div><div className="demo-card-footer"><span>Northstar / Product</span><span className="demo-action">Open task&nbsp; →</span></div></div></div>
              </div>
            </div>
            <div className="demo-caption"><span className="caption-dot" /> A quieter way to keep momentum visible.</div>
          </div>
        </section>

        <section className="landing-principles" id="principles">
          <p className="landing-kicker"><span className="kicker-line" /> Built for the in-between</p>
          <div className="principle-grid">
            <article><span className="principle-number">01</span><h2>See the signal.</h2><p>Relay surfaces blocked, overdue, stale, and directionless work before it disappears into a status column.</p></article>
            <article><span className="principle-number">02</span><h2>Understand the why.</h2><p>Every item comes with a plain-language reason, so attention starts with context instead of guesswork.</p></article>
            <article><span className="principle-number">03</span><h2>Choose what moves next.</h2><p>Turn a moment of friction into a clear next action and keep the team moving together.</p></article>
          </div>
        </section>

        <section className="landing-how" id="how-it-works">
          <div><p className="landing-kicker"><span className="kicker-line" /> The Relay perspective</p><h2>Less reporting.<br /><em>More forward motion.</em></h2></div>
          <p>Project management should not ask your team to become full-time project managers. Relay keeps the structure light and the important work close.</p>
        </section>

        <section className="landing-process">
          <div className="process-intro">
            <p className="landing-kicker"><span className="kicker-line" /> A useful loop</p>
            <h2>From friction<br /><em>to forward.</em></h2>
          </div>
          <div className="process-steps">
            <article className="process-step">
              <span className="process-icon">01</span>
              <div><h3>Notice</h3><p>Relay checks the work already in your workspace for clear momentum signals.</p></div>
            </article>
            <article className="process-step">
              <span className="process-icon">02</span>
              <div><h3>Understand</h3><p>Each item explains why it needs attention, without hiding the rule behind a vague score.</p></div>
            </article>
            <article className="process-step">
              <span className="process-icon">03</span>
              <div><h3>Move</h3><p>Choose the next action, update the task, and make progress visible to the team.</p></div>
            </article>
          </div>
        </section>

        <section className="landing-final-cta">
          <p className="landing-kicker"><span className="kicker-line" /> Start with the work in front of you</p>
          <h2>A clearer next step<br /><em>is closer than it looks.</em></h2>
          <a className="landing-primary-button" href="/app?mode=register">Open your workspace <span aria-hidden="true">→</span></a>
        </section>
      </main>
      <footer className="landing-footer"><a className="landing-brand" href="/"><span className="brand-mark brand-mark--dark" aria-hidden="true">R</span><span>relay</span></a><span>Make progress visible.</span><span>© 2026 Relay</span></footer>
    </div>
  );
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("relay_token") ?? "");
  const [userName, setUserName] = useState(() => localStorage.getItem("relay_user_name") ?? "");
  const [workspaceId, setWorkspaceId] = useState(() => localStorage.getItem("relay_workspace") ?? "");
  const [workspaceName, setWorkspaceName] = useState(() => localStorage.getItem("relay_workspace_name") ?? "Workspace");
  const [authMode, setAuthMode] = useState<"signin" | "register">(
    () => new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "signin"
  );
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activeView, setActiveView] = useState<View>("Focus");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [taskError, setTaskError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedSubprojectId, setSelectedSubprojectId] = useState("");
  const [showNewTask, setShowNewTask] = useState(false);
  const [newTaskProjectId, setNewTaskProjectId] = useState("");
  const [newTaskSubprojectId, setNewTaskSubprojectId] = useState("");
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editProjectId, setEditProjectId] = useState("");
  const [editSubprojectId, setEditSubprojectId] = useState("");
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskDeleting, setTaskDeleting] = useState(false);
  const [showManageProjects, setShowManageProjects] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [focusItems, setFocusItems] = useState<FocusItem[]>([]);
  const [insights, setInsights] = useState<InsightReport | null>(null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [inviteNote, setInviteNote] = useState("");
  const [inviteStatus, setInviteStatus] = useState("");
  const [teamNote, setTeamNote] = useState("");
  const [teamNoteStatus, setTeamNoteStatus] = useState("");

  const apiHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}`, "x-workspace-id": workspaceId }),
    [token, workspaceId]
  );
  const rootProjects = projects.filter((project) => !project.parent);
  const selectedProjectSubprojects = projects.filter((project) => project.parent === selectedProjectId);
  const newTaskSubprojects = projects.filter((project) => project.parent === newTaskProjectId);
  const editSubprojects = projects.filter((project) => project.parent === editProjectId);

  useEffect(() => {
    if (!token) return;
    const headers = apiHeaders;
    apiFetch("/api/account/me", { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load account");
        return response.json();
      })
      .then((data: { user: { name: string } }) => {
        setUserName(data.user.name);
        localStorage.setItem("relay_user_name", data.user.name);
      })
      .catch(() => undefined);
    apiFetch("/api/tasks", { headers })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401) throw new Error("Authentication required");
          throw new Error("Unable to load tasks");
        }
        return response.json();
      })
      .then((data: { tasks: Task[] }) => setTasks(data.tasks))
      .catch((error: unknown) => {
        if (error instanceof Error && error.message === "Authentication required") {
          localStorage.removeItem("relay_token");
          setToken("");
        } else {
          setTaskError("Connect the API to load project tasks.");
        }
      });
    apiFetch("/api/projects", { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load projects");
        return response.json();
      })
      .then((data: { projects: Project[] }) => {
        setProjects(data.projects);
        setSelectedProjectId((current) =>
          current && current !== "__unassigned__" &&
          !data.projects.some((project) => project._id === current && !project.parent)
            ? ""
            : current
        );
        setSelectedSubprojectId("");
      })
      .catch(() => setProjectError("Connect the API to load workspace projects."));
    apiFetch("/api/focus", { headers })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401) throw new Error("Authentication required");
          throw new Error("Unable to load focus queue");
        }
        return response.json();
      })
      .then((data: { items: FocusItem[] }) => setFocusItems(data.items))
      .catch((error: unknown) => {
        if (error instanceof Error && error.message === "Authentication required") {
          localStorage.removeItem("relay_token");
          setToken("");
        } else {
          setTaskError("Connect the API to load the focus queue.");
        }
      });
    apiFetch("/api/insights", { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load insights");
        return response.json();
      })
      .then((data: { report: InsightReport }) => setInsights(data.report))
      .catch(() => setTaskError("Connect the API to load workspace insights."));
    apiFetch("/api/collaboration/activity", { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load activity");
        return response.json();
      })
      .then((data: { activity: Activity[] }) => setActivity(data.activity))
      .catch(() => setTaskError("Connect the API to load workspace activity."));
  }, [token, workspaceId]);

  useEffect(() => {
    if (!token) return;
    const inviteToken = new URLSearchParams(window.location.search).get("invite");
    if (!inviteToken) return;
    apiFetch(`/api/collaboration/invitations/${inviteToken}/accept`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }
    })
      .then(async (response) => {
        const data = await response.json() as { workspace?: { _id?: string; id?: string; name: string }; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Unable to accept invitation");
        if (data.workspace) {
          const id = data.workspace.id ?? data.workspace._id ?? "";
          localStorage.setItem("relay_workspace", id);
          localStorage.setItem("relay_workspace_name", data.workspace.name);
          setWorkspaceId(id);
          setWorkspaceName(data.workspace.name);
        }
        window.history.replaceState({}, "", "/app");
      })
      .catch((error: unknown) => setAuthError(error instanceof Error ? error.message : "Unable to accept invitation"));
  }, [token]);

  useEffect(() => {
    if (!showNewTask && !selectedTask && !showManageProjects) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowNewTask(false);
        setSelectedTask(null);
        setShowManageProjects(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedTask, showManageProjects, showNewTask]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      ...(authMode === "register"
        ? { name: String(form.get("name") ?? ""), workspaceName: String(form.get("workspaceName") ?? "") }
        : {})
    };
    try {
      const response = await apiFetch(`/api/account/${authMode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      let data: Partial<AuthResponse> & { error?: string };
      try {
        data = await readJsonResponse<Partial<AuthResponse> & { error?: string }>(response);
      } catch (error) {
        throw error;
      }
      if (!response.ok || !data.token) throw new Error(data.error ?? "Authentication failed");
      localStorage.setItem("relay_token", data.token);
      if (data.user?.name) {
        localStorage.setItem("relay_user_name", data.user.name);
        setUserName(data.user.name);
      }
      if (data.workspace) {
        localStorage.setItem("relay_workspace", data.workspace.id);
        localStorage.setItem("relay_workspace_name", data.workspace.name);
        setWorkspaceId(data.workspace.id);
        setWorkspaceName(data.workspace.name);
      }
      setToken(data.token);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  }

  if (!token) {
    return (
      <main className="auth-page">
        <form className="auth-card" onSubmit={authenticate}>
          <div className="brand"><span className="brand-mark" aria-hidden="true">R</span><span>relay</span></div>
          <h1>{authMode === "signin" ? "Welcome back." : "Create your workspace."}</h1>
          <p>{authMode === "signin" ? "Sign in to keep your team moving." : "Start making progress visible."}</p>
          {authMode === "register" && <><label>Your name<input name="name" required autoComplete="name" /></label><label>Workspace name<input name="workspaceName" placeholder="Northstar" autoComplete="organization" /></label></>}
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password<input name="password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"} /></label>
          <label>Password<input name="password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={authMode === "signin" ? "current-password" : "new-password"} /></label>
          {authError && <p className="error-message" role="alert">{authError}</p>}
          <button className="primary-button" type="submit" disabled={authLoading}>{authLoading ? "Working..." : authMode === "signin" ? "Sign in" : "Create account"}</button>
          <button className="auth-switch" type="button" onClick={() => { setAuthMode(authMode === "signin" ? "register" : "signin"); setAuthError(""); }}>
            {authMode === "signin" ? "Need an account? Register" : "Already have an account? Sign in"}
          </button>
        </form>
      </main>
    );
  }

  const filteredTasks = useMemo(
    () => tasks.filter((task) => {
      if (!task.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (selectedProjectId === "__unassigned__") return !task.project;
      if (selectedProjectId && task.project !== selectedProjectId) return false;
      if (selectedSubprojectId && task.subproject !== selectedSubprojectId) return false;
      return true;
    }),
    [search, selectedProjectId, selectedSubprojectId, tasks]
  );

  function getTaskProjectLabel(task: Task) {
    const project = projects.find((item) => item._id === task.project);
    if (!project) return "";
    const subproject = projects.find((item) => item._id === task.subproject);
    return subproject ? `${project.name} / ${subproject.name}` : project.name;
  }

  function openNewTask() {
    const selectedRoot = rootProjects.find((project) => project._id === selectedProjectId);
    const projectId = selectedRoot?._id ?? rootProjects[0]?._id ?? "";
    setNewTaskProjectId(projectId);
    setNewTaskSubprojectId(selectedRoot ? selectedSubprojectId : "");
    setShowNewTask(true);
  }

  function openTaskDetails(task: Task) {
    setSelectedTask(task);
    setEditProjectId(task.project ?? "");
    setEditSubprojectId(task.subproject ?? "");
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    if (!title || !newTaskProjectId) return;
    const response = await apiFetch("/api/tasks", {
      method: "POST",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        title,
        priority: form.get("priority"),
        project: newTaskProjectId,
        subproject: newTaskSubprojectId || null
      })
    });
    if (!response.ok) {
      setTaskError("The task could not be created.");
      return;
    }
    const data = (await response.json()) as { task: Task };
    setTasks((current) => [data.task, ...current]);
    setFocusItems((current) => [...current, { task: data.task, signals: [{ type: "next_action_missing", label: "Next action missing", reason: "There is no recorded next action for this task." }] }]);
    setShowNewTask(false);
  }

  async function updateTaskStatus(task: Task, status: Status) {
    const response = await apiFetch(`/api/tasks/${task._id}`, {
      method: "PATCH",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({ status })
    });
    if (!response.ok) {
      setTaskError("The task could not be updated.");
      return;
    }
    const data = (await response.json()) as { task: Task };
    setTasks((current) => current.map((item) => (item._id === task._id ? data.task : item)));
    setFocusItems((current) => current.filter((item) => item.task._id !== task._id || status !== "done"));
  }

  async function updateTaskDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTask) return;
    setTaskSaving(true);
    setTaskError("");
    const form = new FormData(event.currentTarget);
    const response = await apiFetch(`/api/tasks/${selectedTask._id}`, {
      method: "PATCH",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        title: String(form.get("title") ?? "").trim(),
        project: editProjectId || null,
        subproject: editSubprojectId || null,
        description: String(form.get("description") ?? ""),
        status: form.get("status"),
        priority: form.get("priority"),
        dueDate: form.get("dueDate") ? String(form.get("dueDate")) : null,
        nextAction: String(form.get("nextAction") ?? ""),
        blockedReason: String(form.get("blockedReason") ?? "")
      })
    });
    if (!response.ok) {
      setTaskError("The task details could not be saved.");
      setTaskSaving(false);
      return;
    }
    const data = (await response.json()) as { task: Task };
    setTasks((current) => current.map((item) => item._id === data.task._id ? data.task : item));
    setSelectedTask(null);
    setTaskSaving(false);
  }

  async function deleteTask() {
    if (!selectedTask || !window.confirm(`Delete "${selectedTask.title}"? This cannot be undone.`)) return;
    setTaskDeleting(true);
    setTaskError("");
    const response = await apiFetch(`/api/tasks/${selectedTask._id}`, {
      method: "DELETE",
      headers: apiHeaders
    });
    if (!response.ok) {
      setTaskError("The task could not be deleted.");
      setTaskDeleting(false);
      return;
    }
    setTasks((current) => current.filter((task) => task._id !== selectedTask._id));
    setFocusItems((current) => current.filter((item) => item.task._id !== selectedTask._id));
    setSelectedTask(null);
    setTaskDeleting(false);
  }

  async function createProject(event: FormEvent<HTMLFormElement>, parent: string | null = null) {
    event.preventDefault();
    setProjectError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const response = await apiFetch("/api/projects", {
      method: "POST",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({ name: String(form.get("name") ?? "").trim(), parent })
    });
    const data = await response.json() as { project?: Project; error?: string };
    if (!response.ok || !data.project) {
      setProjectError(data.error ?? "The project could not be created.");
      return;
    }
    setProjects((current) => [...current, data.project!].sort((a, b) => a.name.localeCompare(b.name)));
    if (!parent) {
      setSelectedProjectId(data.project._id);
      setSelectedSubprojectId("");
    }
    formElement.reset();
  }

  async function renameProject(event: FormEvent<HTMLFormElement>, projectId: string) {
    event.preventDefault();
    setProjectError("");
    const form = new FormData(event.currentTarget);
    const response = await apiFetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({ name: String(form.get("name") ?? "").trim() })
    });
    const data = await response.json() as { project?: Project; error?: string };
    if (!response.ok || !data.project) {
      setProjectError(data.error ?? "The project could not be renamed.");
      return;
    }
    setProjects((current) => current.map((project) => project._id === projectId ? data.project! : project));
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete "${project.name}"?`)) return;
    setProjectError("");
    const response = await apiFetch(`/api/projects/${project._id}`, {
      method: "DELETE",
      headers: apiHeaders
    });
    if (!response.ok) {
      const data = await response.json() as { error?: string };
      setProjectError(data.error ?? "The project could not be deleted.");
      return;
    }
    setProjects((current) => current.filter((item) => item._id !== project._id));
    if (selectedSubprojectId === project._id) setSelectedSubprojectId("");
    if (selectedProjectId === project._id) {
      setSelectedProjectId("");
      setSelectedSubprojectId("");
    }
  }

  function navigate(view: View) {
    setActiveView(view);
    setSidebarOpen(false);
  }

  function logout() {
    localStorage.removeItem("relay_token");
    localStorage.removeItem("relay_workspace");
    localStorage.removeItem("relay_workspace_name");
    setToken("");
    setWorkspaceId("");
    setWorkspaceName("Workspace");
  }

  async function sendInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteStatus("");
    const response = await apiFetch("/api/collaboration/invitations", {
      method: "POST",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole, note: inviteNote })
    });
    const data = await response.json() as { error?: string; email?: string };
    if (!response.ok) {
      setInviteStatus(data.error ?? "The invitation could not be sent.");
      return;
    }
    setInviteStatus(`Invite sent to ${data.email ?? inviteEmail}.`);
    setInviteEmail("");
    setInviteNote("");
  }

  async function addTeamNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTeamNoteStatus("");
    const response = await apiFetch("/api/collaboration/notes", {
      method: "POST",
      headers: { ...apiHeaders, "content-type": "application/json" },
      body: JSON.stringify({ body: teamNote })
    });
    const data = await response.json() as { error?: string; note?: { _id: string; body: string; createdAt: string } };
    if (!response.ok) {
      setTeamNoteStatus(data.error ?? "The note could not be shared.");
      return;
    }
    setTeamNote("");
    setTeamNoteStatus("Shared with the team.");
    setActivity((current) => [{
      _id: `note-${data.note?._id ?? Date.now()}`,
      action: "shared a team note",
      createdAt: new Date().toISOString(),
      user: { name: userName }
    }, ...current]);
  }

  return (
    <div className={`app-shell app-shell--${activeView.toLowerCase()}`}>
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? "sidebar--open" : ""}`}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            R
          </span>
          <span>relay</span>
        </div>

        <div className="workspace-switcher">
          <span className="workspace-avatar">N</span>
          <span className="workspace-name">{workspaceName}</span>
          <span className="workspace-chevron" aria-hidden="true">
            ⌄
          </span>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <p className="nav-label">Workspace</p>
          {navigation.map((item) => (
            <button
              className={`nav-item ${activeView === item.label ? "nav-item--active" : ""}`}
              key={item.label}
              onClick={() => navigate(item.label)}
              aria-current={activeView === item.label ? "page" : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
              {item.label === "Focus" && <span className="nav-count">{focusItems.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-profile">
            <span className="user-avatar">{(userName || "Relay").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span>
            <span className="user-details">
              <strong>{userName || "Relay member"}</strong>
              <small>{workspaceName}</small>
            </span>
            <button className="user-more" type="button" onClick={logout}>Sign out</button>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button
            className="menu-button"
            aria-label="Open navigation"
            onClick={() => setSidebarOpen(true)}
          >
            ☰
          </button>
          <div className="breadcrumbs">
            <span>{workspaceName}</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{activeView}</strong>
          </div>
          <div className="topbar-actions">
            <button className="avatar-button" aria-label="Open profile">MC</button>
          </div>
        </header>

        <main className={`content ${activeView === "Projects" ? "content--board" : ""}`}>
          <div className="content-heading">
            <div>
              <p className="eyebrow">Wednesday, October 29</p>
              <h1>{activeView === "Focus" ? `Good morning, ${userName || "there"}.` : activeView}</h1>
              <p className="heading-description">
                {activeView === "Focus"
                  ? "Here’s what deserves your attention today."
                  : `${activeView} is ready for your team’s work.`}
              </p>
            </div>
            <button className="primary-button" onClick={openNewTask} disabled={!rootProjects.length}>
              <span aria-hidden="true">+</span> New task
            </button>
          </div>

          {activeView === "Projects" ? (
            <section className="board-section" aria-label="Project board">
              <div className="board-cover" aria-hidden="true" />
              <div className="board-intro">
                <div className="board-title-row">
                  <span className="board-title-icon" aria-hidden="true">▰</span>
                  <h2>Kanban board</h2>
                </div>
                <p>Keep every project moving with a clear view of what is next, active, and ready to ship.</p>
                <ol>
                  <li>See the full shape of your work without losing the details behind each task.</li>
                  <li>Move priorities forward as work changes and keep progress visible to everyone.</li>
                  <li>Use priority, due dates, and blockers to decide what deserves attention next.</li>
                </ol>
              </div>
              <div className="board-toolbar">
                <input
                  className="search-input"
                  placeholder="Search tasks"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search tasks"
                />
                <div className="board-project-filters">
                  <label className="sr-only" htmlFor="board-project">Project</label>
                  <select
                    id="board-project"
                    value={selectedProjectId}
                    onChange={(event) => {
                      setSelectedProjectId(event.target.value);
                      setSelectedSubprojectId("");
                    }}
                    aria-label="Filter by project"
                  >
                    <option value="">All projects</option>
                    <option value="__unassigned__">Unassigned tasks</option>
                    {rootProjects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
                  </select>
                  {selectedProjectId && selectedProjectId !== "__unassigned__" && selectedProjectSubprojects.length > 0 && (
                    <>
                      <label className="sr-only" htmlFor="board-subproject">Subproject</label>
                      <select
                        id="board-subproject"
                        value={selectedSubprojectId}
                        onChange={(event) => setSelectedSubprojectId(event.target.value)}
                        aria-label="Filter by subproject"
                      >
                        <option value="">All subprojects</option>
                        {selectedProjectSubprojects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
                      </select>
                    </>
                  )}
                  <button className="secondary-button" type="button" onClick={() => { setProjectError(""); setShowManageProjects(true); }}>
                    Manage projects
                  </button>
                </div>
                <span className="task-count">{filteredTasks.length} tasks</span>
              </div>
              {taskError && <p className="error-message">{taskError}</p>}
              {projectError && <p className="error-message" role="alert">{projectError}</p>}
              {rootProjects.length === 0 && (
                <div className="empty-projects">
                  <p>Create a project to start organizing your tasks.</p>
                  <button className="primary-button" type="button" onClick={() => { setProjectError(""); setShowManageProjects(true); }}>Create project</button>
                </div>
              )}
              <div className="board">
                {([
                  ["todo", "Not started"],
                  ["in_progress", "In development"],
                  ["blocked", "Testing"],
                  ["done", "Done"]
                ] as [Status, string][]).map(([status, label]) => (
                  <div className={`board-column board-column--${status}`} key={status}>
                    <div className="column-heading"><span>{label}</span><span>{filteredTasks.filter((task) => task.status === status).length}</span></div>
                    <div className="task-list">
                      {filteredTasks.filter((task) => task.status === status).map((task) => (
                        <article
                          className="task-card"
                          key={task._id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openTaskDetails(task)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              openTaskDetails(task);
                            }
                          }}
                          aria-label={`Edit ${task.title}`}
                        >
                          {getTaskProjectLabel(task) && <span className="task-project-label">{getTaskProjectLabel(task)}</span>}
                          <h3>{task.title}</h3>
                          <span className={`priority priority--${task.priority}`}>{task.priority}</span>
                          <select value={task.status} onClick={(event) => event.stopPropagation()} onChange={(event) => updateTaskStatus(task, event.target.value as Status)} aria-label={`Update ${task.title} status`}>
                            <option value="todo">To do</option>
                            <option value="in_progress">In progress</option>
                            <option value="blocked">Blocked</option>
                            <option value="done">Done</option>
                          </select>
                        </article>
                      ))}
                    </div>
                    <button className="board-add-button" type="button" onClick={openNewTask} disabled={!rootProjects.length}>
                      <span aria-hidden="true">+</span> Add task
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : activeView === "Focus" ? (
            <section className="focus-queue" aria-label="Focus queue">
              {taskError && <p className="error-message">{taskError}</p>}
              {focusItems.length === 0 ? (
                <div className="empty-state"><div className="empty-state-icon" aria-hidden="true">✓</div><h2>Your focus queue is clear.</h2><p>Tasks that are blocked, overdue, stale, or missing a next action will appear here.</p></div>
              ) : (
                <div className="focus-list">
                  {focusItems.map(({ task, signals }) => (
                    <article className="focus-card" key={task._id}>
                      <div className="focus-card-heading"><div><span className="focus-project">{getTaskProjectLabel(task) || workspaceName}</span><h2>{task.title}</h2></div><span className={`priority priority--${task.priority}`}>{task.priority}</span></div>
                      <div className="signal-list">
                        {signals.map((signal) => <div className="signal" key={signal.type}><span className="signal-label">{signal.label}</span><span>{signal.reason}</span></div>)}
                      </div>
                      <div className="focus-card-actions"><button className="secondary-button" onClick={() => openTaskDetails(task)}>Open task</button><button className="primary-button" onClick={() => updateTaskStatus(task, "done")}>Mark done</button></div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : activeView === "Insights" ? (
            <section className="insights-grid" aria-label="Workspace insights">
              <div className="insight-card insight-card--wide"><span className="insight-label">Completion rate</span><strong>{insights?.completionRate ?? 0}%</strong><p>Completed tasks across this workspace.</p></div>
              <div className="insight-card"><span className="insight-label">Active tasks</span><strong>{insights?.activeTasks ?? 0}</strong><p>Work still in motion.</p></div>
              <div className="insight-card"><span className="insight-label">Activity</span><strong>{insights?.activityLast30Days ?? 0}</strong><p>Updates in the last 30 days.</p></div>
              <div className="activity-panel"><div className="panel-heading"><h2>Recent activity</h2><span>{activity.length} events</span></div>{activity.length === 0 ? <p className="muted-copy">Activity will appear here as your team works.</p> : activity.map((event) => <div className="activity-row" key={event._id}><span className="activity-dot" /><span>{event.user?.name ?? "A teammate"} {event.action}</span><time>{new Date(event.createdAt).toLocaleDateString()}</time></div>)}</div>
            </section>
          ) : activeView === "Inbox" ? (
            <section className="inbox-panel" aria-label="Workspace inbox">
              <div className="panel-heading">
                <div><p className="modal-kicker">Team</p><h2>Team activity</h2></div>
                <button className="secondary-button" type="button" onClick={() => setShowInvite(true)}>Invite teammate</button>
              </div>
              <form className="team-note-form" onSubmit={addTeamNote}>
                <label htmlFor="team-note">Share a quick team note</label>
                <textarea id="team-note" value={teamNote} onChange={(event) => setTeamNote(event.target.value)} maxLength={5000} rows={3} placeholder="What should the team know?" />
                <div className="team-note-actions">
                  {teamNoteStatus && <span className="form-status">{teamNoteStatus}</span>}
                  <button className="primary-button" type="submit" disabled={!teamNote.trim()}>Share note</button>
                </div>
              </form>
              {activity.length === 0 ? (
                <p className="muted-copy">Comments, notes, and invitations will appear here as your team collaborates.</p>
              ) : activity.slice(0, 10).map((event) => (
                <div className="activity-row" key={event._id}>
                  <span className="activity-dot" />
                  <span>{event.user?.name ? `${event.user.name} ${event.action}` : event.action}</span>
                  <time>{new Date(event.createdAt).toLocaleDateString()}</time>
                </div>
              ))}
            </section>
          ) : (
            <section className="empty-state" aria-label={`${activeView} preview`}>
              <div className="empty-state-icon" aria-hidden="true">✦</div>
              <h2>{`${activeView} starts here.`}</h2>
              <p>{`${activeView} will be connected in a later milestone.`}</p>
            </section>
          )}
        </main>
      </div>
      {showInvite && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="invite-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowInvite(false); }}>
          <form className="task-modal" onSubmit={sendInvitation}>
            <div className="modal-heading"><h2 id="invite-title">Invite a teammate</h2><button type="button" onClick={() => setShowInvite(false)} aria-label="Close invite dialog">×</button></div>
            <label>Email address<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required placeholder="teammate@example.com" /></label>
            <label>Role<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as "member" | "admin")}><option value="member">Member</option><option value="admin">Admin</option></select></label>
            <label>Personal note (optional)<textarea value={inviteNote} onChange={(event) => setInviteNote(event.target.value)} maxLength={500} rows={3} placeholder="Add a short welcome message" aria-describedby="invite-note-count" /></label>
            <p className="field-counter" id="invite-note-count">{inviteNote.length}/500</p>
            {inviteStatus && <p className="form-status" role="status">{inviteStatus}</p>}
            <button className="primary-button" type="submit" disabled={!inviteEmail.trim()}>Send invitation</button>
          </form>
        </div>
      )}
      {showManageProjects && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="manage-projects-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowManageProjects(false); }}>
          <div className="task-modal project-manager">
            <div className="modal-heading"><h2 id="manage-projects-title">Manage projects</h2><button type="button" onClick={() => setShowManageProjects(false)} aria-label="Close project management">×</button></div>
            <form className="project-create-form" onSubmit={(event) => createProject(event)}>
              <label>New project<input name="name" required maxLength={120} placeholder="Project name" /></label>
              <button className="primary-button" type="submit">Create project</button>
            </form>
            {projectError && <p className="error-message" role="alert">{projectError}</p>}
            <div className="project-management-list">
              {rootProjects.map((project) => (
                <section className="project-management-item" key={project._id}>
                  <div className="project-management-heading">
                    <form onSubmit={(event) => renameProject(event, project._id)}>
                      <label>Project<input name="name" defaultValue={project.name} required maxLength={120} /></label>
                      <button className="secondary-button" type="submit">Save name</button>
                    </form>
                    <button className="secondary-button" type="button" onClick={() => deleteProject(project)}>Delete project</button>
                  </div>
                  <form className="subproject-create-form" onSubmit={(event) => createProject(event, project._id)}>
                    <label>Add subproject<input name="name" required maxLength={120} placeholder={`New part of ${project.name}`} /></label>
                    <button className="secondary-button" type="submit">Add</button>
                  </form>
                  {projects.filter((item) => item.parent === project._id).map((subproject) => (
                    <div className="subproject-management-item" key={subproject._id}>
                      <form onSubmit={(event) => renameProject(event, subproject._id)}>
                        <label>Subproject<input name="name" defaultValue={subproject.name} required maxLength={120} /></label>
                        <button className="secondary-button" type="submit">Save</button>
                      </form>
                      <button className="secondary-button" type="button" onClick={() => deleteProject(subproject)}>Delete</button>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
      {showNewTask && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-task-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowNewTask(false); }}>
          <form className="task-modal" onSubmit={createTask}>
            <div className="modal-heading"><h2 id="new-task-title">New task</h2><button type="button" onClick={() => setShowNewTask(false)} aria-label="Close new task dialog">×</button></div>
            <label>Task title<input name="title" autoFocus required maxLength={50} placeholder="What needs to move forward?" /></label>
            <label>Project<select required value={newTaskProjectId} onChange={(event) => { setNewTaskProjectId(event.target.value); setNewTaskSubprojectId(""); }}>
              <option value="">Select a project</option>
              {rootProjects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
            </select></label>
            {newTaskSubprojects.length > 0 && <label>Subproject<select value={newTaskSubprojectId} onChange={(event) => setNewTaskSubprojectId(event.target.value)}>
              <option value="">No subproject</option>
              {newTaskSubprojects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
            </select></label>}
            <label>Priority<select name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            <button className="primary-button" type="submit" disabled={!newTaskProjectId}>Create task</button>
          </form>
        </div>
      )}
      {selectedTask && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="task-detail-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedTask(null); }}>
          <form className="task-modal task-detail-modal" onSubmit={updateTaskDetails}>
            <div className="modal-heading"><div><p className="modal-kicker">Task details</p><h2 id="task-detail-title">Edit task</h2></div><button type="button" onClick={() => setSelectedTask(null)} aria-label="Close task details">×</button></div>
            <label>Title<input name="title" defaultValue={selectedTask.title} required maxLength={50} /></label>
            <label>Project<select value={editProjectId} onChange={(event) => { setEditProjectId(event.target.value); setEditSubprojectId(""); }}>
              <option value="">Unassigned</option>
              {rootProjects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
            </select></label>
            {editProjectId && editSubprojects.length > 0 && <label>Subproject<select value={editSubprojectId} onChange={(event) => setEditSubprojectId(event.target.value)}>
              <option value="">No subproject</option>
              {editSubprojects.map((project) => <option value={project._id} key={project._id}>{project.name}</option>)}
            </select></label>}
            <label>Description<textarea name="description" defaultValue={selectedTask.description} maxLength={2000} rows={4} /></label>
            <div className="detail-form-grid">
              <label>Status<select name="status" defaultValue={selectedTask.status}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="done">Done</option></select></label>
              <label>Priority<select name="priority" defaultValue={selectedTask.priority}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            </div>
            <label>Due date<input name="dueDate" type="date" defaultValue={selectedTask.dueDate?.slice(0, 10) ?? ""} /></label>
            <label>Next action<input name="nextAction" defaultValue={selectedTask.nextAction ?? ""} maxLength={500} placeholder="What should happen next?" /></label>
            <label>Blocked reason<textarea name="blockedReason" defaultValue={selectedTask.blockedReason ?? ""} maxLength={500} rows={3} placeholder="What is holding this up?" /></label>
            {taskError && <p className="error-message" role="alert">{taskError}</p>}
            <div className="task-detail-actions">
              <button className="danger-button" type="button" onClick={deleteTask} disabled={taskSaving || taskDeleting}>{taskDeleting ? "Deleting..." : "Delete task"}</button>
              <button className="primary-button" type="submit" disabled={taskSaving || taskDeleting}>{taskSaving ? "Saving..." : "Save changes"}</button>
            </div>
          </form>
        </div>
      )}
      {/* key: switching workspace starts a fresh conversation */}
      <AssistantPanel key={workspaceId} apiHeaders={apiHeaders} />
    </div>
  );
}

type ChatMessage = { role: "user" | "assistant"; content: string; truncated?: boolean };

const ASSISTANT_STARTERS = ["What's blocked?", "What's overdue?", "What should I focus on today?"];
const ASSISTANT_HISTORY_LIMIT = 10;
const ASSISTANT_MESSAGE_LIMIT = 1000;

function AssistantPanel({ apiHeaders }: { apiHeaders: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, loading]);

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;
    const conversation: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(conversation);
    setInput("");
    setError("");
    setLoading(true);
    try {
      // The server accepts at most 10 messages of 1000 chars. Assistant replies
      // can be longer, so they are cut before being sent back as history.
      const history = conversation.slice(-ASSISTANT_HISTORY_LIMIT).map((message) => ({
        role: message.role,
        content: message.content.slice(0, ASSISTANT_MESSAGE_LIMIT)
      }));
      const response = await apiFetch("/api/assistant/chat", {
        method: "POST",
        headers: { ...apiHeaders, "content-type": "application/json" },
        body: JSON.stringify({ messages: history })
      });
      const data = await readJsonResponse<{ reply?: string; truncated?: boolean; error?: string }>(response);
      if (!response.ok || typeof data.reply !== "string") {
        throw new Error(data.error ?? "The assistant could not answer. Try again.");
      }
      setMessages([...conversation, { role: "assistant", content: data.reply, truncated: data.truncated }]);
    } catch (caught) {
      // Put the question back so the user can retry without retyping it.
      setMessages(messages);
      setInput(content);
      setError(caught instanceof Error ? caught.message : "The assistant could not answer. Try again.");
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(input);
    }
  }

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className="assistant-toggle"
        aria-label={open ? "Close workspace assistant" : "Open workspace assistant"}
        aria-expanded={open}
        aria-controls="assistant-panel"
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span aria-hidden="true">{open ? "×" : "✦"}</span>
      </button>
      {open && (
        <section
          id="assistant-panel"
          className="assistant-panel"
          role="dialog"
          aria-labelledby="assistant-title"
          onKeyDown={(event) => { if (event.key === "Escape") close(); }}
        >
          <header className="assistant-header">
            <div>
              <p className="modal-kicker">Read-only</p>
              <h2 id="assistant-title">Workspace assistant</h2>
            </div>
            <button type="button" onClick={close} aria-label="Close workspace assistant">×</button>
          </header>
          <div className="assistant-messages" ref={listRef} aria-live="polite">
            {messages.length === 0 && (
              <div className="assistant-empty">
                <p>Ask about the tasks in this workspace.</p>
                <div className="assistant-starters">
                  {ASSISTANT_STARTERS.map((starter) => (
                    <button key={starter} type="button" onClick={() => void send(starter)} disabled={loading}>{starter}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              // Plain text only: replies quote user-written task titles, so
              // rendering them as HTML would be an XSS hole.
              <div key={index} className={`assistant-message assistant-message--${message.role}`}>
                {message.content}
                {message.truncated && <small>Based on the top tasks only; the workspace has more.</small>}
              </div>
            ))}
            {loading && <div className="assistant-message assistant-message--assistant assistant-thinking">Thinking…</div>}
          </div>
          {error && <p className="error-message assistant-error" role="alert">{error}</p>}
          <form className="assistant-form" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
            <label className="sr-only" htmlFor="assistant-input">Ask the workspace assistant</label>
            <textarea
              id="assistant-input"
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={ASSISTANT_MESSAGE_LIMIT}
              rows={2}
              placeholder="Ask about this workspace…"
            />
            <button className="primary-button" type="submit" disabled={loading || !input.trim()}>Send</button>
          </form>
        </section>
      )}
    </>
  );
}

function InvitePage() {
  const pathParts = window.location.pathname.split("/").filter(Boolean);
  const token = pathParts[pathParts.length - 1] ?? "";
  const [status, setStatus] = useState("Loading invitation...");
  const [workspaceName, setWorkspaceName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [inviterName, setInviterName] = useState("");

  useEffect(() => {
    apiFetch(`/api/collaboration/invitations/${token}`)
      .then(async (response) => {
        const data = await response.json() as { invitation?: { email: string; workspace: { name: string }; note?: string; inviterName?: string }; error?: string };
        if (!response.ok) throw new Error(data.error ?? "This invitation is invalid");
        setWorkspaceName(data.invitation?.workspace.name ?? "Relay workspace");
        setInviteEmail(data.invitation?.email ?? "");
        setInviteNote(data.invitation?.note ?? "");
        setInviterName(data.invitation?.inviterName || "A teammate");
        setStatus("You have been invited.");
      })
      .catch((error: unknown) => setStatus(error instanceof Error ? error.message : "This invitation is invalid"));
  }, [token]);

  async function acceptInvitation() {
    const authToken = localStorage.getItem("relay_token");
    if (!authToken) {
      window.location.href = `/app?mode=signin&invite=${encodeURIComponent(token)}`;
      return;
    }
    const response = await apiFetch(`/api/collaboration/invitations/${token}/accept`, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}`, "content-type": "application/json" }
    });
    const data = await response.json() as { workspace?: { _id?: string; id?: string; name: string }; error?: string };
    if (!response.ok) {
      setStatus(data.error ?? "Unable to accept invitation");
      return;
    }
    if (data.workspace) {
      localStorage.setItem("relay_workspace", data.workspace.id ?? data.workspace._id ?? "");
      localStorage.setItem("relay_workspace_name", data.workspace.name);
    }
    window.location.href = "/app";
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-live="polite">
        <div className="brand"><span className="brand-mark" aria-hidden="true">R</span><span>relay</span></div>
        <h1>{workspaceName ? `Join ${workspaceName}.` : "Workspace invitation"}</h1>
        {/* Rendered as plain text: React escapes it, so a note can never inject markup. */}
        {inviteNote && (
          <figure className="invite-note">
            <figcaption>{inviterName} says:</figcaption>
            <blockquote>{inviteNote}</blockquote>
          </figure>
        )}
        <p>{status}</p>
        {inviteEmail && <p>{inviteEmail}</p>}
        {workspaceName && <button className="primary-button" type="button" onClick={acceptInvitation}>Accept invitation</button>}
        <a className="auth-switch" href="/">Back to Relay</a>
      </section>
    </main>
  );
}

const root = document.getElementById("root")!;
createRoot(root).render(
  <StrictMode>
    {window.location.pathname.startsWith("/invite/") ? <InvitePage /> : window.location.pathname === "/app" ? <App /> : <LandingPage />}
  </StrictMode>
);
