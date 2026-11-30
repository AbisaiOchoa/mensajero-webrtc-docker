const roomForm = document.querySelector("#room-form");
const roomInput = document.querySelector("#room-code");
const joinButton = document.querySelector("#join-button");
const leaveButton = document.querySelector("#leave-button");
const callButton = document.querySelector("#call-button");
const callHint = document.querySelector("#call-hint");
const callStatus = document.querySelector("#call-status");
const statusIndicator = document.querySelector("#status-indicator");
const errorMessage = document.querySelector("#error-message");
const localVideo = document.querySelector("#local-video");
const remoteVideo = document.querySelector("#remote-video");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const sendChatButton = document.querySelector("#send-chat-button");
const chatLog = document.querySelector("#chat-log");
const chatEmpty = document.querySelector("#chat-empty");
const channelState = document.querySelector("#channel-state");
const fileInput = document.querySelector("#file-input");
const sendFileButton = document.querySelector("#send-file-button");
const fileProgress = document.querySelector("#file-progress");
const transferStatus = document.querySelector("#transfer-status");

const rtcConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

const FILE_CHUNK_SIZE = 16 * 1024;
const BUFFER_HIGH_WATER = 1024 * 1024;
const BUFFER_LOW_WATER = 256 * 1024;
const MAX_CHAT_LENGTH = 4000;

let signalingSocket = null;
let peerConnection = null;
let dataChannel = null;
let localStream = null;
let pendingCandidates = [];
let incomingFileTransfer = null;
let incomingMessageQueue = Promise.resolve();
let fileSending = false;
let canStartCall = false;
let peerPresent = false;

roomForm.addEventListener("submit", (event) => {
  event.preventDefault();
  connectToRoom();
});

leaveButton.addEventListener("click", leaveRoom);
callButton.addEventListener("click", startCall);
chatForm.addEventListener("submit", sendChatMessage);
chatInput.addEventListener("input", updateDataControls);
fileInput.addEventListener("change", updateDataControls);
sendFileButton.addEventListener("click", sendSelectedFile);

function connectToRoom() {
  clearError();
  setStatus("Conectando con el servidor...");
  joinButton.disabled = true;
  roomInput.disabled = true;
  leaveButton.disabled = false;

  const socketUrl = new URL("/signal", window.location.href);
  socketUrl.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  signalingSocket = new WebSocket(socketUrl);

  signalingSocket.addEventListener("open", () => {
    signalingSocket.send(JSON.stringify({
      type: "join",
      room: roomInput.value.trim()
    }));
  });

  signalingSocket.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      showError("El servidor envio una respuesta que no se pudo interpretar.");
      return;
    }

    handleSignalingMessage(message).catch((error) => {
      showError(error.message || "No se pudo procesar la senal WebRTC.");
      setStatus("No se pudo establecer la llamada.", "error");
    });
  });

  signalingSocket.addEventListener("error", () => {
    showError("No se pudo conectar con el servidor de senalizacion.");
    setStatus("Error de conexion.", "error");
  });

  signalingSocket.addEventListener("close", () => {
    stopMedia();
    resetConnectionState();
    joinButton.disabled = false;
    roomInput.disabled = false;
    leaveButton.disabled = true;
    setStatus("Desconectado. Ingresa un codigo para comenzar.");
  });
}

async function handleSignalingMessage(message) {
  switch (message.type) {
    case "joined":
      canStartCall = message.isInitiator;
      peerPresent = !message.isInitiator;
      setStatus(`Conectado a la sala "${message.room}".`);
      updateCallControls();
      break;
    case "peer-joined":
      peerPresent = true;
      setStatus("La otra persona se unio. Puedes iniciar la llamada.");
      updateCallControls();
      break;
    case "offer":
      await answerOffer(message.payload);
      break;
    case "answer":
      await setRemoteDescription(message.payload);
      setStatus("Respuesta recibida. Estableciendo conexion directa...");
      break;
    case "ice-candidate":
      await receiveIceCandidate(message.payload);
      break;
    case "peer-left":
      closePeerConnection();
      setStatus("La otra persona salio. Puedes esperar a alguien mas.");
      updateCallControls();
      break;
    case "error":
      showError(message.message || "El servidor rechazo la solicitud.");
      setStatus("No se pudo entrar a la sala.", "error");
      leaveRoom();
      break;
    default:
      break;
  }
}

