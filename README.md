# Krillion Friends Edition

A private-room, real-time word rarity game for 2–8 players. This is an independent fan-made game and is not affiliated with the original Krillion.

## iPad setup: publish the game without a computer

You can do the setup in Safari on your iPad. You will use GitHub to store the project and Render to run the multiplayer server.

### 1. Download and unzip
1. Download `krillion-friends-edition.zip` to your iPad.
2. Open the Files app, go to Downloads, and tap the ZIP file to extract it.
3. You should see a folder containing `server.js`, `package.json`, `README.md`, `.gitignore`, and a `public` folder containing `index.html`.

### 2. Upload the project to GitHub
1. In Safari, sign in to GitHub or create an account.
2. Create a new repository named `krillion-friends`.
3. Open the repository and choose **Add file → Upload files**.
4. In the iPad Files picker, select the project files and upload them. Make sure `server.js`, `package.json`, and the `public` folder are in the repository's top level. The `public` folder must contain `index.html`.
5. Commit the uploaded files.

If selecting a folder is awkward in Safari, upload the files in two batches: the root files first, then `public/index.html` while preserving the `public` folder path. GitHub's mobile interface may vary.

### 3. Deploy on Render
1. In Safari, open https://render.com and create/sign in to an account.
2. Choose **New → Web Service**.
3. Connect your GitHub account and select the `krillion-friends` repository.
4. Set the service details:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Choose an available plan and select **Deploy Web Service**.
6. When deployment finishes, open the `onrender.com` URL Render gives you.

### 4. Play with friends
1. Open the Render URL in Safari.
2. Create a room and share its six-character code.
3. Friends open the same website on their own phones, tablets, or computers and enter the code.

## Local development (computer required)
1. Install Node.js 18 or newer.
2. Run `npm install`, then `npm start`.
3. Open http://localhost:3000.

## How the game works
- 2–8 players, five rounds, 45 seconds per round.
- The host creates a private room and shares its code.
- Each player submits one answer per question.
- A unique answer within the room earns 100 points; matching answers share a lower score.
- The host advances between rounds. Highest total score wins.

## Accounts, stats and cosmetics

Player accounts use PostgreSQL. To enable them on Render:

1. In the Render dashboard, create a PostgreSQL database (choose a plan suitable for your needs).
2. Open the database details and copy its **Internal Database URL**. Keep it private.
3. Open the Krillion Friends Web Service → **Environment**.
4. Add an environment variable named `DATABASE_URL` and paste the database URL as its value.
5. Save changes and redeploy the web service.

The server creates its account and session tables automatically on first startup. Passwords are hashed before storage. Players can register or log in, and their wins, games, rarity counts, coins and owned cosmetics are saved across visits and devices.

- A multiplayer match winner earns 100 Krill Coins. Tied top scorers each receive the win reward.
- Solo practice tracks games and rarity finds but does not award a win bonus.
- Cosmetics include character colour styles, visual effects and accessories.
- Guest games still work, but guest progress is not saved to an account.
- Keep the database URL private. Never put it in the website code or commit it to GitHub.


## Owner-only admin panel

To enable the private Admin Control Centre:

1. Register your own normal player account in the game first.
2. In Render → your Krillion Friends Web Service → **Environment**, add:
   - Key: `ADMIN_USERNAME`
   - Value: your exact account username (not your password).
3. Save changes and redeploy.

Only the account whose username matches `ADMIN_USERNAME` can access the admin API and dashboard. Do not share your account credentials or set this variable to a username belonging to another player.

Admin controls include:
- Add or remove a player's Krill Coins.
- Grant or remove cosmetics.
- Trigger a rarity reveal on an online opponent's screen.
- Send custom Krill Buddy motivation to an online opponent. The message appears only on that opponent's screen.

Live rarity reveals and motivation messages require the target player to be logged in and online. Account and economy changes are saved in PostgreSQL.

## Important limitations
- Active rooms are stored in server memory. A server restart or redeploy ends active rooms.
- Account progress is stored in PostgreSQL and is not lost when the web service restarts.
- Rarity scoring is calculated within each private room, not using Krillion's original global answer dataset.
- Render database plan availability and pricing can change; check the current options in your dashboard.
