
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
// Approximate answer popularity reference, grouped by question. Lower popularity = rarer answer.
const COMMON_ANSWERS = {
  0: ["shark","dolphin","whale","octopus","jellyfish","crab","seal","turtle","fish","squid"],
  1: ["france","germany","italy","spain","england","united kingdom","portugal","greece","netherlands","ireland"],
  2: ["apple","banana","orange","strawberry","grape","watermelon","pineapple","mango","pear","peach"],
  3: ["ghost","spider","skeleton","coffin","bat","cobweb","witch","blood","zombie"],
  4: ["harry potter","mickey mouse","superman","batman","sherlock holmes","spider man","spongebob","shrek"],
  5: ["guitar","piano","drums","violin","flute","trumpet","saxophone"],
  6: ["bird","plane","airplane","butterfly","helicopter","bee","kite"],
  7: ["paris","new york","london","tokyo","rome","barcelona","los angeles","sydney"],
  8: ["burger","pizza","sandwich","hot dog","taco","chips","apple","fried chicken"],
  9: ["moon","sun","stars","planet","mars","earth","comet","asteroid","black hole"],
  10: ["dragon","unicorn","mermaid","phoenix","griffin","centaur","fairy"],
  11: ["football","soccer","basketball","tennis","cricket","rugby","golf"],
  12: ["coins","stamps","pokemon cards","rocks","shoes","comics"," figures"],
  13: ["rain","snow","sunshine","wind","thunderstorm","fog","hail"],
  14: ["knife","fork","spoon","plate","cup","fridge","kettle","pan"],
  15: ["comedy","horror","action","romance","thriller","sci fi","science fiction"],
  16: ["eagle","pigeon","crow","sparrow","robin","owl","parrot","penguin"],
  17: ["ice","snow","ice cream","water","milk","fridge","winter"],
  18: ["teacher","doctor","nurse","police officer","chef","builder","firefighter"],
  19: ["sand","sea","shell","crab","seagull","fish","suncream","towel"]
};
function answerRarity(questionIndex, answer) {
  const key = norm(answer);
  if (!key) return 0;
  const common = COMMON_ANSWERS[questionIndex] || [];
  if (common.includes(key)) return 18;
  // Longer, specific answers tend to be less frequently submitted. This is a
  // fallback estimate until a larger shared answer-frequency dataset is connected.
  const words = key.split(" ").filter(Boolean);
  const specificity = Math.min(22, Math.max(0, (words.length - 1) * 8) + Math.max(0, key.length - 10));
  return Math.min(95, 62 + specificity);
}
function finishRound(room) {
  if (!room || room.phase !== "playing") return;
  room.phase = "results";
  for (const p of room.players) {
    p.roundPoints = p.answer ? answerRarity((room.questionOffset + room.roundIndex) % QUESTIONS.length, p.answer) : 0;
    room.players.filter(other => other.id !== p.id && norm(other.answer) === norm(p.answer) && p.answer)
      .forEach(() => { p.roundPoints = Math.max(5, p.roundPoints - 10); });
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
    const playerName = clean(name, 18) || "Player";
    if (room.players.some(p => p.name.toLocaleLowerCase() === playerName.toLocaleLowerCase())) {
      return cb({ ok: false, error: "That username is already taken in this room. Choose another." });
    }
    const player = { id: socket.id, name: playerName, score: 0, answer: "", roundPoints: 0 };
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