async function startCall() {
  clearError();
  callButton.disabled = true;
  setStatus("Solicitando acceso a la camara y al microfono...");

  try {
    await ensureLocalMedia();
    createPeerConnection();
    createDataChannel();
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendSignal("offer", peerConnection.localDescription);
    setStatus("Llamando. Esperando respuesta...");
  } catch (error) {
    closePeerConnection();
    showError(error.message || "No se pudo iniciar la llamada.");
    setStatus("No se pudo iniciar la llamada.", "error");
  } finally {
    updateCallControls();
  }
}

async function answerOffer(offer) {
  clearError();
  setStatus("Preparando camara y microfono...");
  await ensureLocalMedia();
  createPeerConnection();
  await peerConnection.setRemoteDescription(offer);
  await flushPendingCandidates();

  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  sendSignal("answer", peerConnection.localDescription);
  setStatus("Respuesta enviada. Estableciendo conexion directa...");
}

async function setRemoteDescription(description) {
  if (!peerConnection) {
    throw new Error("Se recibio una respuesta sin una llamada activa.");
  }

  await peerConnection.setRemoteDescription(description);
  await flushPendingCandidates();
}

async function receiveIceCandidate(candidate) {
  if (!peerConnection || !peerConnection.remoteDescription) {
    pendingCandidates.push(candidate);
    return;
  }

  await peerConnection.addIceCandidate(candidate);
}

async function flushPendingCandidates() {
  const candidates = pendingCandidates;
  pendingCandidates = [];
  for (const candidate of candidates) {
    await peerConnection.addIceCandidate(candidate);
  }
}

async function ensureLocalMedia() {
  if (localStream) {
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador no permite acceso a camara y microfono en esta pagina.");
  }

  localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: true
  });
  localVideo.srcObject = localStream;
}

function createPeerConnection() {
  if (peerConnection) {
    return;
  }

  peerConnection = new RTCPeerConnection(rtcConfiguration);
  for (const track of localStream.getTracks()) {
    peerConnection.addTrack(track, localStream);
  }

  peerConnection.addEventListener("track", (event) => {
    remoteVideo.srcObject = event.streams[0];
    remoteVideo.play().catch(() => {
      setStatus("Usa los controles del video remoto para iniciar la reproduccion.");
    });
  });

  peerConnection.addEventListener("datachannel", (event) => {
    attachDataChannel(event.channel);
  });

  peerConnection.addEventListener("icecandidate", (event) => {
    if (event.candidate) {
      sendSignal("ice-candidate", event.candidate);
    }
  });

  peerConnection.addEventListener("connectionstatechange", () => {
    switch (peerConnection?.connectionState) {
      case "connected":
        setStatus("Llamada conectada.");
        break;
      case "connecting":
        setStatus("Estableciendo conexion directa...");
        break;
      case "disconnected":
        setStatus("La conexion se interrumpio. Esperando que se recupere...", "error");
        break;
      case "failed":
        setStatus("No se pudo establecer la conexion. Esta red podria requerir un servidor TURN.", "error");
        break;
    }
  });
}

function createDataChannel() {
  attachDataChannel(peerConnection.createDataChannel("mensajero", { ordered: true }));
}

