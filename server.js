const express = require("express");
const { readDB, writeDB, generateTaskId } = require("./data");
const { generateToken, verifyToken, requireRole } = require("./auth");

const app = express();

// ─── MANUAL CORS (works with all Express versions) ───
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "http://localhost:3000");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  next();
});

app.use(express.json());

// ─── AUTH ────────────────────────────────────────────
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ message: "Invalid credentials" });
  res.json({ token: generateToken(user), user: { id: user.id, name: user.name, role: user.role } });
});

// ─── TASKS - GET (role-filtered) ─────────────────────
app.get("/api/tasks", verifyToken, (req, res) => {
  const db = readDB();
  const { role, id } = req.user;
  const { search, status } = req.query;

  let tasks = db.tasks;

  if (role === "user")       tasks = tasks.filter(t => t.reportedBy === id);
  if (role === "technician") tasks = tasks.filter(t => t.assignedTo === id);

  if (status) tasks = tasks.filter(t => t.status === status);
  if (search) {
    const q = search.toLowerCase();
    tasks = tasks.filter(t =>
      t.id.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q)
    );
  }

  res.json(tasks);
});

// ─── TASKS - CREATE ───────────────────────────────────
app.post("/api/tasks", verifyToken, requireRole("user", "manager"), (req, res) => {
  const db = readDB();
  const task = {
    id: generateTaskId(),
    title: req.body.title,
    description: req.body.description,
    status: "OPEN",
    reportedBy: req.user.id,
    reportedByName: req.user.name,
    assignedTo: null,
    assignedToName: null,
    materialRequest: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.tasks.push(task);
  writeDB(db);
  res.status(201).json(task);
});

// ─── TASK - GET BY ID ────────────────────────────────
app.get("/api/tasks/:id", verifyToken, (req, res) => {
  const db = readDB();
  const task = db.tasks.find(t => t.id === req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  res.json(task);
});

// ─── TASK - ACTION ────────────────────────────────────
app.patch("/api/tasks/:id/action", verifyToken, (req, res) => {
  try {
    const db = readDB();
    const task = db.tasks.find(t => t.id === req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const { action, technicianId, materialReason } = req.body;
    const { role } = req.user;

    console.log("Action:", action, "| Role:", role, "| Status:", task.status);

    const transitions = {
      ASSIGN:           { from: "OPEN",            to: "ASSIGNED",         roles: ["manager"] },
      START:            { from: "ASSIGNED",         to: "IN_PROGRESS",      roles: ["technician"] },
      REQUEST_MATERIAL: { from: "IN_PROGRESS",      to: "PENDING_APPROVAL", roles: ["technician"] },
      APPROVE_MATERIAL: { from: "PENDING_APPROVAL", to: "IN_PROGRESS",      roles: ["manager"] },
      REJECT_MATERIAL:  { from: "PENDING_APPROVAL", to: "IN_PROGRESS",      roles: ["manager"] },
      COMPLETE:         { from: "IN_PROGRESS",      to: "COMPLETED",        roles: ["technician"] },
      CONFIRM:          { from: "COMPLETED",        to: "CONFIRMED",        roles: ["manager"] },
    };

    const t = transitions[action];
    if (!t) return res.status(400).json({ message: "Unknown action: " + action });
    if (!t.roles.includes(role)) return res.status(403).json({ message: "Not allowed for role: " + role });
    if (task.status !== t.from) return res.status(400).json({ message: `Task must be in ${t.from}, currently ${task.status}` });

    task.status = t.to;

    if (action === "ASSIGN") {
      if (!technicianId) return res.status(400).json({ message: "technicianId required" });
      const tech = db.users.find(u => u.id === technicianId);
      if (!tech) return res.status(404).json({ message: "Technician not found" });
      task.assignedTo = technicianId;
      task.assignedToName = tech.name;
    }
    if (action === "REQUEST_MATERIAL") {
      task.materialRequest = { reason: materialReason, status: "PENDING" };
    }
    if (action === "APPROVE_MATERIAL") {
      task.materialRequest.status = "APPROVED";
    }
    if (action === "REJECT_MATERIAL") {
      task.materialRequest.status = "REJECTED";
    }

    task.updatedAt = new Date().toISOString();
    writeDB(db);

    console.log("Task updated:", task.id, "->", task.status);
    return res.json(task);

  } catch (err) {
    console.error("Error in PATCH action:", err);
    return res.status(500).json({ message: "Server error", error: err.message });
  }
});

// ─── TECHNICIANS LIST ────────────────────────────────
app.get("/api/users/technicians", verifyToken, requireRole("manager"), (req, res) => {
  const db = readDB();
  res.json(db.users.filter(u => u.role === "technician").map(({ id, name }) => ({ id, name })));
});

app.listen(5000, () => console.log("Server running on http://localhost:5000"));