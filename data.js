const fs = require("fs");
const path = require("path");
const DB_PATH = path.join(__dirname, "db.json");

const seed = {
  users: [
    { id: "u1", name: "Alice", email: "user@demo.com",    password: "1234", role: "user" },
    { id: "u2", name: "Bob",   email: "manager@demo.com", password: "1234", role: "manager" },
    { id: "u3", name: "Carol", email: "tech@demo.com",    password: "1234", role: "technician" },
  ],
  tasks: [],
};

function readDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_PATH));
}

function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

function generateTaskId() {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Array.from({ length: 3 }, () =>
    alpha[Math.floor(Math.random() * alpha.length)]
  ).join("");
  return `TSK-${num}-${suffix}`;
}

module.exports = { readDB, writeDB, generateTaskId };