
const express = require("express");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));
app.get("/", (_req, res) => res.sendFile(path.join(publicDir, "index.html")));
app.get("/health", (_req, res) => res.json({ ok: true }));

const MAX_PLAYERS = 8;
const ROUNDS = 5;
const ROUND_MS = 45_000;

const QUESTIONS = [
  "Name an animal that lives in the ocean.",
  "Name a country in Europe.",
  "Name a fruit.",
  "Name something you might find in a haunted house.",
  "Name a famous fictional character.",
  "Name an instrument.",
  "Name something that flies.",
  "Name a city outside the United Kingdom.",
  "Name a food you can eat with your hands.",
  "Name something found in space.",
  "Name a mythical creature.",
  "Name a sport.",
  "Name something you might collect.",
  "Name a type of weather.",
  "Name an object you might find in a kitchen.",
  "Name a movie genre.",
  "Name a bird.",
  "Name something that is usually cold.",
  "Name a job.",
  "Name something you might see at the beach."
];

const rooms = new Map();
const clean = (s, max = 24) => String(s || "").trim().replace(/[<>]/g, "").slice(0, max);
const norm = s => String(s || "").toLocaleLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function code() {
  let out;
  do { out = crypto.randomBytes(3).toString("hex").toUpperCase(); } while (rooms.has(out));
  return out;
}
function publicRoom(room) {
  return {
    code: room.code, hostId: room.hostId, phase: room.phase,
    round: room.roundIndex + 1, totalRounds: ROUNDS,
    question: room.question, endsAt: room.endsAt,
    players: room.players.map(p => ({
      id: p.id, name: p.name, score: p.score,
      submitted: !!p.answer, answer: room.phase === "results" ? p.answer : undefined,
      roundPoints: room.phase === "results" ? (p.roundPoints || 0) : undefined
    }))
  };
}
function emitRoom(room) { io.to(room.code).emit("room:update", publicRoom(room)); }
function finishRound(room) {
  if (!room || room.phase !== "playing") return;
  room.phase = "results";
  const counts = new Map();
  for (const p of room.players) {
    const key = norm(p.answer);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const p of room.players) {
    const key = norm(p.answer);
    const matches = key ? counts.get(key) : 0;
    // Rarity is measured within this private room: answers nobody else gave score most.
    p.roundPoints = matches === 1 ? 100 : matches > 1 ? Math.max(10, Math.round(100 / matches)) : 0;
    p.score += p.roundPoints;
  }
  emitRoom(room);
}
function startRound(room) {
  room.roundIndex++;
  if (room.roundIndex >= ROUNDS) {
    room.phase = "finished";
    room.question = "Dive complete!";
    room.endsAt = null;
    emitRoom(room);
    return;
  }
  room.phase = "playing";
  room.question = QUESTIONS[(room.questionOffset + room.roundIndex) % QUESTIONS.length];
  room.endsAt = Date.now() + ROUND_MS;
  room.players.forEach(p => { p.answer = ""; p.roundPoints = 0; });
  emitRoom(room);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => finishRound(room), ROUND_MS);
}
io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, cb = () => {}) => {
    const playerName = clean(name, 18) || "Player";
    const roomCode = code();
    const player = { id: socket.id, name: playerName, score: 0, answer: "", roundPoints: 0 };
    const room = {
      code: roomCode, hostId: socket.id, players: [player], phase: "lobby",
      roundIndex: -1, question: "", endsAt: null,
      questionOffset: crypto.randomInt(0, QUESTIONS.length), timer: null
    };
    rooms.set(roomCode, room);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) });
    emitRoom(room);
  });

  socket.on("room:join", ({ code: rawCode, name } = {}, cb = () => {}) => {
    const roomCode = clean(rawCode, 6).toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) return cb({ ok: false, error: "Room not found. Check the code and try again." });
    if (room.phase !== "lobby") return cb({ ok: false, error: "This game has already started." });
    if (room.players.length >= MAX_PLAYERS) return cb({ ok: false, error: "This room is full (8 players maximum)." });
    const player = { id: socket.id, name: clean(name, 18) || "Player", score: 0, answer: "", roundPoints: 0 };
    room.players.push(player);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) });
    emitRoom(room);
  });

  socket.on("game:start", ({ code: roomCode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can start." });
    if (room.phase !== "lobby" || room.players.length < 2) return cb?.({ ok: false, error: "You need at least 2 players in the lobby." });
    room.roundIndex = -1;
    room.players.forEach(p => { p.score = 0; });
    startRound(room);
    cb?.({ ok: true });
  });

  socket.on("answer:submit", ({ code: roomCode, answer } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room || room.phase !== "playing") return cb?.({ ok: false, error: "This round is not accepting answers." });
    const player = room.players.find(p => p.id === socket.id);
    const value = clean(answer, 60);
    if (!player) return cb?.({ ok: false, error: "You are not in this room." });
    if (!value) return cb?.({ ok: false, error: "Type an answer first." });
    if (player.answer) return cb?.({ ok: false, error: "Your answer is locked in." });
    player.answer = value;
    cb?.({ ok: true });
    emitRoom(room);
    if (room.players.every(p => p.answer)) finishRound(room);
  });

  socket.on("game:next", ({ code: roomCode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can continue." });
    if (room.phase !== "results") return cb?.({ ok: false, error: "The round has not finished." });
    clearTimeout(room.timer);
    startRound(room);
    cb?.({ ok: true });
  });

  socket.on("disconnect", () => {
    for (const [roomCode, room] of rooms) {
      const index = room.players.findIndex(p => p.id === socket.id);
      if (index === -1) continue;
      room.players.splice(index, 1);
      if (!room.players.length) {
        clearTimeout(room.timer);
        rooms.delete(roomCode);
      } else {
        if (room.hostId === socket.id) room.hostId = room.players[0].id;
        if (room.phase === "playing" && room.players.every(p => p.answer)) finishRound(room);
        emitRoom(room);
      }
    }
  });
});

server.listen(PORT, () => console.log(`Krillion Friends is running on port ${PORT}`));
