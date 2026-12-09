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

## Important limitations
- Rooms are stored in server memory. A server restart or redeploy ends active rooms.
- This first version scores rarity within the private room, not using Krillion's original global answer dataset.
- No accounts or persistent stats are stored.
- Render's free-plan availability and sleep behaviour can change. A sleeping service may take a little time to wake up.
