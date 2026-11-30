const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { WebSocket } = require("ws");
const { createSignalingServer } = require("../server");

async function createTestServer(t) {
  const { httpServer, websocketServer } = createSignalingServer();
  await new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(0, "127.0.0.1", resolve);
  });

  const { port } = httpServer.address();
  t.after(async () => {
    for (const client of websocketServer.clients) {
      client.terminate();
    }
    await new Promise((resolve) => websocketServer.close(resolve));
    await new Promise((resolve, reject) => {
      httpServer.close((error) => error ? reject(error) : resolve());
    });
  });

  return {
    healthUrl: `http://127.0.0.1:${port}/health`,
    connect: async (path = "/signal") => {
      const client = new WebSocket(`ws://127.0.0.1:${port}${path}`);
      await once(client, "open");
      return client;
    }
  };
}

function nextMessage(client) {
  return new Promise((resolve, reject) => {
    client.once("message", (data) => resolve(JSON.parse(data.toString())));
    client.once("error", reject);
  });
}

async function join(client, room) {
  const response = nextMessage(client);
  client.send(JSON.stringify({ type: "join", room }));
  return response;
}

test("health endpoint reports that the server is ready", async (t) => {
  const server = await createTestServer(t);
  const response = await fetch(server.healthUrl);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("the app page and its static assets are served", async (t) => {
  const server = await createTestServer(t);
  const baseUrl = new URL(server.healthUrl);

  const page = await fetch(new URL("/", baseUrl));
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);
  assert.match(await page.text(), /Mensajero WebRTC/);

  const script = await fetch(new URL("/app.js", baseUrl));
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type"), /javascript/);

  const styles = await fetch(new URL("/styles.css", baseUrl));
  assert.equal(styles.status, 200);
  assert.match(styles.headers.get("content-type"), /text\/css/);
});

test("two clients join a room and signaling messages are relayed", async (t) => {
  const server = await createTestServer(t);
  const first = await server.connect();
  const firstJoined = await join(first, "demo-room");
  assert.equal(firstJoined.type, "joined");
  assert.equal(firstJoined.isInitiator, true);

  const peerJoined = nextMessage(first);
  const second = await server.connect();
  const secondJoined = await join(second, "demo-room");
  assert.equal(secondJoined.type, "joined");
  assert.equal(secondJoined.isInitiator, false);
  assert.equal((await peerJoined).type, "peer-joined");

  const offer = { type: "offer", payload: { sdp: "test-sdp" } };
  const relayedOffer = nextMessage(second);
  first.send(JSON.stringify(offer));

  assert.deepEqual(await relayedOffer, {
    type: "offer",
    from: firstJoined.clientId,
    payload: offer.payload
  });
});

test("invalid rooms and rooms with more than two clients are rejected", async (t) => {
  const server = await createTestServer(t);
  const invalidClient = await server.connect();
  assert.equal((await join(invalidClient, "invalid room")).code, "invalid_room");

  const first = await server.connect();
  await join(first, "full-room");
  const second = await server.connect();
  await join(second, "full-room");

  const third = await server.connect();
  assert.equal((await join(third, "full-room")).code, "room_full");
});

test("a disconnected client is removed from its room", async (t) => {
  const server = await createTestServer(t);
  const first = await server.connect();
  await join(first, "leave-room");
  const peerJoined = nextMessage(first);
  const second = await server.connect();
  const secondJoined = await join(second, "leave-room");
  assert.equal((await peerJoined).type, "peer-joined");

  const peerLeft = nextMessage(first);
  second.close();

  assert.deepEqual(await peerLeft, {
    type: "peer-left",
    peerId: secondJoined.clientId
  });
});