function attachDataChannel(channel) {
  dataChannel = channel;
  incomingMessageQueue = Promise.resolve();
  dataChannel.binaryType = "arraybuffer";
  dataChannel.bufferedAmountLowThreshold = BUFFER_LOW_WATER;
  channelState.textContent = "Conectando...";
  channelState.classList.remove("is-open");

  dataChannel.addEventListener("open", () => {
    channelState.textContent = "Chat P2P conectado";
    channelState.classList.add("is-open");
    setTransferStatus("Canal directo listo para mensajes y archivos.");
    updateDataControls();
  });

  dataChannel.addEventListener("close", () => {
    if (dataChannel === channel) {
      dataChannel = null;
    }
    channelState.textContent = "Desconectado";
    channelState.classList.remove("is-open");
    if (incomingFileTransfer) {
      incomingFileTransfer = null;
      fileProgress.hidden = true;
      setTransferStatus("La transferencia se interrumpio al cerrar la llamada.");
    }
    updateDataControls();
  });

  dataChannel.addEventListener("error", () => {
    showError("Ocurrio un error en el canal directo de mensajes.");
  });

  dataChannel.addEventListener("message", (event) => {
    incomingMessageQueue = incomingMessageQueue
      .then(() => handleDataChannelMessage(event.data))
      .catch((error) => {
        setTransferStatus(error.message || "No se pudo procesar el mensaje recibido.", "error");
      });
  });

  updateDataControls();
}

function sendChatMessage(event) {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !isDataChannelOpen()) {
    return;
  }

  dataChannel.send(JSON.stringify({ type: "chat", text }));
  appendChatMessage("Tu", text, true);
  chatInput.value = "";
  updateDataControls();
}

async function sendSelectedFile() {
  const file = fileInput.files?.[0];
  if (!file || !isDataChannelOpen() || fileSending) {
    return;
  }

  const channel = dataChannel;
  fileSending = true;
  updateDataControls();
  fileProgress.hidden = false;
  fileProgress.value = 0;
  setTransferStatus(`Calculando SHA-256 de ${file.name}...`);

  try {
    const checksum = await calculateFileChecksum(file);
    if (channel.readyState !== "open") {
      throw new Error("La llamada se cerro antes de iniciar la transferencia.");
    }

    const fileId = crypto.randomUUID();
    channel.send(JSON.stringify({
      type: "file-start",
      id: fileId,
      name: file.name,
      size: file.size,
      mimeType: file.type || "application/octet-stream",
      checksum
    }));

    for (let offset = 0; offset < file.size; offset += FILE_CHUNK_SIZE) {
      const chunk = await file.slice(offset, offset + FILE_CHUNK_SIZE).arrayBuffer();
      await waitForBufferCapacity(channel);
      if (channel.readyState !== "open") {
        throw new Error("La llamada se cerro durante la transferencia.");
      }

      channel.send(chunk);
      fileProgress.value = Math.round(((offset + chunk.byteLength) / file.size) * 100);
      setTransferStatus(`Enviando ${file.name}: ${fileProgress.value}%`);
    }

    await waitForBufferCapacity(channel);
    channel.send(JSON.stringify({ type: "file-end", id: fileId }));
    fileProgress.value = 100;
    setTransferStatus(`Archivo enviado: ${file.name} (${formatBytes(file.size)}).`);
    appendChatMessage("Tu", `Archivo enviado: ${file.name} (${formatBytes(file.size)}).`, true);
  } catch (error) {
    setTransferStatus(error.message || "No se pudo enviar el archivo.", "error");
  } finally {
    fileSending = false;
    fileInput.value = "";
    updateDataControls();
  }
}

async function handleDataChannelMessage(data) {
  if (typeof data !== "string") {
    receiveFileChunk(data);
    return;
  }

  let message;
  try {
    message = JSON.parse(data);
  } catch {
    throw new Error("Se recibio un mensaje P2P con formato invalido.");
  }

  if (message.type === "chat") {
    if (typeof message.text !== "string" || message.text.length > MAX_CHAT_LENGTH) {
      throw new Error("El mensaje recibido no es valido.");
    }
    appendChatMessage("Participante", message.text);
    return;
  }

  if (message.type === "file-start") {
    beginFileTransfer(message);
    return;
  }

  if (message.type === "file-end") {
    await finishFileTransfer(message);
    return;
  }

  throw new Error("Tipo de mensaje P2P no soportado.");
}

