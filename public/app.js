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

const rtcConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

let signalingSocket = null;
let peerConnection = null;
let localStream = null;
let pendingCandidates = [];
let canStartCall = false;
let peerPresent = false;

roomForm.addEventListener("submit", (event) => {
  event.preventDefault();
  connectToRoom();
});

leaveButton.addEventListener("click", leaveRoom);
callButton.addEventListener("click", startCall);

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
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  remoteVideo.srcObject = null;
  pendingCandidates = [];
  stopMedia();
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
