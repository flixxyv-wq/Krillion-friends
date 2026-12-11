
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
const QUESTIONS = ["Name an animal that lives in the deep ocean.","Name a bird that cannot fly.","Name a mammal that lays eggs.","Name an animal known for changing colour.","Name a creature with more than four legs.","Name a dangerous animal found in Australia.","Name an animal that hibernates.","Name a nocturnal animal.","Name an animal with a shell.","Name a sea creature that is not a fish.","Name a country that borders Germany.","Name a country made up of many islands.","Name a capital city in South America.","Name a country whose flag has a star.","Name a country with a coastline on the Mediterranean Sea.","Name a famous mountain outside Europe.","Name a river in Africa.","Name an island in the Pacific Ocean.","Name an ancient civilisation.","Name a world-famous natural landmark.","Name a fruit with a stone in the middle.","Name a vegetable that grows underground.","Name a dessert made with pastry.","Name a food traditionally eaten at breakfast in Japan.","Name a dish that contains rice.","Name a type of pasta.","Name a cheese made outside the United Kingdom.","Name a spice used in curry.","Name a food commonly eaten at a festival.","Name a drink that is usually served hot.","Name a musical instrument with strings.","Name a brass instrument.","Name a music genre that began in the twentieth century.","Name a famous composer.","Name a dance style with origins in Latin America.","Name a board game that uses dice.","Name a card game played with a standard deck.","Name a sport played with a racket.","Name an Olympic sport that uses water.","Name a sport where competitors race vehicles.","Name a video game character with a distinctive hat.","Name a fictional detective.","Name a superhero whose identity is secret.","Name a villain from a fantasy story.","Name a fictional school.","Name a mythical creature associated with fire.","Name a character from a classic fairy tale.","Name a science-fiction film set in space.","Name a book series aimed at young adults.","Name an animated film released before 2000.","Name a job that involves working outdoors.","Name a job that uses a microscope.","Name a school subject that involves numbers.","Name a scientific discovery that changed medicine.","Name an invention used in almost every home.","Name a renewable energy source.","Name a planet with rings.","Name a moon in our solar system.","Name a constellation visible from the Northern Hemisphere.","Name an object used to explore space.","Name a vehicle designed for travelling on snow.","Name a type of aircraft other than an aeroplane.","Name something checked at airport security.","Name a tool used by a carpenter.","Name an appliance used to keep food cold.","Name something found in a mechanic's toolbox.","Name an item used for camping.","Name a material used to build bridges.","Name a type of architecture found in ancient Rome.","Name an object used to measure temperature.","Name a weather event involving ice.","Name a natural disaster caused by movement of tectonic plates.","Name something you might see during a thunderstorm.","Name a type of cloud.","Name an animal or plant adapted to desert life.","Name a tree that loses its leaves in autumn.","Name a flower that attracts pollinators.","Name something that glows naturally.","Name a material that floats on water.","Name something that melts at room temperature.","Name an item displayed in an art museum.","Name something you might find in a lighthouse.","Name something sold at a traditional market.","Name an object used in a wedding ceremony.","Name something you might pack for a long train journey.","Name an item commonly found in a library.","Name something used to make a film.","Name an instrument used by an astronomer.","Name a famous historical ship.","Name a structure built for defence.","Name a language that uses a non-Latin writing system.","Name a famous explorer.","Name a historical figure known for scientific work.","Name a festival celebrated with lanterns.","Name a traditional Japanese garment.","Name a currency used in Africa.","Name a famous work of art.","Name a landmark in London.","Name a famous bridge outside the United Kingdom.","Name a UNESCO World Heritage Site.","Name a dog breed originally used for herding.","Name a cat breed with long fur.","Name a reptile that lives in water.","Name an insect that helps pollinate flowers.","Name an amphibian with bright colours.","Name a shark species other than the great white shark.","Name a whale species.","Name a bird of prey.","Name an animal that lives in the Arctic.","Name an animal that builds a dam.","Name a kitchen utensil used for baking.","Name something used to repair a bicycle.","Name an item worn for protection in sport.","Name a piece of equipment used by firefighters.","Name something you would take on a hiking trail.","Name an object found in a theatre backstage.","Name a type of boat used for fishing.","Name something used to navigate without a phone.","Name a machine used on a farm.","Name a tool used in a science laboratory.","Name a poisonous plant found in gardens.","Name a bird that migrates over long distances.","Name an animal that uses echolocation.","Name a species of penguin.","Name a primate other than a chimpanzee.","Name a fish that can generate electricity.","Name an animal that carries its young in a pouch.","Name a creature that lives near hydrothermal vents.","Name a tree species native to the United Kingdom.","Name a flower commonly used in a bouquet.","Name a country in Central America.","Name a landlocked country in Europe.","Name a city famous for its canals.","Name a desert outside Africa.","Name a mountain range in Asia.","Name a sea connected to the Atlantic Ocean.","Name a country that has a dragon on its flag.","Name a historic city on the Silk Road.","Name a national park in the United States.","Name a famous archaeological site.","Name a fermented food from Asia.","Name a dessert that contains chocolate.","Name a dish traditionally cooked in a tagine.","Name a herb used in Mediterranean cooking.","Name a type of bread from the Middle East.","Name a noodle dish from East Asia.","Name a fruit commonly used in smoothies.","Name a food that is usually pickled.","Name a sauce served with pasta.","Name a traditional dish from Mexico.","Name a percussion instrument.","Name an instrument commonly used in a jazz band.","Name a musical term that describes tempo.","Name a famous opera.","Name a music festival held in Europe.","Name a dance performed in a ballroom.","Name a strategy board game.","Name a sport played on ice.","Name a sport that involves a bow and arrow.","Name an event in track and field.","Name a playable character from a Nintendo game.","Name a fictional wizard other than Harry Potter.","Name a famous character created by Shakespeare.","Name a fictional spaceship.","Name a monster from Greek mythology.","Name a book written by Jules Verne.","Name a film directed by Steven Spielberg.","Name a fictional kingdom.","Name a detective from a television series.","Name a stop-motion animated film.","Name a scientific instrument used to observe tiny objects.","Name a branch of biology.","Name a chemical element used in batteries.","Name a famous mathematician.","Name a space mission that landed on the Moon.","Name a device that converts sunlight into electricity.","Name a type of fossil.","Name a unit used to measure electrical power.","Name a material used to make aircraft.","Name a technology used for medical imaging.","Name a vehicle used in construction.","Name a type of train used for high-speed travel.","Name a ship designed to explore underwater.","Name a tool used to cut wood.","Name a device used to detect smoke.","Name an item used to secure a climbing rope.","Name a type of lock.","Name a machine used to print newspapers.","Name an instrument used by a surveyor.","Name a material used for soundproofing.","Name a type of severe storm.","Name a scale used to measure earthquake magnitude.","Name a layer of Earth's atmosphere.","Name a rock formed from cooled lava.","Name a process by which plants lose water.","Name a biome found near the equator.","Name a naturally occurring crystal.","Name a gas found in Earth's atmosphere.","Name a phenomenon that causes the northern lights.","Name a way humans can reduce plastic waste.","Name a famous painting from the Renaissance.","Name a type of sculpture.","Name a building famous for its dome.","Name an ancient wonder of the world.","Name a famous theatre outside London.","Name an object used in a traditional tea ceremony.","Name a historical invention from China.","Name a monument built in memory of a person.","Name a famous expedition to the South Pole.","Name a historical document that changed a country."]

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
