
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
app.get("/health", (_req, res) => res.json({ ok: true, scoring: "local-community" }));

const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const databaseUrl = process.env.DATABASE_URL || process.env.Database_url || process.env.database_url;
const pool = databaseUrl ? new Pool({connectionString:databaseUrl,ssl:databaseUrl.includes("localhost")?false:{rejectUnauthorized:false}}) : null;
const cosmetics = [
 {id:"skin-coral",name:"Coral Glow",type:"skin",price:150,description:"Warm coral colour shift.",value:"hue-20"},
 {id:"skin-violet",name:"Deep Violet",type:"skin",price:250,description:"Mysterious violet shimmer.",value:"hue-250"},
 {id:"skin-gold",name:"Golden Krill",type:"skin",price:500,description:"A legendary golden look.",value:"hue-gold"},
 {id:"skin-arctic",name:"Arctic Ice",type:"skin",price:350,description:"Cool icy blue tones.",value:"hue-ice"},
 {id:"effect-aura",name:"Bubble Aura",type:"effect",price:200,description:"A soft bubble glow.",value:"aura"},
 {id:"effect-flare",name:"Star Flare",type:"effect",price:400,description:"A bright sparkling aura.",value:"flare"},
 {id:"effect-prism",name:"Prismatic Burst",type:"effect",price:700,description:"A shifting rainbow glow.",value:"prism"},
 {id:"accessory-crown",name:"Mini Crown",type:"accessory",price:300,description:"A tiny crown for Krill Buddy.",value:"crown"},
 {id:"accessory-halo",name:"Diver Halo",type:"accessory",price:450,description:"A floating halo.",value:"halo"},
 {"id":"skin-ember","name":"Ember Krill","type":"skin","price":350,"description":"Crimson volcanic shell.","value":"ember"},
 {"id":"skin-ghost","name":"Ghost Krill","type":"skin","price":450,"description":"Pale spectral shell.","value":"ghost"},
 {"id":"skin-neon","name":"Neon Reef","type":"skin","price":600,"description":"Electric green shell.","value":"neon"},
 {"id":"effect-storm","name":"Storm Aura","type":"effect","price":500,"description":"Pulsing electric blue glow.","value":"storm"},
 {"id":"effect-inferno","name":"Inferno Aura","type":"effect","price":650,"description":"Pulsing fiery glow.","value":"inferno"},
 {"id":"effect-cosmic","name":"Cosmic Aura","type":"effect","price":900,"description":"Shifting violet glow.","value":"cosmic"},
 {"id":"accessory-pirate","name":"Pirate Hat","type":"accessory","price":250,"description":"A pirate emblem.","value":"pirate"},
 {"id":"accessory-star","name":"Sea Star","type":"accessory","price":350,"description":"A shining star.","value":"star"},
 {"id":"accessory-diamond","name":"Diamond","type":"accessory","price":800,"description":"A sparkling diamond.","value":"diamond"}
];
const dbReady=(async()=>{
 if(!pool)return;
 await pool.query(`CREATE TABLE IF NOT EXISTS krill_users(
 id BIGSERIAL PRIMARY KEY,username TEXT NOT NULL,username_key TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,
 coins INTEGER NOT NULL DEFAULT 0,wins INTEGER NOT NULL DEFAULT 0,games INTEGER NOT NULL DEFAULT 0,
 rarities JSONB NOT NULL DEFAULT '{"Common":0,"Uncommon":0,"Rare":0,"Epic":0,"Legendary":0,"Mythic":0,"Eternal":0,"Divine":0}'::jsonb,
 owned_cosmetics JSONB NOT NULL DEFAULT '[]'::jsonb,equipped_skin TEXT NOT NULL DEFAULT 'default',
 equipped_effect TEXT NOT NULL DEFAULT 'none',equipped_accessory TEXT NOT NULL DEFAULT 'none',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS krill_sessions(token_hash TEXT PRIMARY KEY,user_id BIGINT NOT NULL REFERENCES krill_users(id) ON DELETE CASCADE,expires_at TIMESTAMPTZ NOT NULL);`);
 await pool.query(`ALTER TABLE krill_users ADD COLUMN IF NOT EXISTS rating INTEGER NOT NULL DEFAULT 1000;
 ALTER TABLE krill_users ADD COLUMN IF NOT EXISTS weekly_games INTEGER NOT NULL DEFAULT 0;
 ALTER TABLE krill_users ADD COLUMN IF NOT EXISTS week_key TEXT NOT NULL DEFAULT '';
 CREATE TABLE IF NOT EXISTS krill_rivals(user_id BIGINT REFERENCES krill_users(id) ON DELETE CASCADE, rival_id BIGINT REFERENCES krill_users(id) ON DELETE CASCADE, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,rival_id));`);
 await pool.query("DELETE FROM krill_sessions WHERE expires_at<NOW()");
})();
const tokenHash=t=>crypto.createHash("sha256").update(t).digest("hex");
function weekKey(){const d=new Date();d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function safeUser(r){return{id:String(r.id),username:r.username,coins:r.coins,wins:r.wins,games:r.games,rating:r.rating,weeklyGames:r.week_key===weekKey()?r.weekly_games:0,rarities:r.rarities,ownedCosmetics:r.owned_cosmetics,equippedSkin:r.equipped_skin,equippedEffect:r.equipped_effect,equippedAccessory:r.equipped_accessory};}
async function accountAuth(req,res,next){try{await dbReady;if(!pool)return res.status(503).json({error:"Account database is not configured yet."});const t=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!t)return res.status(401).json({error:"Please log in first."});const r=await pool.query("SELECT u.* FROM krill_sessions s JOIN krill_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>NOW()",[tokenHash(t)]);if(!r.rowCount)return res.status(401).json({error:"Session expired. Please log in again."});req.user=r.rows[0];next();}catch(e){console.error(e);res.status(500).json({error:"Account service error."});}}
app.use(express.json({limit:"20kb"}));
app.get("/api/status",(_q,res)=>res.json({accountsEnabled:!!pool,cosmetics}));
app.post("/api/register",async(req,res)=>{try{await dbReady;if(!pool)return res.status(503).json({error:"Account database is not configured yet."});const username=clean(req.body.username,18),key=username.toLowerCase(),password=String(req.body.password||"");if(!/^[a-zA-Z0-9_]{3,18}$/.test(username))return res.status(400).json({error:"Username must be 3–18 letters, numbers or underscores."});if(password.length<8||password.length>72)return res.status(400).json({error:"Password must be at least 8 characters."});const hash=await bcrypt.hash(password,12);const r=await pool.query("INSERT INTO krill_users(username,username_key,password_hash) VALUES($1,$2,$3) RETURNING *",[username,key,hash]);const token=crypto.randomBytes(32).toString("hex");await pool.query("INSERT INTO krill_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '30 days')",[tokenHash(token),r.rows[0].id]);res.json({ok:true,token,user:safeUser(r.rows[0])});}catch(e){if(e.code==="23505")return res.status(409).json({error:"That username is already taken."});console.error(e);res.status(500).json({error:"Could not create account."});}});
app.post("/api/login",async(req,res)=>{try{await dbReady;if(!pool)return res.status(503).json({error:"Account database is not configured yet."});const key=String(req.body.username||"").trim().toLowerCase(),r=await pool.query("SELECT * FROM krill_users WHERE username_key=$1",[key]);if(!r.rowCount||!await bcrypt.compare(String(req.body.password||""),r.rows[0].password_hash))return res.status(401).json({error:"Username or password is incorrect."});const token=crypto.randomBytes(32).toString("hex");await pool.query("INSERT INTO krill_sessions(token_hash,user_id,expires_at) VALUES($1,$2,NOW()+INTERVAL '30 days')",[tokenHash(token),r.rows[0].id]);res.json({ok:true,token,user:safeUser(r.rows[0])});}catch(e){console.error(e);res.status(500).json({error:"Could not log in."});}});
app.get("/api/leaderboard",async(_req,res)=>{try{await dbReady;if(!pool)return res.status(503).json({error:"Leaderboard unavailable."});const r=await pool.query("SELECT username,rating,wins,games FROM krill_users ORDER BY rating DESC,wins DESC,username LIMIT 50");res.json({players:r.rows});}catch(e){res.status(500).json({error:"Leaderboard unavailable."});}});
app.get("/api/rivals",accountAuth,async(req,res)=>{try{const r=await pool.query("SELECT u.username,r.games,r.wins FROM krill_rivals r JOIN krill_users u ON u.id=r.rival_id WHERE r.user_id=$1 ORDER BY r.games DESC LIMIT 20",[req.user.id]);res.json({rivals:r.rows});}catch(e){res.status(500).json({error:"Rivalries unavailable."});}});
app.get("/api/me",accountAuth,async(req,res)=>res.json({user:safeUser(req.user),cosmetics}));
app.post("/api/logout",accountAuth,async(req,res)=>{const t=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");await pool.query("DELETE FROM krill_sessions WHERE token_hash=$1",[tokenHash(t)]);res.json({ok:true});});
app.post("/api/cosmetics/buy",accountAuth,async(req,res)=>{const item=cosmetics.find(c=>c.id===req.body.itemId);if(!item)return res.status(404).json({error:"Cosmetic not found."});const c=await pool.connect();try{await c.query("BEGIN");const r=await c.query("SELECT coins,owned_cosmetics FROM krill_users WHERE id=$1 FOR UPDATE",[req.user.id]);if(r.rows[0].owned_cosmetics.includes(item.id)){await c.query("ROLLBACK");return res.status(409).json({error:"You already own this item."});}if(r.rows[0].coins<item.price){await c.query("ROLLBACK");return res.status(400).json({error:"Not enough coins yet."});}await c.query("UPDATE krill_users SET coins=coins-$1,owned_cosmetics=owned_cosmetics||$2::jsonb WHERE id=$3",[item.price,JSON.stringify([item.id]),req.user.id]);await c.query("COMMIT");const u=await pool.query("SELECT * FROM krill_users WHERE id=$1",[req.user.id]);res.json({ok:true,user:safeUser(u.rows[0])});}catch(e){await c.query("ROLLBACK");console.error(e);res.status(500).json({error:"Purchase failed."});}finally{c.release();}});
app.post("/api/cosmetics/equip",accountAuth,async(req,res)=>{const item=cosmetics.find(c=>c.id===req.body.itemId);if(!item||!req.user.owned_cosmetics.includes(item.id))return res.status(400).json({error:"You do not own that cosmetic."});const col=item.type==="skin"?"equipped_skin":item.type==="effect"?"equipped_effect":"equipped_accessory";await pool.query("UPDATE krill_users SET "+col+"=$1 WHERE id=$2",[item.value,req.user.id]);const u=await pool.query("SELECT * FROM krill_users WHERE id=$1",[req.user.id]);res.json({ok:true,user:safeUser(u.rows[0])});});


app.post("/api/cosmetics/unequip",accountAuth,async(req,res)=>{try{const item=cosmetics.find(c=>c.id===req.body.itemId);if(!item||!req.user.owned_cosmetics.includes(item.id))return res.status(400).json({error:"You do not own that cosmetic."});const col=item.type==="skin"?"equipped_skin":item.type==="effect"?"equipped_effect":"equipped_accessory";const fallback=item.type==="skin"?"default":"none";const u=await pool.query("UPDATE krill_users SET "+col+"=CASE WHEN "+col+"=$1 THEN $2 ELSE "+col+" END WHERE id=$3 RETURNING *",[item.value,fallback,req.user.id]);res.json({ok:true,user:safeUser(u.rows[0])});}catch(e){console.error(e);res.status(500).json({error:"Could not unequip cosmetic."});}});
function adminAuth(req,res,next){
 accountAuth(req,res,()=>{
  const owner=String(process.env.ADMIN_USERNAME||"").trim().toLowerCase();
  if(!owner)return res.status(503).json({error:"Admin access is not configured. Set ADMIN_USERNAME in the service environment."});
  if(req.user.username_key!==owner)return res.status(403).json({error:"Admin access only."});
  next();
 });
}
app.get("/api/admin/me",adminAuth,(_req,res)=>res.json({ok:true,isAdmin:true}));
app.get("/api/admin/users",adminAuth,async(req,res)=>{try{
 const r=await pool.query("SELECT id,username,coins,wins,games,owned_cosmetics FROM krill_users ORDER BY username_key LIMIT 250");
 const ownerSockets=[...io.sockets.sockets.values()].filter(sock=>sock.userId===String(req.user.id));
 const ids=new Set(ownerSockets.map(sock=>sock.id));
 const guests=[...rooms.values()].filter(room=>room.players.some(p=>ids.has(p.id))).flatMap(room=>room.players.filter(p=>!p.userId).map(p=>({id:p.id,username:p.name||p.username||"Guest",guest:true,target:"guest:"+p.id})));
 res.json({users:r.rows.map(u=>({id:String(u.id),username:u.username,coins:u.coins,wins:u.wins,games:u.games,ownedCosmetics:u.owned_cosmetics})),guests});
}catch(e){console.error("Admin player list:",e);res.status(500).json({error:"Could not load player list."});}
});
app.post("/api/admin/coins",adminAuth,async(req,res)=>{
 const username=String(req.body.username||"").trim().toLowerCase(),amount=Number(req.body.amount),mode=req.body.mode;
 if(!username||!Number.isInteger(amount)||amount<1||amount>100000||!["add","remove"].includes(mode))return res.status(400).json({error:"Choose a player and a whole coin amount from 1 to 100,000."});
 const delta=mode==="add"?amount:-amount;
 const r=await pool.query("UPDATE krill_users SET coins=GREATEST(0,coins+$1) WHERE username_key=$2 RETURNING username,coins",[delta,username]);
 if(!r.rowCount)return res.status(404).json({error:"Player account not found."});
 res.json({ok:true,player:r.rows[0]});
});
app.post("/api/admin/win",adminAuth,async(req,res)=>{
 const username=String(req.body.username||"").trim().toLowerCase();
 if(!username)return res.status(400).json({error:"Choose a player first."});
 const r=await pool.query("UPDATE krill_users SET wins=wins+1,coins=coins+100 WHERE username_key=$1 RETURNING username,wins,coins",[username]);
 if(!r.rowCount)return res.status(404).json({error:"Player account not found."});
 res.json({ok:true,player:r.rows[0]});
});
app.post("/api/admin/cosmetic",adminAuth,async(req,res)=>{
 const username=String(req.body.username||"").trim().toLowerCase(),item=cosmetics.find(c=>c.id===req.body.itemId),mode=req.body.mode;
 if(!username||!item||!["grant","remove"].includes(mode))return res.status(400).json({error:"Choose a player, cosmetic and action."});
 const r=await pool.query("SELECT id,owned_cosmetics,equipped_skin,equipped_effect,equipped_accessory FROM krill_users WHERE username_key=$1",[username]);
 if(!r.rowCount)return res.status(404).json({error:"Player account not found."});
 const u=r.rows[0],owned=new Set(u.owned_cosmetics||[]);
 if(mode==="grant")owned.add(item.id);else owned.delete(item.id);
 const clearSkin=mode==="remove"&&item.type==="skin"&&u.equipped_skin===item.value;
 const clearEffect=mode==="remove"&&item.type==="effect"&&u.equipped_effect===item.value;
 const clearAccessory=mode==="remove"&&item.type==="accessory"&&u.equipped_accessory===item.value;
 await pool.query("UPDATE krill_users SET owned_cosmetics=$1::jsonb,equipped_skin=CASE WHEN $2 THEN 'default' ELSE equipped_skin END,equipped_effect=CASE WHEN $3 THEN 'none' ELSE equipped_effect END,equipped_accessory=CASE WHEN $4 THEN 'none' ELSE equipped_accessory END WHERE id=$5",[JSON.stringify([...owned]),clearSkin,clearEffect,clearAccessory,u.id]);
 res.json({ok:true,username,cosmetic:item.name,mode});
});
app.post("/api/admin/rarity",adminAuth,async(req,res)=>{
 const username=String(req.body.username||"").trim().toLowerCase(),rarity=String(req.body.rarity||"");
 const valid=["Common","Uncommon","Rare","Epic","Legendary","Mythic","Eternal","Divine","Mystery"];
 if(!username||!valid.includes(rarity))return res.status(400).json({error:"Choose a player and a valid rarity."});
 if(req.body.guestId){
 const ownerIds=new Set([...io.sockets.sockets.values()].filter(sock=>sock.userId===String(req.user.id)).map(sock=>sock.id));
 const guestId=String(req.body.guestId);
 const room=[...rooms.values()].find(r=>r.players.some(p=>ownerIds.has(p.id))&&r.players.some(p=>p.id===guestId&&!p.userId));
 const guest=room&&io.sockets.sockets.get(guestId);
 if(!guest)return res.status(404).json({error:"Guest is no longer in your room."});
 const chosen=rarity==="Mystery"?valid[Math.floor(Math.random()*8)]:rarity;guest.emit("admin:rarity",{rarity:chosen,answer:"A surprise from the Admin!",points:0,adminTriggered:true});
 return res.json({ok:true,sentTo:1});
 }
 const target=await pool.query("SELECT id,username FROM krill_users WHERE username_key=$1",[username]);
 if(!target.rowCount)return res.status(404).json({error:"Player account not found."});
 const sockets=[...io.sockets.sockets.values()].filter(sock=>sock.userId===String(target.rows[0].id));
 if(!sockets.length)return res.status(409).json({error:"That player must be online to receive the reveal."});
 const chosen=rarity==="Mystery"?["Common","Uncommon","Rare","Epic","Legendary","Mythic","Eternal","Divine"][Math.floor(Math.random()*8)]:rarity;
 sockets.forEach(sock=>sock.emit("admin:rarity",{rarity:chosen,answer:"A surprise from the Admin!",points:0,adminTriggered:true}));
 res.json({ok:true,username:target.rows[0].username,sentTo:sockets.length});
});
app.post("/api/admin/motivation",adminAuth,async(req,res)=>{
 const username=String(req.body.username||"").trim().toLowerCase(),message=String(req.body.message||"").trim().slice(0,180);
 if(!username||!message)return res.status(400).json({error:"Choose a player and enter a message (up to 180 characters)."});
 if(username===req.user.username_key)return res.status(400).json({error:"Motivation messages can only be sent to an opponent."});
 if(req.body.guestId){
 const ownerIds=new Set([...io.sockets.sockets.values()].filter(sock=>sock.userId===String(req.user.id)).map(sock=>sock.id));
 const guestId=String(req.body.guestId);
 const room=[...rooms.values()].find(r=>r.players.some(p=>ownerIds.has(p.id))&&r.players.some(p=>p.id===guestId&&!p.userId));
 const guest=room&&io.sockets.sockets.get(guestId);
 if(!guest)return res.status(404).json({error:"Guest is no longer in your room."});
 guest.emit("admin:motivation",{message,from:"Krill Buddy"});
 return res.json({ok:true,sentTo:1});
 }
 const target=await pool.query("SELECT id,username FROM krill_users WHERE username_key=$1",[username]);
 if(!target.rowCount)return res.status(404).json({error:"Player account not found."});
 const sockets=[...io.sockets.sockets.values()].filter(sock=>sock.userId===String(target.rows[0].id));
 if(!sockets.length)return res.status(409).json({error:"That player must be online to receive Krill Buddy's message."});
 sockets.forEach(sock=>sock.emit("admin:motivation",{message,from:"Krill Buddy"}));
 res.json({ok:true,username:target.rows[0].username,sentTo:sockets.length});
});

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
    question: room.question, endsAt: room.endsAt, modifier: room.modifier||"classic", mode:room.mode||"classic", votes:room.phase==="results"?Object.fromEntries(room.players.map(p=>[p.id,(room.votes?.[p.id]||[]).length])):{}, daily: !!room.daily, matchId: room.matchId||0,
    players: room.players.map(p => ({
      id: p.id, name: p.name, offline:!!p.offline, score: p.score, streak: p.streak||0, bonus: room.phase==="results"?(p.bonus||0):0,
      submitted: !!p.answer, answer: room.phase === "results" ? p.answer : undefined,
      roundPoints: room.phase === "results" ? (p.roundPoints || 0) : undefined,
      scoreReason:room.phase==="results"?p.scoreReason:undefined,
      odds:room.phase==="results"?p.odds:undefined,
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
const ANSWER_BANKS={"Name a flavour of ice cream.":{"vanilla":[0,9],"chocolate":[1,24],"strawberry":[2,39],"mint chocolate chip":[3,57],"cookie dough":[4,82],"pistachio":[5,109],"black sesame":[6,139],"ube":[7,172],"vanilla bean":[0,16],"dark chocolate":[1,31],"raspberry ripple":[2,46],"salted caramel":[3,69],"rocky road":[4,94],"hazelnut":[5,123],"matcha":[6,153],"saffron":[7,192]},"Name a musical instrument you would recognise by its sound.":{"guitar":[0,9],"piano":[1,24],"drums":[2,39],"violin":[3,57],"saxophone":[4,82],"harp":[5,109],"theremin":[6,139],"nyckelharpa":[7,172],"acoustic guitar":[0,16],"keyboard":[1,31],"tambourine":[2,46],"trumpet":[3,69],"accordion":[4,94],"sitar":[5,123],"didgeridoo":[6,153],"glass harmonica":[7,192]},"Name an animal that moves very slowly.":{"sloth":[0,9],"snail":[1,24],"tortoise":[2,39],"slug":[3,57],"starfish":[4,82],"sea cucumber":[5,109],"slow loris":[6,139],"three toed sloth":[7,172]},"Name an animal that is active at night.":{"owl":[0,9],"bat":[1,24],"fox":[2,39],"hedgehog":[3,57],"badger":[4,82],"raccoon":[5,109],"aardvark":[6,139],"aye aye":[7,172]},"Name a source of renewable energy.":{"solar":[0,9],"wind":[1,24],"hydroelectric":[2,39],"geothermal":[3,57],"biomass":[4,82],"tidal":[5,109],"wave energy":[6,139],"osmotic power":[7,172]},"Name a fruit you could add to a smoothie.":{"banana":[0,9],"strawberry":[1,24],"apple":[2,39],"mango":[3,57],"blueberry":[4,82],"passion fruit":[5,109],"guava":[6,139],"cherimoya":[7,172],"orange":[0,16],"raspberry":[1,31],"pear":[2,46],"peach":[3,69],"kiwi":[4,94],"papaya":[5,123],"dragon fruit":[6,153],"soursop":[7,192]},"Name a topping you might put on a pizza.":{"cheese":[0,9],"pepperoni":[1,24],"mushrooms":[2,39],"ham":[3,57],"pineapple":[4,82],"anchovies":[5,109],"artichoke":[6,139],"nduja":[7,172],"mozzarella":[0,16],"salami":[1,31],"red onion":[2,46],"sweetcorn":[3,69],"jalapeno":[4,94],"capers":[5,123],"fig":[6,153],"soppressata":[7,192]},"Name a flower people often give as a gift.":{"rose":[0,9],"tulip":[1,24],"lily":[2,39],"daisy":[3,57],"sunflower":[4,82],"orchid":[5,109],"ranunculus":[6,139],"lisianthus":[7,172]},"Name something you might see in the night sky.":{"moon":[0,9],"stars":[1,24],"clouds":[2,39],"planet":[3,57],"meteor":[4,82],"satellite":[5,109],"aurora":[6,139],"zodiacal light":[7,172]},"Name a tool you might use to fix something at home.":{"hammer":[0,9],"screwdriver":[1,24],"spanner":[2,39],"pliers":[3,57],"drill":[4,82],"allen key":[5,109],"multimeter":[6,139],"tap wrench":[7,172]},"Name a country you would like to visit.":{"france":[0,9],"spain":[1,24],"italy":[2,39],"japan":[3,57],"canada":[4,82],"iceland":[5,109],"bhutan":[6,139],"kiribati":[7,172],"united states":[0,16],"greece":[1,31],"portugal":[2,46],"south korea":[3,69],"new zealand":[4,94],"slovenia":[5,123],"mongolia":[6,153],"tuvalu":[7,192]},"Name a city known for its food.":{"paris":[0,9],"rome":[1,24],"new york":[2,39],"tokyo":[3,57],"naples":[4,82],"lyon":[5,109],"penang":[6,139],"san sebastian":[7,172]},"Name an animal you might see on a safari.":{"lion":[0,9],"elephant":[1,24],"giraffe":[2,39],"zebra":[3,57],"rhino":[4,82],"cheetah":[5,109],"kudu":[6,139],"pangolin":[7,172],"wildebeest":[0,16],"buffalo":[1,31],"hippo":[2,46],"hyena":[3,69],"meerkat":[4,94],"warthog":[5,123],"oryx":[6,153],"aardwolf":[7,192]},"Name a tree you might see in a park.":{"oak":[0,9],"maple":[1,24],"birch":[2,39],"willow":[3,57],"pine":[4,82],"sycamore":[5,109],"ginkgo":[6,139],"dawn redwood":[7,172]},"Name a sport that is exciting to watch.":{"football":[0,9],"basketball":[1,24],"tennis":[2,39],"rugby":[3,57],"cricket":[4,82],"boxing":[5,109],"fencing":[6,139],"sepaktakraw":[7,172]},"Name a board game you might play with family.":{"monopoly":[0,9],"chess":[1,24],"scrabble":[2,39],"cluedo":[3,57],"checkers":[4,82],"catan":[5,109],"azul":[6,139],"tak":[7,172]},"Name a food you could eat for breakfast.":{"toast":[0,9],"cereal":[1,24],"eggs":[2,39],"porridge":[3,57],"pancakes":[4,82],"bagel":[5,109],"shakshuka":[6,139],"congee":[7,172],"cornflakes":[0,16],"fried eggs":[1,31],"muesli":[2,46],"waffles":[3,69],"croissant":[4,94],"breakfast burrito":[5,123],"idli":[6,153],"ful medames":[7,192]},"Name a popular takeaway meal.":{"pizza":[0,9],"burger":[1,24],"fish and chips":[2,39],"curry":[3,57],"kebab":[4,82],"chow mein":[5,109],"burrito":[6,139],"bibimbap":[7,172]},"Name something people put on toast.":{"butter":[0,9],"jam":[1,24],"cheese":[2,39],"beans":[3,57],"peanut butter":[4,82],"avocado":[5,109],"marmite":[6,139],"tahini":[7,172]},"Name an instrument you might find in an orchestra.":{"violin":[0,9],"cello":[1,24],"flute":[2,39],"trumpet":[3,57],"clarinet":[4,82],"oboe":[5,109],"bassoon":[6,139],"contrabassoon":[7,172]},"Name an animal that lives both on land and in water.":{"frog":[0,9],"crocodile":[1,24],"turtle":[2,39],"hippo":[3,57],"otter":[4,82],"salamander":[5,109],"newt":[6,139],"mudskipper":[7,172]},"Name a houseplant people often grow indoors.":{"cactus":[0,9],"aloe vera":[1,24],"fern":[2,39],"spider plant":[3,57],"peace lily":[4,82],"monstera":[5,109],"calathea":[6,139],"hoya":[7,172]},"Name something that can be recycled.":{"paper":[0,9],"plastic bottle":[1,24],"glass":[2,39],"cardboard":[3,57],"aluminium can":[4,82],"steel":[5,109],"cork":[6,139],"textiles":[7,172]},"Name a material used to make everyday objects.":{"plastic":[0,9],"wood":[1,24],"metal":[2,39],"glass":[3,57],"paper":[4,82],"rubber":[5,109],"silicone":[6,139],"bamboo":[7,172]},"Name a sauce or condiment people keep in the fridge.":{"ketchup":[0,9],"mayonnaise":[1,24],"mustard":[2,39],"barbecue sauce":[3,57],"soy sauce":[4,82],"sriracha":[5,109],"harissa":[6,139],"gochujang":[7,172]},"Name a drink you might order in a café.":{"coffee":[0,9],"tea":[1,24],"latte":[2,39],"cappuccino":[3,57],"hot chocolate":[4,82],"matcha":[5,109],"chai":[6,139],"cortado":[7,172],"espresso":[0,16],"iced coffee":[1,31],"americano":[2,46],"mocha":[3,69],"flat white":[4,94],"rooibos":[5,123],"macchiato":[6,153],"affogato":[7,192]},"Name something that gives off light.":{"sun":[0,9],"lamp":[1,24],"torch":[2,39],"candle":[3,57],"fire":[4,82],"firefly":[5,109],"glow stick":[6,139],"bioluminescent plankton":[7,172]},"Name something that can float on water.":{"boat":[0,9],"wood":[1,24],"leaf":[2,39],"ball":[3,57],"cork":[4,82],"ice":[5,109],"pumice":[6,139],"water strider":[7,172]},"Name a famous landmark you would recognise from a photo.":{"eiffel tower":[0,9],"big ben":[1,24],"statue of liberty":[2,39],"pyramids":[3,57],"taj mahal":[4,82],"colosseum":[5,109],"petra":[6,139],"moai":[7,172]},"Name an animal that is known for being clever.":{"dolphin":[0,9],"chimpanzee":[1,24],"dog":[2,39],"elephant":[3,57],"crow":[4,82],"octopus":[5,109],"raven":[6,139],"kea":[7,172]},"Name something people often forget to bring when they leave the house.":{"keys":[0,9],"phone":[0,12],"wallet":[1,31],"umbrella":[2,39],"water bottle":[2,42],"headphones":[3,68],"glasses":[4,81],"passport":[4,87],"lunch":[5,122],"charger":[6,137],"medication":[6,145],"travel card":[7,190]},"Name something you might find at the bottom of a backpack.":{"pen":[0,9],"pencil":[0,12],"crumbs":[1,31],"coins":[2,39],"tissues":[2,42],"receipt":[3,68],"eraser":[4,81],"lint":[5,115],"old sandwich":[5,122],"paperclip":[6,137],"usb stick":[7,180]},"Name something people do when they cannot fall asleep.":{"read":[0,9],"listen to music":[1,27],"count sheep":[2,46],"meditate":[3,56],"drink water":[4,87],"watch tv":[5,122],"breathing exercises":[6,137],"white noise":[7,180]},"Name a food you would take on a road trip.":{"crisps":[0,9],"chocolate":[0,12],"sandwich":[1,31],"fruit":[2,39],"nuts":[3,62],"granola bar":[4,93],"trail mix":[4,81],"jerky":[5,115],"pretzels":[6,152],"wrap":[7,170]},"Name something that can make a room feel cosy.":{"blanket":[0,9],"candles":[0,12],"cushions":[1,31],"rug":[2,39],"fireplace":[3,62],"fairy lights":[4,93],"lamps":[4,81],"curtains":[5,115],"incense":[6,152],"wood panelling":[7,170]},"Name something you might see at a beach.":{"sand":[0,9],"sea":[0,12],"shells":[1,31],"seagull":[2,39],"crab":[2,42],"towel":[3,68],"deckchair":[4,81],"surfboard":[4,87],"rock pool":[5,122],"jellyfish":[6,137],"seaweed":[6,145],"driftwood":[7,190]},"Name an excuse someone might use for being late.":{"traffic":[0,9],"overslept":[1,27],"missed bus":[2,46],"train delay":[3,56],"alarm failed":[4,87],"car broke down":[5,122],"roadworks":[6,137]},"Name something people collect as a hobby.":{"stamps":[0,9],"coins":[0,12],"pokemon cards":[1,31],"comics":[2,39],"rocks":[2,42],"shoes":[3,68],"vinyl records":[4,81],"postcards":[5,115],"antiques":[5,122],"fossils":[6,137],"minerals":[7,180]},"Name something you would hate to lose.":{"phone":[0,9],"wallet":[0,12],"keys":[1,31],"pet":[2,39],"family":[3,62],"passport":[4,93],"photos":[5,107],"wedding ring":[6,145],"heirloom":[7,190]},"Name an item you might keep in a bedside drawer.":{"phone":[0,9],"book":[0,12],"glasses":[1,31],"charger":[2,39],"tissues":[3,62],"medication":[4,93],"torch":[5,107],"earplugs":[6,145],"notebook":[7,190]},"Name something that makes a good gift.":{"flowers":[0,9],"chocolate":[0,12],"money":[1,31],"book":[2,39],"perfume":[3,62],"jewellery":[4,93],"watch":[5,107],"experience":[6,145],"handmade card":[7,190]},"Name something you might hear in the middle of the night.":{"wind":[0,9],"rain":[0,12],"dog barking":[1,31],"owl":[2,39],"car":[3,62],"footsteps":[4,93],"thunder":[5,107],"fox":[6,145],"creaking floorboards":[7,190]},"Name something people do to relax after a stressful day.":{"watch tv":[0,9],"sleep":[0,12],"bath":[1,31],"read":[2,39],"listen to music":[3,62],"walk":[4,93],"meditate":[4,81],"yoga":[5,115],"gaming":[6,152],"knitting":[7,170]},"Name something you would pack for a weekend away.":{"clothes":[0,9],"toothbrush":[0,12],"phone":[1,31],"charger":[2,39],"shoes":[3,62],"pyjamas":[4,93],"passport":[5,107],"toiletries":[6,145],"earplugs":[7,190]},"Name something that can ruin a picnic.":{"rain":[0,9],"wasps":[1,27],"ants":[2,46],"wind":[3,56],"spoiled food":[4,87],"mosquitoes":[5,122],"thunderstorm":[6,137],"seagulls":[7,180]},"Name something you might buy at a corner shop.":{"milk":[0,9],"bread":[1,27],"crisps":[2,46],"chocolate":[3,56],"sweets":[4,87],"newspaper":[5,122],"lottery ticket":[6,137],"soft drink":[7,180]},"Name something people often take photos of.":{"food":[0,9],"pets":[0,12],"family":[1,31],"sunset":[2,39],"landscape":[3,62],"flowers":[4,93],"architecture":[5,107],"wildlife":[6,145],"street art":[7,190]},"Name something you might find in a garage.":{"car":[0,9],"bike":[0,12],"tools":[1,31],"paint":[2,39],"tyres":[3,62],"ladder":[4,93],"lawnmower":[5,107],"workbench":[6,145],"jack":[7,190]},"Name something that is difficult to do quietly.":{"sneeze":[0,9],"cough":[1,27],"vacuum":[2,46],"drill":[3,56],"shout":[4,87],"play drums":[5,122],"hammer":[6,137],"blender":[7,180]},"Name something people do while waiting for a bus.":{"check phone":[0,9],"listen to music":[1,27],"read":[2,46],"chat":[3,56],"look at timetable":[4,87],"people watch":[5,122]},"Name an animal you would not want in your house.":{"lion":[0,9],"tiger":[0,12],"spider":[1,31],"snake":[2,39],"rat":[3,62],"crocodile":[4,93],"scorpion":[5,107],"hyena":[6,145],"komodo dragon":[7,190]},"Name an animal that would make an unusual pet.":{"snake":[0,9],"lizard":[1,27],"tarantula":[2,46],"ferret":[3,56],"axolotl":[4,87],"gecko":[5,122],"stick insect":[6,137],"hermit crab":[7,180]},"Name an animal you might spot in a garden.":{"bird":[0,9],"cat":[0,12],"squirrel":[1,31],"hedgehog":[2,39],"fox":[3,62],"bee":[4,93],"butterfly":[4,81],"slug":[5,115],"robin":[6,152],"woodlouse":[7,170]},"Name an animal that people commonly keep as a pet.":{"dog":[0,9],"cat":[0,12],"fish":[1,31],"rabbit":[2,39],"hamster":[3,62],"guinea pig":[4,93],"budgie":[5,107],"gerbil":[6,145],"chinchilla":[7,190]},"Name an animal with an unusual defence mechanism.":{"skunk":[0,9],"octopus":[1,27],"pufferfish":[2,46],"porcupine":[3,56],"armadillo":[4,87],"bombardier beetle":[5,122],"horned lizard":[6,137]},"Name a place you would go to see amazing wildlife.":{"zoo":[0,9],"safari":[1,27],"kenya":[2,46],"tanzania":[3,56],"costa rica":[4,87],"galapagos":[5,122],"borneo":[6,137],"madagascar":[7,180]},"Name somewhere people go on a day trip.":{"beach":[0,9],"park":[1,27],"zoo":[2,46],"museum":[3,56],"theme park":[4,87],"castle":[5,122],"aquarium":[6,137],"botanical garden":[7,180]},"Name a place that would be exciting to explore.":{"cave":[0,9],"forest":[1,27],"mountains":[2,46],"island":[3,56],"shipwreck":[4,87],"rainforest":[5,122],"ancient ruins":[6,137]},"Name something you might see in a rainforest.":{"monkey":[0,9],"tree":[0,12],"parrot":[1,31],"snake":[2,39],"frog":[3,62],"orchid":[4,93],"jaguar":[4,81],"toucan":[5,115],"sloth":[6,152],"tapir":[7,170]},"Name something you might find in a desert.":{"sand":[0,9],"cactus":[1,27],"camel":[2,46],"scorpion":[3,56],"snake":[4,87],"oasis":[5,122],"dunes":[6,137],"fennec fox":[7,180]},"Name a natural feature that attracts tourists.":{"waterfall":[0,9],"mountain":[1,27],"beach":[2,46],"lake":[3,56],"canyon":[4,87],"volcano":[5,122],"glacier":[6,137],"geyser":[7,180]},"Name a place that would be peaceful to live.":{"countryside":[0,9],"village":[1,27],"forest":[2,46],"island":[3,56],"mountains":[4,87],"coast":[5,122],"lakeside":[6,137],"cottage":[7,180]},"Name a food that tastes better homemade.":{"pizza":[0,9],"pasta":[0,12],"bread":[1,31],"cake":[2,39],"soup":[2,42],"lasagne":[3,68],"curry":[4,81],"ratatouille":[4,82],"gnocchi":[5,122],"risotto":[6,137],"moussaka":[6,145],"pierogi":[7,190]},"Name a food that is often served at parties.":{"crisps":[0,9],"pizza":[0,12],"sandwich":[1,31],"sausage rolls":[2,39],"cake":[3,62],"canapes":[4,93],"quiche":[5,107],"samosa":[6,145],"bruschetta":[7,190]},"Name a snack you might eat while watching a film.":{"popcorn":[0,9],"crisps":[1,27],"chocolate":[2,46],"sweets":[3,56],"nachos":[4,87],"pretzels":[5,122],"ice cream":[6,137],"trail mix":[7,180]},"Name a food that can be sweet or savoury.":{"pancakes":[0,9],"crepes":[1,27],"popcorn":[2,46],"pastry":[3,56],"pie":[4,87],"waffles":[5,122],"rice":[6,137],"potato":[7,180]},"Name a dish that is popular in more than one country.":{"pizza":[0,9],"pasta":[0,12],"curry":[1,31],"sushi":[1,24],"burger":[2,42],"tacos":[2,46],"lasagne":[3,56],"ratatouille":[3,60],"paella":[4,93],"risotto":[4,81],"moussaka":[5,115],"biryani":[5,122],"pho":[6,137],"ramen":[6,145],"shakshuka":[7,190],"tagine":[7,170]},"Name an ingredient that can transform a simple meal.":{"salt":[0,9],"pepper":[0,12],"garlic":[1,31],"onion":[2,39],"chilli":[2,42],"lemon":[3,68],"butter":[4,81],"soy sauce":[5,115],"miso":[5,122],"saffron":[6,137],"truffle":[7,180]},"Name a dessert you would order at a restaurant.":{"ice cream":[0,9],"chocolate cake":[0,12],"cheesecake":[0,16],"brownie":[1,24],"sticky toffee pudding":[1,27],"apple pie":[2,46],"tiramisu":[2,39],"creme brulee":[3,62],"panna cotta":[3,68],"profiteroles":[3,56],"banoffee pie":[4,87],"souffle":[4,93],"eton mess":[4,81],"baklava":[5,115],"affogato":[5,122],"semifreddo":[6,137],"pavlova":[6,145],"parfait":[6,152],"crepes suzette":[7,170],"clafoutis":[7,180]},"Name a food that people have strong opinions about.":{"marmite":[0,9],"pineapple pizza":[1,27],"olives":[2,46],"mushrooms":[3,56],"anchovies":[4,87],"blue cheese":[5,122],"brussels sprouts":[6,137],"liquorice":[7,180]},"Name something you might find in a packed lunch.":{"sandwich":[0,9],"crisps":[0,12],"apple":[1,31],"banana":[2,39],"yoghurt":[3,62],"juice":[4,93],"wrap":[5,107],"flapjack":[6,145],"hummus":[7,190]},"Name a food that is easy to share.":{"pizza":[0,9],"crisps":[0,12],"nachos":[1,31],"chocolate":[2,39],"cake":[3,62],"tapas":[4,93],"mezze":[5,107],"dim sum":[6,145],"fondue":[7,190]},"Name a meal you would cook to impress someone.":{"steak":[0,9],"pasta":[0,12],"lasagne":[1,31],"roast chicken":[1,24],"risotto":[2,42],"ratatouille":[3,65],"beef wellington":[3,56],"duck confit":[4,87],"paella":[4,93],"moussaka":[5,107],"salmon":[5,115],"souffle":[6,152],"lobster":[6,137],"coq au vin":[7,180]},"Name a food commonly eaten with your hands.":{"burger":[0,9],"pizza":[0,12],"sandwich":[1,31],"chips":[2,39],"taco":[3,62],"wrap":[4,93],"hot dog":[4,81],"samosa":[5,115],"bao":[6,152],"injera":[7,170]},"Name a music genre you might hear at a festival.":{"pop":[0,9],"rock":[0,12],"rap":[1,31],"hip hop":[2,39],"jazz":[2,42],"metal":[3,68],"house":[4,81],"techno":[5,115],"drum and bass":[5,122],"reggae":[6,137],"folk":[7,180]},"Name something a singer might do on stage.":{"sing":[0,9],"dance":[1,27],"jump":[2,46],"talk":[3,56],"play guitar":[4,87],"wave":[5,122],"encore":[6,137],"crowd surf":[7,180]},"Name a reason someone might go to a concert.":{"music":[0,9],"fun":[1,27],"friends":[2,46],"see favourite artist":[3,56],"dance":[4,87],"atmosphere":[5,122],"live performance":[6,137]},"Name a film genre you enjoy watching.":{"comedy":[0,9],"horror":[0,12],"action":[1,31],"romance":[2,39],"thriller":[3,62],"science fiction":[4,93],"fantasy":[4,81],"documentary":[5,115],"mystery":[6,152],"western":[7,170]},"Name a film that would be good to watch with friends.":{"shrek":[0,9],"home alone":[1,27],"the hangover":[2,46],"barbie":[3,56],"interstellar":[4,87],"jurassic park":[5,122],"knives out":[6,137],"hot fuzz":[7,180]},"Name a fictional character you would want as a friend.":{"harry potter":[0,9],"spider man":[1,27],"batman":[2,46],"hermione":[3,56],"shrek":[4,87],"gandalf":[5,122],"totoro":[6,137],"samwise gamgee":[7,180]},"Name a fictional villain with a memorable look.":{"joker":[0,9],"darth vader":[1,27],"voldemort":[2,46],"thanos":[3,56],"maleficent":[4,87],"scar":[5,122],"sauron":[6,137]},"Name a television show people might binge-watch.":{"friends":[0,9],"the office":[1,27],"breaking bad":[2,46],"stranger things":[3,56],"game of thrones":[4,87],"the crown":[5,122],"dark":[6,137],"severance":[7,180]},"Name a video game you could play for hours.":{"minecraft":[0,9],"fortnite":[0,12],"valorant":[1,31],"roblox":[2,39],"terraria":[3,62],"stardew valley":[4,93],"skyrim":[5,107],"elden ring":[6,145],"civilization":[7,190]},"Name a video game item that would be useful in real life.":{"health potion":[0,9],"portal gun":[1,27],"jetpack":[2,46],"teleporter":[3,56],"magic wand":[4,87],"grappling hook":[5,122],"bag of holding":[6,137]},"Name a fictional world you would like to visit.":{"hogwarts":[0,9],"narnia":[1,27],"middle earth":[2,46],"pokemon world":[3,56],"star wars":[4,87],"atlantis":[5,122],"neverland":[6,137]},"Name a superhero power that would be useful every day.":{"flight":[0,9],"invisibility":[1,27],"teleportation":[2,46],"super strength":[3,56],"healing":[4,87],"time control":[5,122],"telekinesis":[6,137]},"Name something that makes a horror film scary.":{"jump scare":[0,9],"ghost":[1,27],"darkness":[2,46],"music":[3,56],"monster":[4,87],"suspense":[5,122],"unseen threat":[6,137]},"Name something an athlete might do before a competition.":{"stretch":[0,9],"warm up":[1,27],"drink water":[2,46],"listen to music":[3,56],"visualise":[4,87],"meditate":[5,122]},"Name a piece of equipment used in sport.":{"ball":[0,9],"bat":[0,12],"racket":[1,31],"helmet":[2,39],"net":[3,62],"gloves":[4,93],"skis":[5,107],"javelin":[6,145],"foil":[7,190]},"Name a sport you can play with a small group.":{"football":[0,9],"basketball":[1,27],"tennis":[2,46],"badminton":[3,56],"volleyball":[4,87],"cricket":[5,122],"squash":[6,137],"padel":[7,180]},"Name something you might see at a football match.":{"ball":[0,9],"players":[1,27],"referee":[2,46],"fans":[3,56],"goal":[4,87],"flags":[5,122],"scarves":[6,137],"scoreboard":[7,180]},"Name a reason people enjoy going to the gym.":{"fitness":[0,9],"strength":[1,27],"weight loss":[2,46],"health":[3,56],"stress relief":[4,87],"socialising":[5,122],"rehabilitation":[6,137]},"Name an activity you can do outdoors.":{"walking":[0,9],"running":[1,27],"cycling":[2,46],"hiking":[3,56],"swimming":[4,87],"camping":[5,122],"kayaking":[6,137],"geocaching":[7,180]},"Name a hobby that takes a lot of practice.":{"guitar":[0,9],"piano":[1,27],"drawing":[2,46],"dancing":[3,56],"painting":[4,87],"chess":[5,122],"woodworking":[6,137],"calligraphy":[7,180]},"Name something you could do on a rainy day.":{"watch tv":[0,9],"read":[1,27],"gaming":[2,46],"bake":[3,56],"board games":[4,87],"draw":[5,122],"knit":[6,137],"origami":[7,180]},"Name a skill you would like to learn.":{"cooking":[0,9],"driving":[1,27],"swimming":[2,46],"guitar":[3,56],"coding":[4,87],"language":[5,122],"photography":[6,137],"sign language":[7,180]},"Name something people do to celebrate a win.":{"cheer":[0,9],"dance":[1,27],"party":[2,46],"high five":[3,56],"celebrate":[4,87],"champagne":[5,122],"victory lap":[6,137]},"Name a job that helps other people.":{"doctor":[0,9],"nurse":[1,27],"teacher":[2,46],"paramedic":[3,56],"firefighter":[4,87],"social worker":[5,122],"therapist":[6,137]},"Name a job that involves being creative.":{"artist":[0,9],"designer":[1,27],"musician":[2,46],"writer":[3,56],"photographer":[4,87],"architect":[5,122],"animator":[6,137]},"Name a job where you might wear a uniform.":{"police officer":[0,9],"nurse":[1,27],"firefighter":[2,46],"chef":[3,56],"pilot":[4,87],"soldier":[5,122],"paramedic":[6,137]},"Name something you might learn at school.":{"maths":[0,9],"english":[1,27],"science":[2,46],"history":[3,56],"geography":[4,87],"art":[5,122],"coding":[6,137],"first aid":[7,180]},"Name a subject that can be useful in everyday life.":{"maths":[0,9],"english":[1,27],"science":[2,46],"finance":[3,56],"cooking":[4,87],"psychology":[5,122],"statistics":[6,137]},"Name something that makes a good teacher.":{"patience":[0,9],"kindness":[1,27],"knowledge":[2,46],"humour":[3,56],"empathy":[4,87],"clear explanations":[5,122]},"Name an invention that changed daily life.":{"wheel":[0,9],"telephone":[1,27],"internet":[2,46],"electricity":[3,56],"light bulb":[4,87],"printing press":[5,122],"refrigerator":[6,137]},"Name a piece of technology you use every day.":{"phone":[0,9],"computer":[1,27],"laptop":[2,46],"television":[3,56],"watch":[4,87],"router":[5,122],"headphones":[6,137]},"Name something that might be powered by electricity.":{"lamp":[0,9],"television":[1,27],"computer":[2,46],"fridge":[3,56],"kettle":[4,87],"fan":[5,122],"microwave":[6,137],"heat pump":[7,180]},"Name a device you might take travelling.":{"phone":[0,9],"laptop":[1,27],"tablet":[2,46],"camera":[3,56],"kindle":[4,87],"power bank":[5,122],"noise cancelling headphones":[6,137]},"Name something that uses artificial intelligence.":{"chatbot":[0,9],"phone":[1,27],"robot":[2,46],"search engine":[3,56],"voice assistant":[4,87],"translation":[5,122],"spam filter":[6,137]},"Name something you might see through a microscope.":{"bacteria":[0,9],"cells":[1,27],"blood":[2,46],"virus":[3,56],"amoeba":[4,87],"pollen":[5,122],"diatom":[6,137],"paramecium":[7,180]},"Name something you might see through a telescope.":{"moon":[0,9],"stars":[1,27],"planet":[2,46],"galaxy":[3,56],"nebula":[4,87],"comet":[5,122],"asteroid":[6,137],"globular cluster":[7,180]},"Name a way people can help the environment.":{"recycle":[0,9],"walk":[1,27],"cycle":[2,46],"plant trees":[3,56],"save water":[4,87],"compost":[5,122],"repair clothes":[6,137]},"Name a natural event that can change a landscape.":{"earthquake":[0,9],"volcano":[1,27],"flood":[2,46],"landslide":[3,56],"tsunami":[4,87],"erosion":[5,122],"glacial retreat":[6,137]},"Name something that might happen during a storm.":{"rain":[0,9],"lightning":[1,27],"thunder":[2,46],"flood":[3,56],"power cut":[4,87],"fallen trees":[5,122],"hail":[6,137]},"Name a type of weather that can disrupt travel.":{"snow":[0,9],"rain":[1,27],"fog":[2,46],"ice":[3,56],"wind":[4,87],"hail":[5,122],"blizzard":[6,137],"freezing rain":[7,180]},"Name a planet you would like to learn more about.":{"mars":[0,9],"jupiter":[1,27],"saturn":[2,46],"venus":[3,56],"mercury":[4,87],"neptune":[5,122],"uranus":[6,137],"earth":[7,180]},"Name something humans have sent into space.":{"satellite":[0,9],"rocket":[1,27],"astronaut":[2,46],"space station":[3,56],"probe":[4,87],"rover":[5,122],"telescope":[6,137]},"Name something you might find in a toolbox.":{"hammer":[0,9],"screwdriver":[1,27],"spanner":[2,46],"pliers":[3,56],"drill":[4,87],"tape measure":[5,122],"allen key":[6,137],"spirit level":[7,180]},"Name a vehicle you might see on a motorway.":{"car":[0,9],"lorry":[1,27],"van":[2,46],"motorcycle":[3,56],"bus":[4,87],"coach":[5,122],"caravan":[6,137]},"Name a way to travel without using a car.":{"walk":[0,9],"bike":[1,27],"bus":[2,46],"train":[3,56],"plane":[4,87],"boat":[5,122],"tram":[6,137],"scooter":[7,180]},"Name something you might see at an airport.":{"plane":[0,9],"luggage":[1,27],"passport":[2,46],"security":[3,56],"runway":[4,87],"pilot":[5,122],"boarding gate":[6,137]},"Name something you should check before a long journey.":{"tyres":[0,9],"fuel":[1,27],"oil":[2,46],"weather":[3,56],"route":[4,87],"brakes":[5,122],"passport":[6,137],"insurance":[7,180]},"Name an item that makes travelling more comfortable.":{"pillow":[0,9],"blanket":[1,27],"headphones":[2,46],"water bottle":[3,56],"eye mask":[4,87],"earplugs":[5,122],"compression socks":[6,137]},"Name a building you might find in a town centre.":{"shop":[0,9],"bank":[1,27],"library":[2,46],"church":[3,56],"town hall":[4,87],"restaurant":[5,122],"post office":[6,137]},"Name something you might see at a construction site.":{"crane":[0,9],"excavator":[1,27],"hard hat":[2,46],"bricks":[3,56],"scaffolding":[4,87],"cement mixer":[5,122]},"Name an object that helps people tell the time.":{"clock":[0,9],"watch":[1,27],"phone":[2,46],"sundial":[3,56],"hourglass":[4,87],"stopwatch":[5,122]},"Name something that keeps food fresh.":{"fridge":[0,9],"freezer":[1,27],"container":[2,46],"cling film":[3,56],"foil":[4,87],"vacuum sealer":[5,122]},"Name an appliance that saves people time.":{"washing machine":[0,9],"dishwasher":[1,27],"microwave":[2,46],"kettle":[3,56],"air fryer":[4,87],"robot vacuum":[5,122]},"Name something you might find in a kitchen drawer.":{"knife":[0,9],"fork":[1,27],"spoon":[2,46],"peeler":[3,56],"whisk":[4,87],"scissors":[5,122],"corkscrew":[6,137]},"Name an object that is useful during a power cut.":{"torch":[0,9],"candle":[1,27],"battery":[2,46],"power bank":[3,56],"lantern":[4,87],"radio":[5,122]},"Name something that can be made from wood.":{"table":[0,9],"chair":[1,27],"door":[2,46],"bed":[3,56],"spoon":[4,87],"pencil":[5,122],"violin":[6,137],"bookshelf":[7,180]},"Name an object that is usually made of metal.":{"spoon":[0,9],"fork":[1,27],"knife":[2,46],"key":[3,56],"car":[4,87],"coin":[5,122],"spanner":[6,137],"anvil":[7,180]},"Name an item people wear to protect themselves.":{"helmet":[0,9],"gloves":[1,27],"mask":[2,46],"goggles":[3,56],"boots":[4,87],"body armour":[5,122],"ear defenders":[6,137]},"Name something you might wear on a cold day.":{"coat":[0,9],"hat":[1,27],"gloves":[2,46],"scarf":[3,56],"jumper":[4,87],"boots":[5,122],"thermal underwear":[6,137]},"Name an accessory that can change an outfit.":{"watch":[0,9],"necklace":[1,27],"earrings":[2,46],"belt":[3,56],"scarf":[4,87],"brooch":[5,122],"cufflinks":[6,137]},"Name a type of footwear for a specific activity.":{"trainers":[0,9],"boots":[1,27],"football boots":[2,46],"cleats":[3,56],"skates":[4,87],"climbing shoes":[5,122]},"Name something people might wear to a formal event.":{"suit":[0,9],"dress":[1,27],"tie":[2,46],"tuxedo":[3,56],"heels":[4,87],"waistcoat":[5,122],"cufflinks":[6,137]},"Name a colour that works well with black.":{"white":[0,9],"red":[0,12],"blue":[1,31],"grey":[2,39],"pink":[3,62],"gold":[4,93],"silver":[5,107],"burgundy":[6,145],"teal":[7,190]},"Name a pattern you might see on clothing.":{"stripes":[0,9],"spots":[1,27],"checks":[2,46],"floral":[3,56],"plaid":[4,87],"paisley":[5,122],"houndstooth":[6,137]},"Name something that can make a room look bigger.":{"mirror":[0,9],"light colours":[1,27],"windows":[2,46],"lighting":[3,56],"minimal furniture":[4,87],"glass doors":[5,122]},"Name an item of furniture you would find in a living room.":{"sofa":[0,9],"chair":[1,27],"table":[2,46],"bookshelf":[3,56],"ottoman":[4,87],"sideboard":[5,122]},"Name something you might decorate your home with.":{"painting":[0,9],"photos":[1,27],"plants":[2,46],"candles":[3,56],"vase":[4,87],"sculpture":[5,122],"tapestry":[6,137]},"Name something you might keep on a desk.":{"computer":[0,9],"pen":[1,27],"notebook":[2,46],"lamp":[3,56],"keyboard":[4,87],"mouse":[5,122],"plant":[6,137],"desk organiser":[7,180]},"Name something you might display on a shelf.":{"books":[0,9],"photos":[1,27],"plants":[2,46],"trophies":[3,56],"figurines":[4,87],"vase":[5,122],"collectibles":[6,137]},"Name a chore people often put off.":{"washing up":[0,9],"laundry":[1,27],"vacuuming":[2,46],"ironing":[3,56],"dusting":[4,87],"cleaning oven":[5,122]},"Name something that can make cleaning easier.":{"vacuum":[0,9],"mop":[1,27],"sponge":[2,46],"brush":[3,56],"cloth":[4,87],"steam cleaner":[5,122],"robot vacuum":[6,137]},"Name something you might do in the garden.":{"mow lawn":[0,9],"plant flowers":[1,27],"water plants":[2,46],"weed":[3,56],"dig":[4,87],"prune":[5,122],"compost":[6,137]},"Name something that attracts bees or butterflies.":{"flowers":[0,9],"lavender":[1,27],"sunflower":[2,46],"nectar":[3,56],"clover":[4,87],"buddleia":[5,122]},"Name something you might grow in a vegetable garden.":{"carrot":[0,9],"potato":[1,27],"tomato":[2,46],"lettuce":[3,56],"peas":[4,87],"onion":[5,122],"courgette":[6,137],"beetroot":[7,180]},"Name a feature you would like in your dream home.":{"pool":[0,9],"garden":[1,27],"cinema":[2,46],"gym":[3,56],"garage":[4,87],"library":[5,122],"sauna":[6,137],"observatory":[7,180]},"Name something that makes a neighbourhood feel friendly.":{"kind neighbours":[0,9],"parks":[1,27],"community events":[2,46],"clean streets":[3,56],"shared gardens":[4,87]},"Name a place people go to socialise.":{"pub":[0,9],"cafe":[1,27],"park":[2,46],"restaurant":[3,56],"club":[4,87],"community centre":[5,122]},"Name something you might do on a first date.":{"dinner":[0,9],"cinema":[1,27],"coffee":[2,46],"walk":[3,56],"bowling":[4,87],"mini golf":[5,122],"museum":[6,137]},"Name a topic people can talk about for hours.":{"music":[0,9],"films":[1,27],"sports":[2,46],"gaming":[3,56],"politics":[4,87],"travel":[5,122],"philosophy":[6,137]},"Name something that makes someone a good friend.":{"loyalty":[0,9],"kindness":[1,27],"honesty":[2,46],"trust":[3,56],"humour":[4,87],"empathy":[5,122]},"Name a quality you admire in another person.":{"kindness":[0,9],"honesty":[1,27],"confidence":[2,46],"patience":[3,56],"courage":[4,87],"integrity":[5,122]},"Name a small thing that can improve someone's day.":{"compliment":[0,9],"smile":[1,27],"hug":[2,46],"coffee":[3,56],"message":[4,87],"flowers":[5,122],"help":[6,137]},"Name something people celebrate every year.":{"birthday":[0,9],"christmas":[1,27],"new year":[2,46],"anniversary":[3,56],"easter":[4,87],"diwali":[5,122]},"Name a reason people might throw a party.":{"birthday":[0,9],"wedding":[1,27],"graduation":[2,46],"promotion":[3,56],"anniversary":[4,87],"housewarming":[5,122]},"Name something you might bring to a housewarming.":{"wine":[0,9],"flowers":[1,27],"plant":[2,46],"chocolate":[3,56],"candle":[4,87],"houseplant":[5,122],"tea towels":[6,137]},"Name a tradition people have during the holidays.":{"gift giving":[0,9],"decorating":[1,27],"carols":[2,46],"family dinner":[3,56],"fireworks":[4,87],"lighting candles":[5,122]},"Name something people do on New Year's Eve.":{"fireworks":[0,9],"party":[1,27],"countdown":[2,46],"toast":[3,56],"watch tv":[4,87],"make resolutions":[5,122]},"Name a costume idea for a fancy-dress party.":{"ghost":[0,9],"witch":[1,27],"pirate":[2,46],"vampire":[3,56],"superhero":[4,87],"robot":[5,122],"astronaut":[6,137]},"Name something you might see at a carnival.":{"rides":[0,9],"clowns":[1,27],"parade":[2,46],"food stalls":[3,56],"masks":[4,87],"carousel":[5,122],"stilt walkers":[6,137]},"Name a place you might go for a memorable birthday.":{"restaurant":[0,9],"theme park":[1,27],"beach":[2,46],"cinema":[3,56],"escape room":[4,87],"spa":[5,122]},"Name something that can make a long queue more bearable.":{"music":[0,9],"phone":[1,27],"conversation":[2,46],"book":[3,56],"podcast":[4,87],"game":[5,122]},"Name something people do when they are bored.":{"watch tv":[0,9],"gaming":[1,27],"read":[2,46],"sleep":[3,56],"walk":[4,87],"draw":[5,122],"scroll social media":[6,137]},"Name an app people might open first in the morning.":{"instagram":[0,9],"tiktok":[1,27],"whatsapp":[2,46],"facebook":[3,56],"weather":[4,87],"alarm":[5,122],"email":[6,137],"reddit":[7,180]},"Name something people often search for online.":{"weather":[0,9],"news":[1,27],"recipes":[2,46],"directions":[3,56],"lyrics":[4,87],"definitions":[5,122],"opening hours":[6,137]},"Name a reason someone might turn off their phone.":{"sleep":[0,9],"meeting":[1,27],"cinema":[2,46],"flight":[3,56],"battery":[4,87],"privacy":[5,122],"exam":[6,137]},"Name something that can make a password difficult to guess.":{"numbers":[0,9],"symbols":[1,27],"length":[2,46],"random words":[3,56],"uppercase letters":[4,87],"passphrase":[5,122]},"Name a website people might use to learn something.":{"wikipedia":[0,9],"youtube":[1,27],"khan academy":[2,46],"bbc bitesize":[3,56],"duolingo":[4,87],"coursera":[5,122]},"Name something you might share on social media.":{"photo":[0,9],"video":[1,27],"meme":[2,46],"story":[3,56],"news":[4,87],"recipe":[5,122],"art":[6,137]},"Name a type of content people watch online.":{"videos":[0,9],"music":[1,27],"tutorials":[2,46],"news":[3,56],"gaming":[4,87],"comedy":[5,122],"documentaries":[6,137]},"Name something that makes a good profile picture.":{"smile":[0,9],"good lighting":[1,27],"clear face":[2,46],"pet":[3,56],"art":[4,87],"portrait":[5,122]},"Name a reason someone might start a group chat.":{"friends":[0,9],"party":[1,27],"work":[2,46],"school":[3,56],"planning trip":[4,87],"gaming":[5,122]},"Name a thing people do to save money.":{"budget":[0,9],"coupons":[1,27],"save money":[2,46],"buy second hand":[3,56],"meal prep":[4,87],"walk":[5,122]},"Name something that is worth spending extra money on.":{"shoes":[0,9],"mattress":[1,27],"food":[2,46],"computer":[3,56],"health":[4,87],"tools":[5,122],"insulation":[6,137]},"Name something people might buy second-hand.":{"car":[0,9],"clothes":[1,27],"books":[2,46],"furniture":[3,56],"phone":[4,87],"bike":[5,122],"vinyl":[6,137]},"Name an item that is useful to keep in a car.":{"water":[0,9],"torch":[1,27],"first aid kit":[2,46],"spare tyre":[3,56],"jump leads":[4,87],"blanket":[5,122]},"Name something you might find in a supermarket aisle.":{"bread":[0,9],"milk":[1,27],"cereal":[2,46],"pasta":[3,56],"crisps":[4,87],"rice":[5,122],"spices":[6,137]},"Name something people buy but rarely use.":{"treadmill":[0,9],"exercise bike":[1,27],"juicer":[2,46],"waffle maker":[3,56],"fondue set":[4,87]},"Name something you would take to a festival.":{"tent":[0,9],"water":[1,27],"phone":[2,46],"wellies":[3,56],"raincoat":[4,87],"power bank":[5,122],"earplugs":[6,137]},"Name something you might see at a museum.":{"painting":[0,9],"fossil":[1,27],"statue":[2,46],"art":[3,56],"coins":[4,87],"mummy":[5,122],"manuscript":[6,137]},"Name an object that could tell a story about the past.":{"photo":[0,9],"letter":[1,27],"diary":[2,46],"coin":[3,56],"heirloom":[4,87],"artefact":[5,122]},"Name a historical person you would like to meet.":{"einstein":[0,9],"shakespeare":[1,27],"cleopatra":[2,46],"napoleon":[3,56],"leonardo da vinci":[4,87],"ada lovelace":[5,122]},"Name an ancient civilisation you find interesting.":{"egypt":[0,9],"rome":[1,27],"greece":[2,46],"maya":[3,56],"aztec":[4,87],"inca":[5,122],"sumer":[6,137]},"Name a famous structure people travel to see.":{"eiffel tower":[0,9],"big ben":[1,27],"colosseum":[2,46],"taj mahal":[3,56],"great wall of china":[4,87],"petra":[5,122]},"Name an invention you wish existed.":{"teleporter":[0,9],"time machine":[1,27],"hoverboard":[2,46],"universal translator":[3,56]},"Name something that would be useful on a deserted island.":{"water":[0,9],"knife":[1,27],"rope":[2,46],"fire starter":[3,56],"mirror":[4,87],"fishing rod":[5,122]},"Name something you would put in a time capsule.":{"photo":[0,9],"letter":[1,27],"coin":[2,46],"newspaper":[3,56],"usb stick":[4,87],"diary":[5,122]},"Name a question you would ask an alien.":{"where are you from":[0,9],"are we alone":[1,27],"how do you travel":[2,46],"what do you eat":[3,56]},"Name a superpower that could also cause problems.":{"invisibility":[0,9],"flight":[1,27],"telepathy":[2,46],"time travel":[3,56],"super strength":[4,87]},"Name something that would make life on Mars easier.":{"oxygen":[0,9],"water":[1,27],"greenhouse":[2,46],"spacesuit":[3,56],"solar panels":[4,87],"habitat":[5,122]},"Name a fictional creature you would not want to meet.":{"dragon":[0,9],"vampire":[1,27],"zombie":[2,46],"werewolf":[3,56],"kraken":[4,87],"basilisk":[5,122]},"Name something you would change about your town.":{"roads":[0,9],"parks":[1,27],"shops":[2,46],"transport":[3,56],"cleanliness":[4,87],"cycle lanes":[5,122]},"Name a rule you would introduce if you ran a school.":{"no bullying":[0,9],"more breaks":[1,27],"no homework":[2,46],"free lunch":[3,56]},"Name something that should exist but does not yet.":{"teleporter":[0,9],"time machine":[1,27],"universal cure":[2,46],"perpetual battery":[3,56]},"Name a simple thing that people often overcomplicate.":{"cooking":[0,9],"shopping":[1,27],"planning":[2,46],"communication":[3,56],"packing":[4,87]},"Name something you would do with an unexpected day off.":{"sleep":[0,9],"relax":[1,27],"game":[2,46],"walk":[3,56],"travel":[4,87],"visit friends":[5,122]},"Name a place you would go if money were no object.":{"maldives":[0,9],"japan":[1,27],"hawaii":[2,46],"new zealand":[3,56],"antarctica":[4,87],"space":[5,122]},"Name something you would save first in a fire (assuming people are safe).":{"photos":[0,9],"passport":[1,27],"phone":[2,46],"documents":[3,56],"heirloom":[4,87],"wedding ring":[5,122]},"Name a challenge you would like to try once.":{"marathon":[0,9],"skydiving":[1,27],"bungee jumping":[2,46],"climbing":[3,56],"triathlon":[4,87]},"Name something that can make a bad day better.":{"music":[0,9],"food":[1,27],"friend":[2,46],"hug":[3,56],"walk":[4,87],"comedy":[5,122]},"Name a sound that people find relaxing.":{"rain":[0,9],"waves":[1,27],"birds":[2,46],"wind":[3,56],"fireplace":[4,87],"white noise":[5,122]},"Name a smell that reminds people of a memory.":{"perfume":[0,9],"fresh bread":[1,27],"grass":[2,46],"coffee":[3,56],"rain":[4,87],"wood smoke":[5,122]},"Name something that is surprisingly difficult to choose.":{"food":[0,9],"clothes":[1,27],"film":[2,46],"career":[3,56],"baby name":[4,87],"house":[5,122]},"Name a thing people commonly misplace.":{"keys":[0,9],"phone":[1,27],"wallet":[2,46],"glasses":[3,56],"remote":[4,87],"earbuds":[5,122]},"Name something that is better when shared.":{"food":[0,9],"pizza":[1,27],"music":[2,46],"memories":[3,56],"success":[4,87],"knowledge":[5,122]},"Name something you would never lend to someone.":{"phone":[0,9],"car":[1,27],"money":[2,46],"toothbrush":[3,56],"passport":[4,87],"diary":[5,122]},"Name an object that has more than one use.":{"knife":[0,9],"phone":[1,27],"rope":[2,46],"scissors":[3,56],"duct tape":[4,87],"multitool":[5,122]},"Name something that gets better with age.":{"wine":[0,9],"cheese":[1,27],"whisky":[2,46],"friendship":[3,56],"wood":[4,87],"leather":[5,122]},"Name something that is harder than it looks.":{"cooking":[0,9],"driving":[1,27],"swimming":[2,46],"drawing":[3,56],"skating":[4,87],"juggling":[5,122]},"Name something you would put in a survival kit.":{"water":[0,9],"knife":[1,27],"torch":[2,46],"rope":[3,56],"first aid kit":[4,87],"compass":[5,122],"fire starter":[6,137]},"Name something you might find in a wizard's workshop.":{"wand":[0,9],"potion":[1,27],"spellbook":[2,46],"crystal ball":[3,56],"cauldron":[4,87],"enchanted quill":[5,122]},"Name an object that could be used as a makeshift tool.":{"coin":[0,9],"spoon":[1,27],"knife":[2,46],"rock":[3,56],"stick":[4,87],"credit card":[5,122]},"Name a mystery you would like to solve.":{"bermuda triangle":[0,9],"loch ness monster":[1,27],"missing treasure":[2,46],"alien life":[3,56]},"Name something that would make an ordinary day feel special.":{"gift":[0,9],"flowers":[1,27],"good news":[2,46],"meal":[3,56],"visit":[4,87],"surprise":[5,122]},"Name a song that could get people dancing.":{"dancing queen":[0,10],"uptown funk":[1,25],"billie jean":[2,40],"one more time":[3,60],"september":[4,85],"stay alive":[5,110],"around the world":[6,140],"blue monday":[7,175]},"Name a scientific question you would like answered.":{"is there alien life":[0,10],"what is dark matter":[1,25],"how did life begin":[2,40],"what happens inside a black hole":[3,60],"what is consciousness":[4,85],"can we travel through time":[5,110],"why does gravity exist":[6,140],"what is dark energy":[7,175]}};
const POINT_RANGES=[[5,19],[20,34],[35,49],[50,74],[75,99],[100,129],[130,159],[160,200]];
const canonical=a=>norm(a).replace(/\bcolor\b/g,"colour").replace(/\bgray\b/g,"grey").replace(/\byogurt\b/g,"yoghurt").replace(/\blasagna\b/g,"lasagne").replace(/\bcell phone\b/g,"phone").replace(/\bmobile phone\b/g,"phone").replace(/\bpotato chips\b/g,"crisps").replace(/\bcream brulee\b/g,"creme brulee").replace(/^(a|an|the) /,"").replace(/\b(soccer)\b/g,"football").replace(/\b(checkers)\b/g,"draughts").replace(/\b(flashlight)\b/g,"torch");
function editDistance(a,b){
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){let next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=next;}return prev[b.length];
}
for(const q of ["Name a famous structure people travel to see.","Name a famous landmark you would recognise from a photo."]){Object.assign(ANSWER_BANKS[q]||={},{"knife angel":[6,151],"angel of knives":[6,151],"the knife angel":[6,151],"angel of the north":[4,88],"atomium":[5,118],"the shard":[2,43],"sagrada familia":[3,65],"palace of the winds":[6,145],"petra":[4,90],"guggenheim bilbao":[5,115],"brutalist monument buzludzha":[7,175],"buzludzha monument":[7,175],"motherland calls":[5,122],"christ the redeemer":[2,44],"tower of pisa":[1,30],"leaning tower of pisa":[1,30],"lotus temple":[5,116],"falkirk wheel":[6,140],"kelpies":[5,120],"the kelpies":[5,120],"the monument to the great fire of london":[6,145],"casa batllo":[5,112],"palenque":[6,145],"great mosque of djenne":[6,155],"potala palace":[5,125],"sigiriya":[6,148]});}
function scoreAnswer(answer,players,question){
 const key=canonical(answer),words=key.split(" ");
 if(!key||!/[a-z]/.test(key)||words.length>12||/(.)\1{3,}/.test(key)||!/[aeiouy]/.test(key))return {...RARITY_TIERS[0],points:0,reason:"Empty or malformed answer"};
 const bank=Object.entries(ANSWER_BANKS[question]||{}).map(([a,v])=>[canonical(a),v]);
 function resolve(raw){
  const k=canonical(raw).replace(/^(some|my|to) /,"");
  const exact=bank.find(([a])=>a===k||a+"s"===k||a===k+"s"||a.replace(/ /g,"")===k.replace(/ /g,""));
  if(exact)return exact;
  if(k.length>=5){const candidates=bank.filter(([a])=>a.length>=5&&Math.abs(a.length-k.length)<=2).map(e=>[e,editDistance(e[0],k)]).filter(([e,d])=>d<= (k.length>=10?2:1)).sort((a,b)=>a[1]-b[1]);if(candidates.length&&(!candidates[1]||candidates[0][1]<candidates[1][1]))return candidates[0][0];}
  return null;
 }
 const match=resolve(answer),identity=x=>resolve(x)?.[0]||canonical(x);
 const duplicates=Math.max(0,players.filter(p=>identity(p.answer)===identity(answer)).length-1);
 const tier=match?Math.max(0,match[1][0]-duplicates*2):duplicates?0:1;
 const range=POINT_RANGES[tier];
 const points=match?(duplicates?Math.round(range[0]+(range[1]-range[0])*.2):match[1][1]):duplicates?5:25;
 return {...RARITY_TIERS[tier],points,reason:match?(duplicates?"Known answer · duplicate penalty":"Question-specific rarity estimate"):"Open answer · provisional points (relevance not automatically checked)"};
}
app.post("/api/admin/event",adminAuth,async(req,res)=>{
 const event=String(req.body.event||"");
 const adminSocket=[...io.sockets.sockets.values()].find(sock=>sock.userId===String(req.user.id));
 const room=adminSocket?[...rooms.values()].find(r=>r.players.some(p=>p.id===adminSocket.id)):null;
 if(!room)return res.status(409).json({error:"Join a game room first to trigger room events."});
 if(event==="rarest-answer"){
  if(!["playing","results"].includes(room.phase))return res.status(409).json({error:"Start a question first."});
  const ranked=room.players.filter(p=>p.answer).map(p=>({answer:p.answer,...scoreAnswer(p.answer,room.players,room.question)})).sort((a,b)=>b.points-a.points||b.answer.length-a.answer.length);
  const winner=ranked[0];
  if(!winner)return res.status(409).json({error:"No answers submitted for this question yet."});
  const payload={rarity:winner.name,answer:winner.answer,points:winner.points,adminTriggered:true,eyebrow:room.phase==="playing"?"BEST ANSWER SO FAR · PROVISIONAL":"BEST ANSWER THIS ROUND"};
  if(room.phase==="playing")adminSocket.emit("admin:rarity",payload);else io.to(room.code).emit("admin:rarity",payload);
  return res.json({ok:true,message:room.phase==="playing"?"Best submitted answer revealed privately. Scores may change.":"Best answer revealed to the room."});
 }
 const events={
  kraken:{type:"kraken",title:"THE KRAKEN HAS AWAKENED",subtitle:"Something enormous is moving beneath the surface...",icon:"🐙"},
  bubbles:{type:"bubbles",title:"BUBBLE STORM",subtitle:"The whole ocean is bubbling. Keep your eyes open.",icon:"🫧"},
  sonar:{type:"sonar",title:"SONAR PULSE",subtitle:"A mysterious signal has been detected in the deep.",icon:"📡"},
  treasure:{type:"treasure",title:"TREASURE DROP",subtitle:"A sunken treasure chest has been discovered. +150 coins!",icon:"💎"}
 };
 const payload=events[event];
 if(!payload)return res.status(400).json({error:"Choose a valid room event."});
 if(event==="treasure"){
  if(!pool)return res.status(503).json({error:"The account database is not configured."});
  const ids=[...new Set(room.players.map(p=>p.userId).filter(Boolean))];
  for(const id of ids)await pool.query("UPDATE krill_users SET coins=coins+150 WHERE id=$1",[id]);
 }
 io.to(room.code).emit("admin:event",payload);
 res.json({ok:true,message:payload.title});
});
const communityReady=dbReady.then(async()=>{if(pool)await pool.query("CREATE TABLE IF NOT EXISTS krill_answer_samples(question TEXT NOT NULL,answer TEXT NOT NULL,player_hash TEXT NOT NULL,PRIMARY KEY(question,answer,player_hash))");return !!pool;}).catch(e=>{console.warn("Community scoring unavailable:",e.message);return false;});
const conceptGroups=["phone|mobile|smartphone|mobile phone|cellphone","car|automobile","sofa|couch|settee","bike|bicycle","television|tv","fridge|refrigerator","torch|flashlight","crisps|potato chips","sweets|candy","lorry|truck","trainers|sneakers","football|soccer","film|movie","glasses|spectacles","earphones|earbuds","cooker|stove","aubergine|eggplant","courgette|zucchini","prawns|shrimp","chickpeas|garbanzo beans","coriander|cilantro","ice lolly|popsicle","rubbish|trash|garbage","holiday|vacation","maths|math","washing up|doing the dishes","walking|go for a walk","reading|read a book","sleep|sleeping","cooking|cook","gaming|play video games","swimming|swim","cycling|ride a bike","meditate|meditation","listen to music|listening to music","watch tv|watching tv","dog|domestic dog","cat|domestic cat","rabbit|bunny","tortoise|land turtle","piano|grand piano","guitar|acoustic guitar","drums|drum kit","chocolate cake|chocolate sponge cake","creme brulee|cream brulee","lasagne|lasagna"];
conceptGroups.push("knife angel|angel of knives|the knife angel|angel of knifes");
const concepts=new Map();for(const group of conceptGroups){const terms=group.split("|").map(canonical);for(const term of terms)concepts.set(term,terms[0]);}
function concept(a){const k=canonical(a).replace(/^(some|my|to) /,"");return concepts.get(k)||k;}
function localMatch(question,answer){
 const k=concept(answer);const bank=Object.entries(ANSWER_BANKS[question]||{});
 return bank.find(([a])=>concept(a)===k||concept(a)+"s"===k||concept(a)===k+"s");
}
async function judgeRound(question,players){
 const results=new Map();
 for(const p of players){if(!p.answer)continue;const match=localMatch(question,p.answer);if(match)results.set(canonical(p.answer),{identity:concept(match[0]),points:match[1][1],reason:"Local concept match"});}
 if(!await communityReady)return results;
 try{
 const known=[...new Set([...results.values()].map(x=>x.identity))];if(!known.length)return results;
 const query=await pool.query("SELECT answer,COUNT(*)::int AS n FROM krill_answer_samples WHERE question=$1 GROUP BY answer",[question]);
 const total=query.rows.reduce((n,x)=>n+x.n,0),counts=new Map(query.rows.map(x=>[x.answer,x.n]));
 if(total>=30)for(const j of results.values()){const n=counts.get(j.identity)||0;if(n<3)continue;const observed=Math.max(5,Math.min(200,Math.round(200*(1-Math.pow(n/total,.35)))));j.points=Math.round(j.points*.75+observed*.25);j.reason="Local concept match · community rarity adjustment";}
 for(const p of players){const j=results.get(canonical(p.answer));if(!j||!p.userId)continue;const hash=crypto.createHash("sha256").update("krill-community:"+p.userId).digest("hex");await pool.query("INSERT INTO krill_answer_samples(question,answer,player_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[question,j.identity,hash]);}
 }catch(e){console.warn("Community rarity fallback:",e.message);}
 return results;
}
function judgedScore(p,players,question,judgments){
 const j=judgments.get(canonical(p.answer));if(!j)return scoreAnswer(p.answer,players,question);
 const dup=players.filter(x=>(judgments.get(canonical(x.answer))?.identity||concept(x.answer))===j.identity).length-1;
 const original=POINT_RANGES.findIndex(([lo,hi])=>j.points>=lo&&j.points<=hi),tier=Math.max(0,original-Math.max(0,dup)*2);
 return {...RARITY_TIERS[tier],points:dup>0?POINT_RANGES[tier][0]:j.points,reason:j.reason+(dup>0?" · duplicate penalty":"")};
}
async function finishRound(room) {
  if (!room || room.phase !== "playing") return;
  clearTimeout(room.timer);
  room.phase = "judging";
  emitRoom(room);
  const judgments=await Promise.race([judgeRound(room.question,room.players).catch(()=>new Map()),new Promise(resolve=>setTimeout(()=>resolve(new Map()),2500))]);
  if(rooms.get(room.code)!==room||room.phase!=="judging")return;
  room.phase = "results";
  for (const p of room.players) {
    const rarity = judgedScore(p,room.players,room.question,judgments);
    p.rarity = rarity.name; p.scoreReason=rarity.reason; p.odds=rarity.points>0?Math.round(Math.pow(10,rarity.points/40)):null;
    p.streak = rarity.points>=35 ? (p.streak||0)+1 : 0;
    p.bonus = rarity.points ? (room.modifier==="double"?rarity.points:room.modifier==="unique"&&room.players.filter(x=>norm(x.answer)===norm(p.answer)).length===1?25:0)+Math.min(30,Math.max(0,p.streak-1)*10):0;
    p.roundPoints = rarity.points+p.bonus;
    p.score += p.roundPoints;
    p.history = p.history || [];
    p.history.push({ question: room.question, answer: p.answer || "No answer", rarity: p.rarity, odds:p.odds, points: p.roundPoints });
  }
  emitRoom(room);
}

async function persistMatch(room){
 if(!pool||room.statsSaved)return;room.statsSaved=true;
 const high=Math.max(...room.players.map(p=>p.score));
 for(const p of room.players){if(!p.userId)continue;const won=!room.solo&&high>0&&p.score===high;const counts={};for(const h of p.history||[])if(h.points>0)counts[h.rarity]=(counts[h.rarity]||0)+1;
 try{
 const opponents=room.players.filter(x=>x.userId&&x.userId!==p.userId);
 const ratingDelta=room.mode==="ranked"&&opponents.length?Math.round(24*opponents.reduce((n,x)=>n+(p.score>x.score?1:p.score===x.score?0:-1),0)/opponents.length):0;
 await pool.query("UPDATE krill_users SET games=games+1,wins=wins+$1,coins=coins+$2+CASE WHEN week_key<>$4 THEN 0 WHEN weekly_games=4 THEN 250 ELSE 0 END,rating=GREATEST(0,rating+$5),weekly_games=CASE WHEN week_key=$4 THEN weekly_games+1 ELSE 1 END,week_key=$4 WHERE id=$3",[won?1:0,won?100:0,p.userId,weekKey(),ratingDelta]);
 for(const x of new Map(opponents.map(x=>[x.userId,x])).values())await pool.query("INSERT INTO krill_rivals(user_id,rival_id,games,wins) VALUES($1,$2,1,$3) ON CONFLICT(user_id,rival_id) DO UPDATE SET games=krill_rivals.games+1,wins=krill_rivals.wins+EXCLUDED.wins",[p.userId,x.userId,p.score>x.score?1:0]);
  for(const [rarity,count] of Object.entries(counts))await pool.query("UPDATE krill_users SET rarities=jsonb_set(rarities,ARRAY[$1],to_jsonb(COALESCE((rarities->>$1)::int,0)+$2),true) WHERE id=$3",[rarity,count,p.userId]);
 }catch(e){console.error("Could not save player progression:",e);}}
}

function startRound(room) {
  room.roundIndex++;
  if (room.roundIndex >= room.totalRounds) {
    room.phase = "finished";
    room.question = "Dive complete!";
    room.endsAt = null;
    room.saving=true;
    persistMatch(room).finally(()=>{room.saving=false;emitRoom(room);});
    return;
  }
  room.phase = "playing";
  room.votes={};
  room.modifier = room.mode==="party"&&room.roundIndex%4===1?"speed":room.roundIndex===room.totalRounds-1&&room.totalRounds>1?"double":room.roundIndex%3===2?"unique":"classic";
  room.question = room.questionDeck[room.roundIndex];
  const duration=room.modifier==="speed"?Math.min(15,room.roundDurationSeconds):room.roundDurationSeconds;
  room.endsAt = Date.now() + duration * 1000;
  room.players.forEach(p => { p.answer = ""; p.roundPoints = 0; });
  emitRoom(room);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => finishRound(room), duration * 1000);
}
io.use(async(socket,next)=>{try{await dbReady;const t=socket.handshake.auth?.token;if(t&&pool){const r=await pool.query("SELECT id,username FROM krill_users WHERE id=(SELECT user_id FROM krill_sessions WHERE token_hash=$1 AND expires_at>NOW())",[tokenHash(t)]);if(r.rowCount){socket.userId=String(r.rows[0].id);socket.username=r.rows[0].username;}}next();}catch(e){next(e);}});
io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, cb = () => {}) => {
    const playerName = socket.username || clean(name, 18) || "Player";
    const roomCode = code();
    const player = { resumeKey:crypto.randomBytes(24).toString("hex"), id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    const room = {
      code: roomCode, hostId: socket.id, players: [player], phase: "lobby",
      roundIndex: -1, question: "", endsAt: null,
      totalRounds: DEFAULT_ROUNDS, roundDurationSeconds: DEFAULT_ROUND_SECONDS,
      questionDeck: shuffle([...QUESTIONS]).slice(0, DEFAULT_ROUNDS), timer: null, solo: false
    };
    rooms.set(roomCode, room);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, resumeKey:player.resumeKey, state: publicRoom(room) });
    emitRoom(room);
  });


  socket.on("solo:create", ({ name, totalRounds, roundDurationSeconds, daily } = {}, cb = () => {}) => {
    const playerName = socket.username || clean(name, 18) || "Player";
    const rounds = daily ? 5 : Math.max(1, Math.min(50, Math.floor(Number(totalRounds) || DEFAULT_ROUNDS)));
    const seconds = daily ? 45 : Math.max(15, Math.min(180, Math.floor(Number(roundDurationSeconds) || DEFAULT_ROUND_SECONDS)));
    const roomCode = code();
    const player = { resumeKey:crypto.randomBytes(24).toString("hex"), id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    const room = { code: roomCode, hostId: socket.id, players: [player], phase: "lobby", roundIndex: -1, question: "", endsAt: null,
      totalRounds: rounds, roundDurationSeconds: seconds, questionDeck: shuffle([...QUESTIONS]).slice(0, rounds), timer: null, solo: true };
    room.daily=!!daily; rooms.set(roomCode, room); socket.join(roomCode);
    cb({ ok: true, code: roomCode, resumeKey:player.resumeKey, state: publicRoom(room) }); emitRoom(room);
  });
  socket.on("room:join", ({ code: rawCode, name, resumeKey } = {}, cb = () => {}) => {
    const roomCode = clean(rawCode, 6).toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) return cb({ ok: false, error: "Room not found. Check the code and try again." });
    const returning=room.players.find(p=>(socket.userId&&p.userId===socket.userId)||(typeof resumeKey==="string"&&resumeKey.length===48&&p.resumeKey===resumeKey&&(!p.userId||p.userId===socket.userId)));
    if(returning){const old=returning.id;if(old!==socket.id&&io.sockets.sockets.has(old)&&!returning.offline)return cb({ok:false,error:"Player already connected."});clearTimeout(returning.leaveTimer);returning.id=socket.id;returning.offline=false;if(room.hostId===old)room.hostId=socket.id;for(const [id,v] of Object.entries(room.votes||{})){room.votes[id]=v.map(x=>x===old?socket.id:x);if(id===old){room.votes[socket.id]=room.votes[id];delete room.votes[id];}}socket.join(roomCode);cb({ok:true,code:roomCode,resumeKey:returning.resumeKey,state:publicRoom(room)});emitRoom(room);return;}
    if (room.phase !== "lobby") return cb({ ok: false, error: "This game has already started. Rejoin using your original account or device." });
    if (room.players.length >= MAX_PLAYERS) return cb({ ok: false, error: "This room is full (8 players maximum)." });
    const playerName = socket.username || clean(name, 18) || "Player";
    if (room.players.some(p => p.name.toLocaleLowerCase() === playerName.toLocaleLowerCase())) {
      return cb({ ok: false, error: "That username is already taken in this room. Choose another." });
    }
    const player = { resumeKey:crypto.randomBytes(24).toString("hex"), id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    room.players.push(player);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, resumeKey:player.resumeKey, state: publicRoom(room) });
    emitRoom(room);
  });

  socket.on("room:settings", ({ code: roomCode, totalRounds, roundDurationSeconds, mode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can change settings." });
    if (room.phase !== "lobby" || room.daily) return cb?.({ ok: false, error: "Settings are locked for this challenge." });
    const rounds=Number(totalRounds), seconds=Number(roundDurationSeconds);
    if (!Number.isInteger(rounds)||rounds<MIN_ROUNDS||rounds>MAX_ROUNDS||!Number.isInteger(seconds)||seconds<MIN_ROUND_SECONDS||seconds>MAX_ROUND_SECONDS) return cb?.({ok:false,error:"Choose 1–50 questions and 15–180 seconds per question."});
    room.mode=["classic","party","ranked"].includes(mode)?mode:"classic"; room.totalRounds=rounds; room.roundDurationSeconds=seconds; room.questionDeck=shuffle([...QUESTIONS]).slice(0,rounds);
    cb?.({ok:true}); emitRoom(room);
  });

  socket.on("game:start", ({ code: roomCode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can start." });
    if (room.saving || !["lobby","finished"].includes(room.phase) || (!room.solo && room.players.length < 2)) return cb?.({ ok: false, error: "You need at least 2 players in the lobby." });
    if(room.mode==="ranked"&&(room.solo||room.players.some(p=>!p.userId)||new Set(room.players.map(p=>p.userId)).size!==room.players.length))return cb?.({ok:false,error:"Ranked requires distinct signed-in players."});
    room.roundIndex = -1;
    room.statsSaved = false;
    room.matchId=(room.matchId||0)+1;
    room.questionDeck = room.daily ? [...QUESTIONS].sort((a,b)=>crypto.createHash("sha256").update(new Date().toISOString().slice(0,10)+a).digest("hex").localeCompare(crypto.createHash("sha256").update(new Date().toISOString().slice(0,10)+b).digest("hex"))).slice(0,room.totalRounds) : shuffle([...QUESTIONS]).slice(0, room.totalRounds);
    room.players.forEach(p => { p.score = 0; p.history = []; p.streak=0; p.bonus=0; });
    startRound(room);
    cb?.({ ok: true });
  });

  socket.on("answer:submit", ({ code: roomCode, answer } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room || room.phase !== "playing") return cb?.({ ok: false, error: "This round is not accepting answers." });
    const player = room.players.find(p => p.id === socket.id);
    const value = clean(answer, 60);
    if (!player) return cb?.({ ok: false, error: "You are not in this room." });
    if (!norm(value) || !/[a-z]/i.test(norm(value))) return cb?.({ ok: false, error: "Type a meaningful answer first." });
    if (player.answer) return cb?.({ ok: false, error: "Your answer is locked in." });
    player.answer = value;
    cb?.({ ok: true });
    emitRoom(room);
    if (room.solo || room.players.every(p => p.answer)) finishRound(room);
  });

  socket.on("answer:challenge",({code:roomCode,target}={},cb=()=>{})=>{
    const room=rooms.get(clean(roomCode,6).toUpperCase());
    if(!room||room.phase!=="results"||!room.players.some(p=>p.id===socket.id)||target===socket.id||!room.players.some(p=>p.id===target&&p.answer))return cb({ok:false,error:"Challenge unavailable."});
    room.votes ||= {}; const voters=room.votes[target] ||= [];
    if(voters.includes(socket.id))return cb({ok:false,error:"Already challenged."});
    voters.push(socket.id);emitRoom(room);cb({ok:true});
  });
  socket.on("game:next", ({ code: roomCode } = {}, cb = () => {}) => {
    const room = rooms.get(clean(roomCode, 6).toUpperCase());
    if (!room) return cb?.({ ok: false, error: "Room not found." });
    if (room.hostId !== socket.id) return cb?.({ ok: false, error: "Only the host can continue." });
    if (room.phase !== "results") return cb?.({ ok: false, error: "The round has not finished." });
    for(const p of room.players){const votes=(room.votes?.[p.id]||[]).filter(id=>room.players.some(x=>x.id===id)).length;if(room.players.length>=3&&votes>(room.players.length-1)/2&&p.roundPoints>0){p.score-=p.roundPoints;p.roundPoints=0;p.streak=0;const h=p.history[p.history.length-1];if(h){h.points=0;h.rarity="Common";h.challenged=true;}}}
    clearTimeout(room.timer);
    startRound(room);
    cb?.({ ok: true });
  });

  socket.on("room:leave",({code}={},cb=()=>{})=>{const room=rooms.get(clean(code,6).toUpperCase());if(room){const i=room.players.findIndex(p=>p.id===socket.id);if(i>=0){const p=room.players[i];clearTimeout(p.leaveTimer);room.players.splice(i,1);socket.leave(room.code);if(!room.players.length){clearTimeout(room.timer);rooms.delete(room.code);}else{if(room.hostId===socket.id)room.hostId=room.players.find(x=>!x.offline)?.id||room.players[0].id;emitRoom(room);}}}cb({ok:true});});
  socket.on("disconnect", () => {
    for (const [roomCode, room] of rooms) {
      const index = room.players.findIndex(p => p.id === socket.id);
      if (index === -1) continue;
      const p=room.players[index];p.offline=true;
      if(room.hostId===socket.id){const next=room.players.find(x=>!x.offline);if(next)room.hostId=next.id;}
      p.leaveTimer=setTimeout(()=>{if(!p.offline)return;const i=room.players.indexOf(p);if(i>=0)room.players.splice(i,1);if(!room.players.length){clearTimeout(room.timer);rooms.delete(roomCode);}else{if(room.hostId===p.id)room.hostId=room.players.find(x=>!x.offline)?.id||room.players[0].id;emitRoom(room);}},10*60*1000);
      emitRoom(room);
    }
  });
});

server.listen(PORT, () => console.log(`Krillion Evolved is running on port ${PORT}`));
