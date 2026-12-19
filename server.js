require("dotenv").config();
const express = require("express");
const path = require("path");
const { MongoClient } = require("mongodb");

// ---- Edit your habits here. `id` must stay stable once you have data. ----
const HABITS = [
  { id: "cold-shower", label: "Cold Shower" },
  { id: "messages", label: "Keep Up With Messages" },
  { id: "journal", label: "Journal" },
  { id: "pray", label: "Pray to God" },
  { id: "read", label: "Read 20 Pages Each Day" },
  { id: "weigh-in", label: "Weigh-in Daily" },
  { id: "explore", label: "Explore New Places" },
  { id: "skills", label: "Learn/Improve Skills for 2 Hours" },
  { id: "no-mast", label: "No Masturbation" },
  { id: "deep-work", label: "1 Hr Deep Work on Brand Building" },
  { id: "exercise", label: "1 Hour of Exercise" },
  { id: "calories", label: "Log Calories" },
];
const VALID = new Set(HABITS.map((h) => h.id));

const app = express();
app.use(express.json());

// Allow Notion to iframe this page
app.use((req, res, next) => {
  res.removeHeader("X-Frame-Options");
  next();
});

// Every API call needs the secret key, so strangers can't read or edit your data
function auth(req, res, next) {
  const key = req.query.key || req.get("x-key");
  if (!process.env.EDIT_KEY || key !== process.env.EDIT_KEY) {
    return res.status(401).json({ error: "bad key" });
  }
  next();
}

const dateOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);

// Reuse one Mongo connection across serverless invocations
let clientPromise;
async function getCol() {
  if (!clientPromise) {
    clientPromise = new MongoClient(process.env.MONGODB_URI).connect();
  }
  const client = await clientPromise;
  return client.db().collection("days"); // _id = "YYYY-MM-DD", done = [habit ids]
}

app.get("/api/state", auth, async (req, res) => {
  try {
    const col = await getCol();
    const since = new Date();
    since.setDate(since.getDate() - 400);
    const sinceStr = since.toISOString().slice(0, 10);
    const rows = await col.find({ _id: { $gte: sinceStr } }).toArray();
    const days = {};
    for (const r of rows) days[r._id] = r.done || [];
    res.json({ habits: HABITS, days });
  } catch (e) {
    console.error(e);
    clientPromise = null; // retry connection next time
    res.status(500).json({ error: "db error" });
  }
});

app.post("/api/toggle", auth, async (req, res) => {
  const { date, habit, done } = req.body || {};
  if (!dateOk(date) || !VALID.has(habit))
    return res.status(400).json({ error: "bad input" });
  try {
    const col = await getCol();
    const update = done
      ? { $addToSet: { done: habit } }
      : { $pull: { done: habit } };
    await col.updateOne({ _id: date }, update, { upsert: true });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    clientPromise = null;
    res.status(500).json({ error: "db error" });
  }
});

// Locally, start listening. On Vercel the app is exported below.
// Serve the page from Express itself so it works locally and on Vercel
app.use(express.static(path.join(__dirname, "public")));

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    const key = encodeURIComponent(process.env.EDIT_KEY || "");
    console.log(
      `\nRunning! Open this link to test:\n  http://localhost:${port}/?key=${key}\n`,
    );
  });
}

module.exports = app;
