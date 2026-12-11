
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
      id: p.id, name: p.name, score: p.score, streak: p.streak||0, bonus: room.phase==="results"?(p.bonus||0):0,
      submitted: !!p.answer, answer: room.phase === "results" ? p.answer : undefined,
      roundPoints: room.phase === "results" ? (p.roundPoints || 0) : undefined,
      scoreReason:room.phase==="results"?p.scoreReason:undefined,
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
const ANSWER_BANKS={"Name a flavour of ice cream.":{"vanilla":[0,9],"chocolate":[1,24],"strawberry":[2,39],"mint chocolate chip":[3,57],"cookie dough":[4,82],"pistachio":[5,109],"black sesame":[6,139],"ube":[7,172],"vanilla bean":[0,16],"dark chocolate":[1,31],"raspberry ripple":[2,46],"salted caramel":[3,69],"rocky road":[4,94],"hazelnut":[5,123],"matcha":[6,153],"saffron":[7,192]},"Name a musical instrument you would recognise by its sound.":{"guitar":[0,9],"piano":[1,24],"drums":[2,39],"violin":[3,57],"saxophone":[4,82],"harp":[5,109],"theremin":[6,139],"nyckelharpa":[7,172],"acoustic guitar":[0,16],"keyboard":[1,31],"tambourine":[2,46],"trumpet":[3,69],"accordion":[4,94],"sitar":[5,123],"didgeridoo":[6,153],"glass harmonica":[7,192]},"Name an animal that moves very slowly.":{"sloth":[0,9],"snail":[1,24],"tortoise":[2,39],"slug":[3,57],"starfish":[4,82],"sea cucumber":[5,109],"slow loris":[6,139],"three toed sloth":[7,172]},"Name an animal that is active at night.":{"owl":[0,9],"bat":[1,24],"fox":[2,39],"hedgehog":[3,57],"badger":[4,82],"raccoon":[5,109],"aardvark":[6,139],"aye aye":[7,172]},"Name a source of renewable energy.":{"solar":[0,9],"wind":[1,24],"hydroelectric":[2,39],"geothermal":[3,57],"biomass":[4,82],"tidal":[5,109],"wave energy":[6,139],"osmotic power":[7,172]},"Name a fruit you could add to a smoothie.":{"banana":[0,9],"strawberry":[1,24],"apple":[2,39],"mango":[3,57],"blueberry":[4,82],"passion fruit":[5,109],"guava":[6,139],"cherimoya":[7,172],"orange":[0,16],"raspberry":[1,31],"pear":[2,46],"peach":[3,69],"kiwi":[4,94],"papaya":[5,123],"dragon fruit":[6,153],"soursop":[7,192]},"Name a topping you might put on a pizza.":{"cheese":[0,9],"pepperoni":[1,24],"mushrooms":[2,39],"ham":[3,57],"pineapple":[4,82],"anchovies":[5,109],"artichoke":[6,139],"nduja":[7,172],"mozzarella":[0,16],"salami":[1,31],"red onion":[2,46],"sweetcorn":[3,69],"jalapeno":[4,94],"capers":[5,123],"fig":[6,153],"soppressata":[7,192]},"Name a flower people often give as a gift.":{"rose":[0,9],"tulip":[1,24],"lily":[2,39],"daisy":[3,57],"sunflower":[4,82],"orchid":[5,109],"ranunculus":[6,139],"lisianthus":[7,172]},"Name something you might see in the night sky.":{"moon":[0,9],"stars":[1,24],"clouds":[2,39],"planet":[3,57],"meteor":[4,82],"satellite":[5,109],"aurora":[6,139],"zodiacal light":[7,172]},"Name a tool you might use to fix something at home.":{"hammer":[0,9],"screwdriver":[1,24],"spanner":[2,39],"pliers":[3,57],"drill":[4,82],"allen key":[5,109],"multimeter":[6,139],"tap wrench":[7,172]},"Name a country you would like to visit.":{"france":[0,9],"spain":[1,24],"italy":[2,39],"japan":[3,57],"canada":[4,82],"iceland":[5,109],"bhutan":[6,139],"kiribati":[7,172],"united states":[0,16],"greece":[1,31],"portugal":[2,46],"south korea":[3,69],"new zealand":[4,94],"slovenia":[5,123],"mongolia":[6,153],"tuvalu":[7,192]},"Name a city known for its food.":{"paris":[0,9],"rome":[1,24],"new york":[2,39],"tokyo":[3,57],"naples":[4,82],"lyon":[5,109],"penang":[6,139],"san sebastian":[7,172]},"Name an animal you might see on a safari.":{"lion":[0,9],"elephant":[1,24],"giraffe":[2,39],"zebra":[3,57],"rhino":[4,82],"cheetah":[5,109],"kudu":[6,139],"pangolin":[7,172],"wildebeest":[0,16],"buffalo":[1,31],"hippo":[2,46],"hyena":[3,69],"meerkat":[4,94],"warthog":[5,123],"oryx":[6,153],"aardwolf":[7,192]},"Name a tree you might see in a park.":{"oak":[0,9],"maple":[1,24],"birch":[2,39],"willow":[3,57],"pine":[4,82],"sycamore":[5,109],"ginkgo":[6,139],"dawn redwood":[7,172]},"Name a sport that is exciting to watch.":{"football":[0,9],"basketball":[1,24],"tennis":[2,39],"rugby":[3,57],"cricket":[4,82],"boxing":[5,109],"fencing":[6,139],"sepaktakraw":[7,172]},"Name a board game you might play with family.":{"monopoly":[0,9],"chess":[1,24],"scrabble":[2,39],"cluedo":[3,57],"checkers":[4,82],"catan":[5,109],"azul":[6,139],"tak":[7,172]},"Name a food you could eat for breakfast.":{"toast":[0,9],"cereal":[1,24],"eggs":[2,39],"porridge":[3,57],"pancakes":[4,82],"bagel":[5,109],"shakshuka":[6,139],"congee":[7,172],"cornflakes":[0,16],"fried eggs":[1,31],"muesli":[2,46],"waffles":[3,69],"croissant":[4,94],"breakfast burrito":[5,123],"idli":[6,153],"ful medames":[7,192]},"Name a popular takeaway meal.":{"pizza":[0,9],"burger":[1,24],"fish and chips":[2,39],"curry":[3,57],"kebab":[4,82],"chow mein":[5,109],"burrito":[6,139],"bibimbap":[7,172]},"Name something people put on toast.":{"butter":[0,9],"jam":[1,24],"cheese":[2,39],"beans":[3,57],"peanut butter":[4,82],"avocado":[5,109],"marmite":[6,139],"tahini":[7,172]},"Name an instrument you might find in an orchestra.":{"violin":[0,9],"cello":[1,24],"flute":[2,39],"trumpet":[3,57],"clarinet":[4,82],"oboe":[5,109],"bassoon":[6,139],"contrabassoon":[7,172]},"Name an animal that lives both on land and in water.":{"frog":[0,9],"crocodile":[1,24],"turtle":[2,39],"hippo":[3,57],"otter":[4,82],"salamander":[5,109],"newt":[6,139],"mudskipper":[7,172]},"Name a houseplant people often grow indoors.":{"cactus":[0,9],"aloe vera":[1,24],"fern":[2,39],"spider plant":[3,57],"peace lily":[4,82],"monstera":[5,109],"calathea":[6,139],"hoya":[7,172]},"Name something that can be recycled.":{"paper":[0,9],"plastic bottle":[1,24],"glass":[2,39],"cardboard":[3,57],"aluminium can":[4,82],"steel":[5,109],"cork":[6,139],"textiles":[7,172]},"Name a material used to make everyday objects.":{"plastic":[0,9],"wood":[1,24],"metal":[2,39],"glass":[3,57],"paper":[4,82],"rubber":[5,109],"silicone":[6,139],"bamboo":[7,172]},"Name a sauce or condiment people keep in the fridge.":{"ketchup":[0,9],"mayonnaise":[1,24],"mustard":[2,39],"barbecue sauce":[3,57],"soy sauce":[4,82],"sriracha":[5,109],"harissa":[6,139],"gochujang":[7,172]},"Name a drink you might order in a café.":{"coffee":[0,9],"tea":[1,24],"latte":[2,39],"cappuccino":[3,57],"hot chocolate":[4,82],"matcha":[5,109],"chai":[6,139],"cortado":[7,172],"espresso":[0,16],"iced coffee":[1,31],"americano":[2,46],"mocha":[3,69],"flat white":[4,94],"rooibos":[5,123],"macchiato":[6,153],"affogato":[7,192]},"Name something that gives off light.":{"sun":[0,9],"lamp":[1,24],"torch":[2,39],"candle":[3,57],"fire":[4,82],"firefly":[5,109],"glow stick":[6,139],"bioluminescent plankton":[7,172]},"Name something that can float on water.":{"boat":[0,9],"wood":[1,24],"leaf":[2,39],"ball":[3,57],"cork":[4,82],"ice":[5,109],"pumice":[6,139],"water strider":[7,172]},"Name a famous landmark you would recognise from a photo.":{"eiffel tower":[0,9],"big ben":[1,24],"statue of liberty":[2,39],"pyramids":[3,57],"taj mahal":[4,82],"colosseum":[5,109],"petra":[6,139],"moai":[7,172]},"Name an animal that is known for being clever.":{"dolphin":[0,9],"chimpanzee":[1,24],"dog":[2,39],"elephant":[3,57],"crow":[4,82],"octopus":[5,109],"raven":[6,139],"kea":[7,172]}};
const POINT_RANGES=[[5,19],[20,34],[35,49],[50,74],[75,99],[100,129],[130,159],[160,200]];
const canonical=a=>norm(a).replace(/^(a|an|the) /,"").replace(/\b(soccer)\b/g,"football").replace(/\b(checkers)\b/g,"draughts").replace(/\b(flashlight)\b/g,"torch");
function scoreAnswer(answer,players,question){
 const key=canonical(answer),words=key.split(" ");
 if(!key||!/[a-z]/.test(key)||words.length>7||new Set(words).size!==words.length||/(.)\1{3,}/.test(key)||!/[aeiouy]/.test(key))return {...RARITY_TIERS[0],points:0,reason:"Empty or malformed answer"};
 const bank=Object.entries(ANSWER_BANKS[question]||{});
 const match=bank.find(([a])=>canonical(a)===key||canonical(a)+"s"===key||canonical(a)===key+"s");
 const identity=x=>{const k=canonical(x);return bank.find(([a])=>canonical(a)===k||canonical(a)+"s"===k||canonical(a)===k+"s")?.[0]||k;};
 const duplicates=Math.max(0,players.filter(p=>identity(p.answer)===identity(answer)).length-1);
 const tier=match?Math.max(0,match[1][0]-duplicates*2):0;
 const range=POINT_RANGES[tier];
 const points=match?(duplicates?Math.max(range[0],Math.round(range[0]+(range[1]-range[0])*.2)):match[1][1]):duplicates?5:10;
 return {...RARITY_TIERS[tier],points,reason:match?(duplicates?"Known answer · duplicate penalty":"Curated rarity and uniqueness estimate"):"Unverified answer · conservative score"};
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
function finishRound(room) {
  if (!room || room.phase !== "playing") return;
  clearTimeout(room.timer);
  room.phase = "results";
  for (const p of room.players) {
    const rarity = scoreAnswer(p.answer, room.players,room.question);
    p.rarity = rarity.name; p.scoreReason=rarity.reason;
    p.streak = rarity.points>=35 ? (p.streak||0)+1 : 0;
    p.bonus = rarity.points ? (room.modifier==="double"?rarity.points:room.modifier==="unique"&&room.players.filter(x=>norm(x.answer)===norm(p.answer)).length===1?25:0)+Math.min(30,Math.max(0,p.streak-1)*10):0;
    p.roundPoints = rarity.points+p.bonus;
    p.score += p.roundPoints;
    p.history = p.history || [];
    p.history.push({ question: room.question, answer: p.answer || "No answer", rarity: p.rarity, points: p.roundPoints });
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
    const player = { id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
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


  socket.on("solo:create", ({ name, totalRounds, roundDurationSeconds, daily } = {}, cb = () => {}) => {
    const playerName = socket.username || clean(name, 18) || "Player";
    const rounds = daily ? 5 : Math.max(1, Math.min(50, Math.floor(Number(totalRounds) || DEFAULT_ROUNDS)));
    const seconds = daily ? 45 : Math.max(15, Math.min(180, Math.floor(Number(roundDurationSeconds) || DEFAULT_ROUND_SECONDS)));
    const roomCode = code();
    const player = { id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    const room = { code: roomCode, hostId: socket.id, players: [player], phase: "lobby", roundIndex: -1, question: "", endsAt: null,
      totalRounds: rounds, roundDurationSeconds: seconds, questionDeck: shuffle([...QUESTIONS]).slice(0, rounds), timer: null, solo: true };
    room.daily=!!daily; rooms.set(roomCode, room); socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) }); emitRoom(room);
  });
  socket.on("room:join", ({ code: rawCode, name } = {}, cb = () => {}) => {
    const roomCode = clean(rawCode, 6).toUpperCase();
    const room = rooms.get(roomCode);
    if (!room) return cb({ ok: false, error: "Room not found. Check the code and try again." });
    if (room.phase !== "lobby") return cb({ ok: false, error: "This game has already started." });
    if (room.players.length >= MAX_PLAYERS) return cb({ ok: false, error: "This room is full (8 players maximum)." });
    const playerName = socket.username || clean(name, 18) || "Player";
    if (room.players.some(p => p.name.toLocaleLowerCase() === playerName.toLocaleLowerCase())) {
      return cb({ ok: false, error: "That username is already taken in this room. Choose another." });
    }
    const player = { id: socket.id, userId: socket.userId || null, name: playerName, score: 0, answer: "", roundPoints: 0, history: [] };
    room.players.push(player);
    socket.join(roomCode);
    cb({ ok: true, code: roomCode, state: publicRoom(room) });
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

server.listen(PORT, () => console.log(`Krillion Evolved is running on port ${PORT}`));
