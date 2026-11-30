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

## Pruebas

```powershell
npm test
```
