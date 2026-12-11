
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
const DEFAULT_ROUNDS = 5;
const DEFAULT_ROUND_SECONDS = 45;
const MIN_ROUNDS = 1, MAX_ROUNDS = 50;
const MIN_ROUND_SECONDS = 15, MAX_ROUND_SECONDS = 180;
const QUESTIONS = [
  "Name something people often forget to bring when they leave the house.",
  "Name something you might find at the bottom of a backpack.",
  "Name something people do when they cannot fall asleep.",
  "Name a food you would take on a road trip.",
  "Name something that can make a room feel cosy.",
  "Name something you might see at a beach.",
  "Name an excuse someone might use for being late.",
  "Name something people collect as a hobby.",
  "Name something you would hate to lose.",
  "Name an item you might keep in a bedside drawer.",
  "Name something that makes a good gift.",
  "Name something you might hear in the middle of the night.",
  "Name something people do to relax after a stressful day.",
  "Name something you would pack for a weekend away.",
  "Name something that can ruin a picnic.",
  "Name something you might buy at a corner shop.",
  "Name something people often take photos of.",
  "Name something you might find in a garage.",
  "Name something that is difficult to do quietly.",
  "Name something people do while waiting for a bus.",
  "Name an animal you would not want in your house.",
  "Name an animal that would make an unusual pet.",
  "Name an animal you might spot in a garden.",
  "Name an animal that is known for being clever.",
  "Name an animal that moves very slowly.",
  "Name an animal that lives both on land and in water.",
  "Name an animal you might see on a safari.",
  "Name an animal that is active at night.",
  "Name an animal that people commonly keep as a pet.",
  "Name an animal with an unusual defence mechanism.",
  "Name a place you would go to see amazing wildlife.",
  "Name a country you would like to visit.",
  "Name a city known for its food.",
  "Name somewhere people go on a day trip.",
  "Name a famous landmark you would recognise from a photo.",
  "Name a place that would be exciting to explore.",
  "Name something you might see in a rainforest.",
  "Name something you might find in a desert.",
  "Name a natural feature that attracts tourists.",
  "Name a place that would be peaceful to live.",
  "Name a food you could eat for breakfast.",
  "Name a popular takeaway meal.",
  "Name a food that tastes better homemade.",
  "Name something people put on toast.",
  "Name a topping you might put on a pizza.",
  "Name a food that is often served at parties.",
  "Name a snack you might eat while watching a film.",
  "Name a food that can be sweet or savoury.",
  "Name a dish that is popular in more than one country.",
  "Name an ingredient that can transform a simple meal.",
  "Name a dessert you would order at a restaurant.",
  "Name a fruit you could add to a smoothie.",
  "Name a food that people have strong opinions about.",
  "Name something you might find in a packed lunch.",
  "Name a drink you might order in a café.",
  "Name a food that is easy to share.",
  "Name a meal you would cook to impress someone.",
  "Name a food commonly eaten with your hands.",
  "Name a flavour of ice cream.",
  "Name a sauce or condiment people keep in the fridge.",
  "Name a musical instrument you would recognise by its sound.",
  "Name a song that could get people dancing.",
  "Name a music genre you might hear at a festival.",
  "Name something a singer might do on stage.",
  "Name an instrument you might find in an orchestra.",
  "Name a reason someone might go to a concert.",
  "Name a film genre you enjoy watching.",
  "Name a film that would be good to watch with friends.",
  "Name a fictional character you would want as a friend.",
  "Name a fictional villain with a memorable look.",
  "Name a television show people might binge-watch.",
  "Name a video game you could play for hours.",
  "Name a video game item that would be useful in real life.",
  "Name a fictional world you would like to visit.",
  "Name a superhero power that would be useful every day.",
  "Name something that makes a horror film scary.",
  "Name a board game you might play with family.",
  "Name a sport that is exciting to watch.",
  "Name something an athlete might do before a competition.",
  "Name a piece of equipment used in sport.",
  "Name a sport you can play with a small group.",
  "Name something you might see at a football match.",
  "Name a reason people enjoy going to the gym.",
  "Name an activity you can do outdoors.",
  "Name a hobby that takes a lot of practice.",
  "Name something you could do on a rainy day.",
  "Name a skill you would like to learn.",
  "Name something people do to celebrate a win.",
  "Name a job that helps other people.",
  "Name a job that involves being creative.",
  "Name a job where you might wear a uniform.",
  "Name something you might learn at school.",
  "Name a subject that can be useful in everyday life.",
  "Name something that makes a good teacher.",
  "Name an invention that changed daily life.",
  "Name a piece of technology you use every day.",
  "Name something that might be powered by electricity.",
  "Name a device you might take travelling.",
  "Name something that uses artificial intelligence.",
  "Name a scientific question you would like answered.",
  "Name something you might see through a microscope.",
  "Name something you might see through a telescope.",
  "Name a way people can help the environment.",
  "Name a source of renewable energy.",
  "Name something that can be recycled.",
  "Name a natural event that can change a landscape.",
  "Name something that might happen during a storm.",
  "Name a type of weather that can disrupt travel.",
  "Name something you might see in the night sky.",
  "Name a planet you would like to learn more about.",
  "Name something humans have sent into space.",
  "Name a material used to make everyday objects.",
  "Name a tool you might use to fix something at home.",
  "Name something you might find in a toolbox.",
  "Name a vehicle you might see on a motorway.",
  "Name a way to travel without using a car.",
  "Name something you might see at an airport.",
  "Name something you should check before a long journey.",
  "Name an item that makes travelling more comfortable.",
  "Name a building you might find in a town centre.",
  "Name something you might see at a construction site.",
  "Name an object that helps people tell the time.",
  "Name something that keeps food fresh.",
  "Name an appliance that saves people time.",
  "Name something you might find in a kitchen drawer.",
  "Name an object that is useful during a power cut.",
  "Name something that can be made from wood.",
  "Name an object that is usually made of metal.",
  "Name something that can float on water.",
  "Name something that gives off light.",
  "Name an item people wear to protect themselves.",
  "Name something you might wear on a cold day.",
  "Name an accessory that can change an outfit.",
  "Name a type of footwear for a specific activity.",
  "Name something people might wear to a formal event.",
  "Name a colour that works well with black.",
  "Name a pattern you might see on clothing.",
  "Name something that can make a room look bigger.",
  "Name an item of furniture you would find in a living room.",
  "Name something you might decorate your home with.",
  "Name a houseplant people often grow indoors.",
  "Name something you might keep on a desk.",
  "Name something you might display on a shelf.",
  "Name a chore people often put off.",
  "Name something that can make cleaning easier.",
  "Name something you might do in the garden.",
  "Name a flower people often give as a gift.",
  "Name a tree you might see in a park.",
  "Name something that attracts bees or butterflies.",
  "Name something you might grow in a vegetable garden.",
  "Name a feature you would like in your dream home.",
  "Name something that makes a neighbourhood feel friendly.",
  "Name a place people go to socialise.",
  "Name something you might do on a first date.",
  "Name a topic people can talk about for hours.",
  "Name something that makes someone a good friend.",
  "Name a quality you admire in another person.",
  "Name a small thing that can improve someone's day.",
  "Name something people celebrate every year.",
  "Name a reason people might throw a party.",
  "Name something you might bring to a housewarming.",
  "Name a tradition people have during the holidays.",
  "Name something people do on New Year's Eve.",
  "Name a costume idea for a fancy-dress party.",
  "Name something you might see at a carnival.",
  "Name a place you might go for a memorable birthday.",
  "Name something that can make a long queue more bearable.",
  "Name something people do when they are bored.",
  "Name an app people might open first in the morning.",
  "Name something people often search for online.",
  "Name a reason someone might turn off their phone.",
  "Name something that can make a password difficult to guess.",
  "Name a website people might use to learn something.",
  "Name something you might share on social media.",
  "Name a type of content people watch online.",
  "Name something that makes a good profile picture.",
  "Name a reason someone might start a group chat.",
  "Name a thing people do to save money.",
  "Name something that is worth spending extra money on.",
  "Name something people might buy second-hand.",
  "Name an item that is useful to keep in a car.",
  "Name something you might find in a supermarket aisle.",
  "Name something people buy but rarely use.",
  "Name something you would take to a festival.",
  "Name something you might see at a museum.",
  "Name an object that could tell a story about the past.",
  "Name a historical person you would like to meet.",
  "Name an ancient civilisation you find interesting.",
  "Name a famous structure people travel to see.",
  "Name an invention you wish existed.",
  "Name something that would be useful on a deserted island.",
  "Name something you would put in a time capsule.",
  "Name a question you would ask an alien.",
  "Name a superpower that could also cause problems.",
  "Name something that would make life on Mars easier.",
  "Name a fictional creature you would not want to meet.",
  "Name something you would change about your town.",
  "Name a rule you would introduce if you ran a school.",
  "Name something that should exist but does not yet.",
  "Name a simple thing that people often overcomplicate.",
  "Name something you would do with an unexpected day off.",
  "Name a place you would go if money were no object.",
  "Name something you would save first in a fire (assuming people are safe).",
  "Name a challenge you would like to try once.",
  "Name something that can make a bad day better.",
  "Name a sound that people find relaxing.",
  "Name a smell that reminds people of a memory.",
  "Name something that is surprisingly difficult to choose.",
  "Name a thing people commonly misplace.",
  "Name something that is better when shared.",
  "Name something you would never lend to someone.",
  "Name an object that has more than one use.",
  "Name something that gets better with age.",
  "Name something that is harder than it looks.",
  "Name something you would put in a survival kit.",
  "Name something you might find in a wizard's workshop.",
  "Name an object that could be used as a makeshift tool.",
  "Name a mystery you would like to solve.",
  "Name something that would make an ordinary day feel special."
];

