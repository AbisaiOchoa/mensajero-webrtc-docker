const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { WebSocket, WebSocketServer } = require("ws");

const SIGNALING_MESSAGE_TYPES = new Set(["offer", "answer", "ice-candidate"]);
const ROOM_CODE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const STATIC_FILES = new Map([
  ["/", { filename: "index.html", contentType: "text/html; charset=utf-8" }],
  ["/app.js", { filename: "app.js", contentType: "text/javascript; charset=utf-8" }],
  ["/styles.css", { filename: "styles.css", contentType: "text/css; charset=utf-8" }]
]);

function createSignalingServer() {
  const rooms = new Map();
  const websocketServer = new WebSocketServer({
    noServer: true,
    maxPayload: 16 * 1024
  });

  websocketServer.on("connection", (client) => {
    client.id = randomUUID();
    client.roomCode = null;

    client.on("message", (data) => {
      let message;
      try {
        message = JSON.parse(data.toString());
      } catch {
        sendError(client, "invalid_json", "El mensaje debe ser JSON valido.");
        return;
      }

      if (!message || typeof message !== "object" || Array.isArray(message)) {
        sendError(client, "invalid_message", "El mensaje debe ser un objeto JSON.");
        return;
      }

      if (message.type === "join") {
        joinRoom(client, message.room);
        return;
      }

      if (SIGNALING_MESSAGE_TYPES.has(message.type)) {
        relayMessage(client, message);
        return;
      }

      sendError(client, "unsupported_type", "Tipo de mensaje no soportado.");
    });

    client.on("close", () => leaveRoom(client));
  });

  const httpServer = http.createServer((request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");
    if (request.method === "GET" && requestUrl.pathname === "/health") {
      response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }

    const staticFile = STATIC_FILES.get(requestUrl.pathname);
    if (request.method === "GET" && staticFile) {
      fs.readFile(path.join(__dirname, "public", staticFile.filename), (error, content) => {
        if (error) {
          console.error(`No se pudo leer el archivo ${staticFile.filename}:`, error);
          response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
          response.end("No se pudo cargar la aplicacion.");
          return;
        }

        response.writeHead(200, {
          "content-type": staticFile.contentType,
          "x-content-type-options": "nosniff"
        });
        response.end(content);
      });
      return;
    }

    response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "not_found" }));
  });

  httpServer.on("upgrade", (request, socket, head) => {
    let pathname;
    try {
      pathname = new URL(request.url, "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== "/signal") {
      socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }

    websocketServer.handleUpgrade(request, socket, head, (client) => {
      websocketServer.emit("connection", client, request);
    });
  });

  function joinRoom(client, roomCode) {
    if (client.roomCode) {
      sendError(client, "already_in_room", "Ya estas conectado a una sala.");
      return;
    }

    if (typeof roomCode !== "string" || !ROOM_CODE_PATTERN.test(roomCode)) {
      sendError(client, "invalid_room", "La sala debe tener de 1 a 32 letras, numeros, guiones o guiones bajos.");
      return;
    }

    let room = rooms.get(roomCode);
    if (room && room.size >= 2) {
      sendError(client, "room_full", "La sala ya tiene dos participantes.");
      return;
    }

    if (!room) {
      room = new Set();
      rooms.set(roomCode, room);
    }

    const isInitiator = room.size === 0;
    client.roomCode = roomCode;
    room.add(client);
    send(client, { type: "joined", room: roomCode, clientId: client.id, isInitiator });

    if (!isInitiator) {
      for (const peer of room) {
        if (peer !== client) {
          send(peer, { type: "peer-joined", peerId: client.id });
        }
      }
    }
  }

  function relayMessage(client, message) {
    if (!client.roomCode) {
      sendError(client, "not_in_room", "Unete a una sala antes de enviar senales.");
      return;
    }

    if (!Object.hasOwn(message, "payload") ||
        (message.payload !== null && typeof message.payload !== "object")) {
      sendError(client, "invalid_payload", "La senal debe incluir un objeto payload.");
      return;
    }

    const room = rooms.get(client.roomCode);
    if (!room) {
      return;
    }

    for (const peer of room) {
      if (peer !== client) {
        send(peer, { type: message.type, from: client.id, payload: message.payload });
      }
    }
  }

  function leaveRoom(client) {
    if (!client.roomCode) {
      return;
    }

    const roomCode = client.roomCode;
    const room = rooms.get(roomCode);
    client.roomCode = null;
    if (!room) {
      return;
    }

    room.delete(client);
    for (const peer of room) {
      send(peer, { type: "peer-left", peerId: client.id });
    }

    if (room.size === 0) {
      rooms.delete(roomCode);
    }
  }

  return { httpServer, websocketServer };
}

function send(client, message) {
  if (client.readyState === WebSocket.OPEN) {
    client.send(JSON.stringify(message));
  }
}

function sendError(client, code, message) {
  send(client, { type: "error", code, message });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { httpServer } = createSignalingServer();

  httpServer.on("error", (error) => {
    console.error("No se pudo iniciar el servidor:", error);
    process.exitCode = 1;
  });

  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`Servidor de senalizacion escuchando en el puerto ${port}.`);
  });
}

module.exports = { createSignalingServer };
