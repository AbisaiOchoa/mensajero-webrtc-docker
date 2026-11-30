# Mensajero WebRTC en contenedores Docker

Proyecto final de Sistemas Distribuidos.

## Servidor de senalizacion

Requiere Node.js 20 o superior.

```powershell
npm install
npm start
```

El servidor escucha en el puerto `3000` por defecto. `GET /health` devuelve el
estado del servicio y la senalizacion WebSocket esta disponible en `/signal`.
Se puede cambiar el puerto con la variable de entorno `PORT`.

Cada cliente se conecta a `ws://localhost:3000/signal` y envia:

```json
{"type":"join","room":"demo"}
```

Una sala admite hasta dos clientes. El primero recibe `isInitiator: true` en el
mensaje `joined`; el segundo recibe `isInitiator: false`. El servidor notifica
`peer-joined` al primero. Los clientes pueden intercambiar mensajes `offer`,
`answer` e `ice-candidate`, colocando la senal WebRTC en el campo `payload`.
El servidor reenvia la senal al otro participante sin transmitir audio, video
ni archivos. Al cerrar la conexion, el otro cliente recibe `peer-left`.

## Interfaz de llamada

Con Docker Compose iniciado, abre `http://localhost:3001` (o
`http://localhost:3002`) en dos ventanas o pestañas del navegador. Ambos
participantes deben usar el mismo puerto y escribir el mismo codigo de sala.
La primera persona que se una inicia la llamada cuando la segunda ya este
conectada; ambos navegadores solicitaran permiso para usar camara y microfono.

La camara y el microfono requieren un contexto seguro: usa `localhost` para
pruebas locales. La configuracion inicial de WebRTC usa un servidor STUN
publico para descubrir rutas de red; algunas redes restrictivas pueden requerir
un servidor TURN, que no forma parte de este proyecto.

Cuando el canal P2P esta conectado, la interfaz permite enviar mensajes y
archivos. Los archivos se dividen en bloques para el envio y se comprueba su
integridad con SHA-256 antes de habilitar la descarga. El contenido viaja entre
navegadores por `RTCDataChannel`, no pasa por los contenedores. El navegador
receptor mantiene los bloques en memoria hasta terminar la verificacion; el
tamano maximo practico depende de la memoria disponible en ambos dispositivos.

Durante una llamada, escribe un mensaje en **Chat y archivos** y pulsa
**Enviar**. Para un archivo, selecciona el archivo y pulsa **Enviar archivo**;
al terminar, el otro participante vera un enlace de descarga solo si coincide
la verificacion SHA-256.

## Pruebas

```powershell
npm test
```

## Despliegue con Docker Compose

Requiere Docker Desktop con Docker Compose.

```powershell
docker compose up --build -d
docker compose ps
```

Compose inicia dos instancias del servidor en la misma red bridge:

- `http://localhost:3001/health` y `ws://localhost:3001/signal` corresponden a
  `nodo-a`.
- `http://localhost:3002/health` y `ws://localhost:3002/signal` corresponden a
  `nodo-b`.

Comprueba que ambos nodos respondan:

```powershell
Invoke-RestMethod http://localhost:3001/health
Invoke-RestMethod http://localhost:3002/health
docker compose exec -T nodo-a node -e "fetch('http://nodo-b:3000/health').then(async (r) => { console.log(await r.text()); process.exit(r.ok ? 0 : 1); }).catch((e) => { console.error(e); process.exit(1); })"
```

En la red interna, los servicios se descubren por sus nombres `nodo-a` y
`nodo-b`. Cada proceso mantiene sus propias salas en memoria: para intercambiar
senales, ambos clientes deben conectarse al mismo nodo.

Para detener y eliminar los contenedores y la red:

```powershell
docker compose down
```