const rooms = new Map();
function shuffle(items) { for (let i=items.length-1;i>0;i--) { const j=crypto.randomInt(i+1); [items[i],items[j]]=[items[j],items[i]]; } return items; }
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
    code: room.code, hostId: room.hostId, phase: room.phase, solo: !!room.solo,
    round: room.roundIndex + 1, totalRounds: room.totalRounds,
    roundDurationSeconds: room.roundDurationSeconds,
    question: room.question, endsAt: room.endsAt,
    players: room.players.map(p => ({
      id: p.id, name: p.name, score: p.score,
      submitted: !!p.answer, answer: room.phase === "results" ? p.answer : undefined,
      roundPoints: room.phase === "results" ? (p.roundPoints || 0) : undefined,
      rarity: room.phase === "results" ? (p.rarity || "Common") : undefined,
      history: room.phase === "finished" ? (p.history || []) : undefined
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
const RARITY_TIERS = [
  { name: "Common", points: 10, className: "common" },
  { name: "Uncommon", points: 20, className: "uncommon" },
  { name: "Rare", points: 35, className: "rare" },
  { name: "Epic", points: 50, className: "epic" },
  { name: "Legendary", points: 75, className: "legendary" },
  { name: "Mythic", points: 100, className: "mythic" },
  { name: "Eternal", points: 130, className: "eternal" },
  { name: "Divine", points: 160, className: "divine" }
];
function scoreAnswer(answer, players) {
  const key = norm(answer);
  if (!key) return { ...RARITY_TIERS[0], points: 0 };
  const duplicates = Math.max(0, players.filter(p => p.answer && norm(p.answer) === key).length - 1);
  const words = key.split(" ").filter(Boolean);
  let specificity = Math.max(0, words.length - 1);
  if (key.length >= 9) specificity++;
  if (key.length >= 15) specificity++;
  if (key.length >= 23) specificity++;
  specificity += duplicates === 0 ? 1 : -2;
  const index = Math.max(0, Math.min(RARITY_TIERS.length - 1, specificity));
  return { ...RARITY_TIERS[index] };
}
function finishRound(room) {
  if (!room || room.phase !== "playing") return;
  clearTimeout(room.timer);
  room.phase = "results";
  for (const p of room.players) {
    const rarity = scoreAnswer(p.answer, room.players);
    p.rarity = rarity.name;
    p.roundPoints = rarity.points;
    p.score += p.roundPoints;
    p.history = p.history || [];
    p.history.push({ question: room.question, answer: p.answer || "No answer", rarity: p.rarity, points: p.roundPoints });
  }
  emitRoom(room);
}
function startRound(room) {
  room.roundIndex++;
  if (room.roundIndex >= room.totalRounds) {
    room.phase = "finished";
    room.question = "Dive complete!";
    room.endsAt = null;
    emitRoom(room);
    return;
  }
  room.phase = "playing";
  room.question = room.questionDeck[room.roundIndex];
  room.endsAt = Date.now() + room.roundDurationSeconds * 1000;
  room.players.forEach(p => { p.answer = ""; p.roundPoints = 0; });
  emitRoom(room);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => finishRound(room), room.roundDurationSeconds * 1000);
}
io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, cb = () => {}) => {
    const playerName = clean(name, 18) || "Player";
    const roomCode = code();
    const player = { id: socket.id, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    const room = {
      code: roomCode, hostId: socket.id, players: [player], phase: "lobby",
      roundIndex: -1, question: "", endsAt: null,
      totalRounds: DEFAULT_ROUNDS, roundDurationSeconds: DEFAULT_ROUND_SECONDS,
      questionDeck: shuffle([...QUESTIONS]).slice(0, DEFAULT_ROUNDS), timer: null, solo: false
    };
    rooms.set(roomCode, room);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) });
    emitRoom(room);
  });


  socket.on("solo:create", ({ name, totalRounds, roundDurationSeconds } = {}, cb = () => {}) => {
    const playerName = clean(name, 18) || "Player";
    const rounds = Math.max(1, Math.min(50, Number(totalRounds) || DEFAULT_ROUNDS));
    const seconds = Math.max(15, Math.min(180, Number(roundDurationSeconds) || DEFAULT_ROUND_SECONDS));
    const roomCode = code();
    const player = { id: socket.id, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    const room = { code: roomCode, hostId: socket.id, players: [player], phase: "lobby", roundIndex: -1, question: "", endsAt: null,
      totalRounds: rounds, roundDurationSeconds: seconds, questionDeck: shuffle([...QUESTIONS]).slice(0, rounds), timer: null, solo: true };
    rooms.set(roomCode, room); socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) }); emitRoom(room);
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
    const player = { id: socket.id, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    room.players.push(player);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) });
    emitRoom(room);
  });

  socket.on("room:settings", ({ code: roomCode, totalRounds, roundDurationSeconds } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can change settings." });
    if (room.phase !== "lobby") return cb?.({ ok: false, error: "Settings are locked after the game starts." });
    const rounds=Number(totalRounds), seconds=Number(roundDurationSeconds);
    if (!Number.isInteger(rounds)||rounds<MIN_ROUNDS||rounds>MAX_ROUNDS||!Number.isInteger(seconds)||seconds<MIN_ROUND_SECONDS||seconds>MAX_ROUND_SECONDS) return cb?.({ok:false,error:"Choose 1–50 questions and 15–180 seconds per question."});
    room.totalRounds=rounds; room.roundDurationSeconds=seconds; room.questionDeck=shuffle([...QUESTIONS]).slice(0,rounds);
    cb?.({ok:true}); emitRoom(room);
  });

  socket.on("game:start", ({ code: roomCode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can start." });
    if (room.phase !== "lobby" || (!room.solo && room.players.length < 2)) return cb?.({ ok: false, error: "You need at least 2 players in the lobby." });
    room.roundIndex = -1;
    room.questionDeck = shuffle([...QUESTIONS]).slice(0, room.totalRounds);
    room.players.forEach(p => { p.score = 0; p.history = []; });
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
    if (room.solo || room.players.every(p => p.answer)) finishRound(room);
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
