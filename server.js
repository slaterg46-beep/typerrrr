const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const INDEX_PATH = path.join(__dirname, "index.html");
const CSV_PATH = path.join(__dirname, "cleaned_file.csv");

let indexHtml = "";
try {
  indexHtml = fs.readFileSync(INDEX_PATH, "utf8");
} catch (error) {
  console.error("Missing index.html. Make sure it exists next to server.js");
  process.exit(1);
}

const server = http.createServer((req, res) => {
  if (req.url === "/" || req.url === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(indexHtml);
    return;
  }

  if (req.url === "/cleaned_file.csv") {
    if (!fs.existsSync(CSV_PATH)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Missing cleaned_file.csv");
      return;
    }
    const csv = fs.readFileSync(CSV_PATH, "utf8");
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8" });
    res.end(csv);
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

const wss = new WebSocketServer({ server });
const rooms = new Map();

function randomId() {
  return Math.random().toString(36).slice(2, 10);
}

function randomRoomCode() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += letters[Math.floor(Math.random() * letters.length)];
  }
  if (rooms.has(code)) {
    return randomRoomCode();
  }
  return code;
}

function broadcast(room, payload) {
  const data = JSON.stringify(payload);
  room.players.forEach((player) => {
    if (player.ws.readyState === 1) {
      player.ws.send(data);
    }
  });
}

function roomState(room) {
  return {
    type: "room_state",
    room: room.code,
    hostId: room.hostId,
    started: room.started,
    startTime: room.startTime,
    seed: room.seed,
    wordCount: room.wordCount,
    mode: room.mode,
    endTime: room.endTime,
    players: Array.from(room.players.values()).map((player) => ({
      id: player.id,
      name: player.name,
      progress: player.progress,
      wpm: player.wpm,
      accuracy: player.accuracy,
      finished: player.finished,
      finishedAt: player.finishedAt,
      status: player.status
    }))
  };
}

wss.on("connection", (ws) => {
  const clientId = randomId();
  let currentRoom = null;

  ws.on("message", (raw) => {
    let msg = null;
    try {
      msg = JSON.parse(raw.toString());
    } catch (error) {
      ws.send(JSON.stringify({ type: "error", message: "Invalid message format" }));
      return;
    }

    if (msg.type === "create") {
      const code = randomRoomCode();
      const room = {
        code,
        hostId: clientId,
        players: new Map(),
        started: false,
        startTime: null,
        seed: null,
        wordCount: null,
        mode: msg.mode === "word_lock" ? "word_lock" : "normal",
        endTime: null,
        endTimeout: null
      };

      const player = {
        id: clientId,
        name: msg.name || "Player",
        ws,
        progress: 0,
        wpm: 0,
        accuracy: 100,
        finished: false,
        finishedAt: null,
        status: "lobby"
      };

      room.players.set(clientId, player);
      rooms.set(code, room);
      currentRoom = room;

      ws.send(
        JSON.stringify({
          type: "created",
          room: code,
          playerId: clientId,
          host: true
        })
      );

      broadcast(room, roomState(room));
      return;
    }

    if (msg.type === "join") {
      const room = rooms.get(msg.room);
      if (!room) {
        ws.send(JSON.stringify({ type: "error", message: "Room not found" }));
        return;
      }

      const player = {
        id: clientId,
        name: msg.name || "Player",
        ws,
        progress: 0,
        wpm: 0,
        accuracy: 100,
        finished: false,
        finishedAt: null,
        status: "lobby"
      };

      room.players.set(clientId, player);
      currentRoom = room;

      ws.send(
        JSON.stringify({
          type: "joined",
          room: room.code,
          playerId: clientId,
          host: room.hostId === clientId
        })
      );

      broadcast(room, roomState(room));
      return;
    }

    if (msg.type === "race_end") {
      if (currentRoom.hostId !== clientId) {
        return;
      }
      broadcast(currentRoom, { type: "race_end", endTime: currentRoom.endTime });
    }

    if (!currentRoom) {
      ws.send(JSON.stringify({ type: "error", message: "Join a room first" }));
      return;
    }

    if (msg.type === "start") {
      if (currentRoom.hostId !== clientId) {
        ws.send(JSON.stringify({ type: "error", message: "Only host can start" }));
        return;
      }
      if (currentRoom.started) {
        return;
      }

      currentRoom.started = true;
      currentRoom.seed = Math.floor(Math.random() * 1e9);
      currentRoom.wordCount = 40 + Math.floor(Math.random() * 16);
      currentRoom.startTime = Date.now() + 3000;
      const averageCharsPerWord = 6;
      const targetWpm = 45;
      const totalChars = currentRoom.wordCount * averageCharsPerWord;
      const expectedSeconds = Math.round((totalChars / 5 / targetWpm) * 60);
      const durationSeconds = Math.max(30, Math.min(120, expectedSeconds));
      currentRoom.endTime = currentRoom.startTime + durationSeconds * 1000;
      if (currentRoom.endTimeout) {
        clearTimeout(currentRoom.endTimeout);
      }
      currentRoom.endTimeout = setTimeout(() => {
        broadcast(currentRoom, { type: "race_end", endTime: currentRoom.endTime });
        currentRoom.started = false;
      }, currentRoom.endTime - Date.now());

      currentRoom.players.forEach((player) => {
        player.progress = 0;
        player.wpm = 0;
        player.accuracy = 100;
        player.finished = false;
        player.finishedAt = null;
        player.status = "racing";
      });

      broadcast(currentRoom, {
        type: "start",
        startTime: currentRoom.startTime,
        seed: currentRoom.seed,
        wordCount: currentRoom.wordCount,
        mode: currentRoom.mode,
        endTime: currentRoom.endTime
      });
      broadcast(currentRoom, roomState(currentRoom));
      return;
    }

    if (msg.type === "progress") {
      const player = currentRoom.players.get(clientId);
      if (!player) {
        return;
      }

      player.progress = Math.max(0, Math.min(1, msg.progress || 0));
      player.wpm = Math.max(0, msg.wpm || 0);
      player.accuracy = Math.max(0, Math.min(100, msg.accuracy || 0));
      if (msg.finished && !player.finished) {
        player.finished = true;
        player.finishedAt = Date.now();
        player.status = "finished";
      }

      broadcast(currentRoom, {
        type: "progress",
        playerId: player.id,
        progress: player.progress,
        wpm: player.wpm,
        accuracy: player.accuracy,
        finished: player.finished,
        finishedAt: player.finishedAt
      });

      if (player.finished) {
        broadcast(currentRoom, roomState(currentRoom));
      }
    }
  });

  ws.on("close", () => {
    if (!currentRoom) {
      return;
    }
    const room = currentRoom;
    room.players.delete(clientId);
    if (room.players.size === 0) {
      rooms.delete(room.code);
      return;
    }

    if (room.hostId === clientId) {
      const nextHost = room.players.values().next().value;
      if (nextHost) {
        room.hostId = nextHost.id;
      }
    }

    broadcast(room, roomState(room));
  });
});

server.listen(PORT, () => {
  console.log(`Darija Racer running on http://localhost:${PORT}`);
});
