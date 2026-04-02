# Darija Racer - Run & Deploy Guide

## Local Run (Recommended)
1. Install Node.js 20+.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open in a browser:
   ```
   http://localhost:3000
   ```
5. Create a room and share the code in the lobby.

## Share on the Same Wi-Fi (LAN)
1. Find your local IP address (e.g., 192.168.1.25).
2. Run the server (`npm start`).
3. Share the URL:
   ```
   http://<YOUR_IP>:3000
   ```
4. Friends on the same network can join. Use room codes.
5. Optional direct link:
   ```
   http://<YOUR_IP>:3000/?room=ABCD
   ```

## Play Online with Friends (Public)
For online play, you need a public server that supports WebSockets.

Option A: VPS (recommended)
- Copy `server.js`, `index.html`, `package.json`, and `cleaned_file.csv` to your server.
- Run `npm install` and `npm start`.
- Open firewall port 3000 or set `PORT` environment variable.

Option B: Render / Railway / Fly
- Create a new Node service.
- Set the start command to `npm start`.
- Ensure WebSockets are enabled.
- Upload `cleaned_file.csv` alongside the server.

## Room Links
You can share a direct link that pre-fills the room code:
```
https://yourdomain.com/?room=ABCD
```

## How to Play Together
1. One player creates a room and shares the room code or link.
2. Everyone joins with a display name.
3. The host presses Start race.
4. After finishing, players can keep watching until the race timer ends.

## Notes
- All rooms are in-memory; restarting the server clears them.
- No accounts or persistence by design.