function beginFileTransfer(message) {
  if (incomingFileTransfer) {
    throw new Error("Ya hay una transferencia de archivo en curso.");
  }
  if (typeof message.id !== "string" ||
      typeof message.name !== "string" ||
      !Number.isSafeInteger(message.size) ||
      message.size < 0 ||
      typeof message.mimeType !== "string" ||
      !/^[a-f0-9]{64}$/.test(message.checksum)) {
    throw new Error("Los datos del archivo recibido no son validos.");
  }

  incomingFileTransfer = {
    id: message.id,
    name: message.name,
    size: message.size,
    mimeType: message.mimeType,
    checksum: message.checksum,
    chunks: [],
    receivedBytes: 0
  };
  fileProgress.hidden = false;
  fileProgress.value = 0;
  setTransferStatus(`Recibiendo ${message.name}: 0%`);
}

function receiveFileChunk(chunk) {
  if (!(chunk instanceof ArrayBuffer) || !incomingFileTransfer) {
    throw new Error("Se recibieron datos de archivo fuera de una transferencia.");
  }

  incomingFileTransfer.receivedBytes += chunk.byteLength;
  if (incomingFileTransfer.receivedBytes > incomingFileTransfer.size) {
    incomingFileTransfer = null;
    fileProgress.hidden = true;
    throw new Error("El archivo recibido supera el tamano anunciado.");
  }

  incomingFileTransfer.chunks.push(chunk);
  fileProgress.value = incomingFileTransfer.size
    ? Math.round((incomingFileTransfer.receivedBytes / incomingFileTransfer.size) * 100)
    : 100;
  setTransferStatus(`Recibiendo ${incomingFileTransfer.name}: ${fileProgress.value}%`);
}

async function finishFileTransfer(message) {
  const transfer = incomingFileTransfer;
  if (!transfer || message.id !== transfer.id) {
    throw new Error("La transferencia recibida no coincide con el archivo anunciado.");
  }
  if (transfer.receivedBytes !== transfer.size) {
    incomingFileTransfer = null;
    fileProgress.hidden = true;
    throw new Error("La transferencia termino antes de recibir todo el archivo.");
  }

  const file = new Blob(transfer.chunks, { type: transfer.mimeType });
  incomingFileTransfer = null;
  fileProgress.value = 100;
  let checksum;
  try {
    checksum = await calculateBlobChecksum(file);
  } catch (error) {
    fileProgress.hidden = true;
    throw error;
  }

  if (checksum !== transfer.checksum) {
    fileProgress.hidden = true;
    throw new Error(`La verificacion SHA-256 fallo para ${transfer.name}.`);
  }

  const downloadUrl = URL.createObjectURL(file);
  const downloadLink = document.createElement("a");
  downloadLink.className = "chat-attachment";
  downloadLink.href = downloadUrl;
  downloadLink.download = transfer.name;
  downloadLink.textContent = `Descargar ${transfer.name}`;
  downloadLink.addEventListener("click", () => {
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60_000);
  }, { once: true });

  appendChatMessage(
    "Participante",
    `Archivo recibido y verificado (${formatBytes(transfer.size)}, SHA-256).`,
    false,
    downloadLink
  );
  setTransferStatus(`Archivo recibido y verificado: ${transfer.name}.`);
}

async function calculateFileChecksum(file) {
  if (!crypto.subtle) {
    throw new Error("El navegador no ofrece SHA-256 en esta pagina segura.");
  }
  return checksumToHex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
}

async function calculateBlobChecksum(blob) {
  return checksumToHex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
}

function checksumToHex(checksum) {
  return Array.from(new Uint8Array(checksum), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function waitForBufferCapacity(channel) {
  if (channel.bufferedAmount <= BUFFER_HIGH_WATER) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    let intervalId;
    const cleanup = () => {
      channel.removeEventListener("bufferedamountlow", checkBuffer);
      channel.removeEventListener("close", onClose);
      window.clearInterval(intervalId);
    };
    const checkBuffer = () => {
      if (channel.bufferedAmount <= BUFFER_LOW_WATER) {
        cleanup();
        resolve();
      }
    };
    const onClose = () => {
      cleanup();
      reject(new Error("La conexion se cerro mientras se enviaba el archivo."));
    };

    channel.addEventListener("bufferedamountlow", checkBuffer);
    channel.addEventListener("close", onClose);
    intervalId = window.setInterval(checkBuffer, 100);
    checkBuffer();
  });
}

function appendChatMessage(author, text, isOwn = false, attachment = null) {
  chatEmpty.hidden = true;
  const entry = document.createElement("article");
  entry.className = isOwn ? "chat-entry is-own" : "chat-entry";

  const authorLabel = document.createElement("span");
  authorLabel.className = "chat-author";
  authorLabel.textContent = author;
  const messageText = document.createElement("p");
  messageText.className = "chat-text";
  messageText.textContent = text;
  entry.append(authorLabel, messageText);
  if (attachment) {
    entry.append(attachment);
  }
  chatLog.append(entry);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function isDataChannelOpen() {
  return dataChannel?.readyState === "open";
}

function updateDataControls() {
  const open = isDataChannelOpen();
  chatInput.disabled = !open;
  sendChatButton.disabled = !open || !chatInput.value.trim();
  fileInput.disabled = !open || fileSending;
  sendFileButton.disabled = !open || fileSending || !fileInput.files?.length;
}

function setTransferStatus(message, state = "ready") {
  transferStatus.textContent = message;
  transferStatus.classList.toggle("is-error", state === "error");
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB", "TB"];
  let size = bytes / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

function sendSignal(type, payload) {
  if (signalingSocket?.readyState !== WebSocket.OPEN) {
    throw new Error("Se perdio la conexion con el servidor de senalizacion.");
  }

  signalingSocket.send(JSON.stringify({ type, payload }));
}

function leaveRoom() {
  if (signalingSocket && signalingSocket.readyState < WebSocket.CLOSING) {
    signalingSocket.close();
    return;
  }

  stopMedia();
  resetConnectionState();
  joinButton.disabled = false;
  roomInput.disabled = false;
  leaveButton.disabled = true;
  setStatus("Desconectado. Ingresa un codigo para comenzar.");
}

function closePeerConnection() {
  const interruptedTransfer = Boolean(incomingFileTransfer);
  if (dataChannel && dataChannel.readyState !== "closed") {
    dataChannel.close();
  }
  dataChannel = null;
  incomingFileTransfer = null;
  fileProgress.hidden = true;
  if (interruptedTransfer) {
    setTransferStatus("La transferencia se interrumpio al cerrar la llamada.", "error");
  }
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  remoteVideo.srcObject = null;
  pendingCandidates = [];
  stopMedia();
  channelState.textContent = "Desconectado";
  channelState.classList.remove("is-open");
  updateDataControls();
}

function stopMedia() {
  if (localStream) {
    for (const track of localStream.getTracks()) {
      track.stop();
    }
    localStream = null;
  }
  localVideo.srcObject = null;
}

function resetConnectionState() {
  closePeerConnection();
  signalingSocket = null;
  canStartCall = false;
  peerPresent = false;
  updateCallControls();
}

function updateCallControls() {
  callButton.disabled = !canStartCall || !peerPresent || Boolean(peerConnection);
  callHint.textContent = peerPresent
    ? canStartCall
      ? "Ambos estan en la sala. Inicia la llamada cuando estes listo."
      : "Esperando a que la otra persona inicie la llamada."
    : "Al entrar la otra persona, podras iniciar la llamada.";
}

function setStatus(message, state = "ready") {
  callStatus.textContent = message;
  statusIndicator.classList.toggle("is-ready", state === "ready");
  statusIndicator.classList.toggle("is-error", state === "error");
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.hidden = true;
}
