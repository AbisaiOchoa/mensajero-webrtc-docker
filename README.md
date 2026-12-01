# Mensajero WebRTC en contenedores Docker

Proyecto final de Sistemas Distribuidos. Permite llamadas de audio/video, chat
y transferencia P2P de archivos entre dos navegadores.

## Inicio rapido

Requiere Docker Desktop con Docker Compose. Desde la raiz del proyecto:

```powershell
docker compose up --build --wait -d
docker compose ps
```

Abre `http://localhost:3001` en dos pestañas, usa el mismo codigo de sala,
unete desde ambas y pulsa **Iniciar llamada** en la primera. Permite el acceso a
camara y microfono. Cuando aparezca **Chat P2P conectado**, ya puedes enviar
mensajes y archivos. Para apagar el despliegue:

```powershell
docker compose down
```

Ambos participantes deben usar el mismo puerto: `3001` (nodo-a) o `3002`
(nodo-b). Son instancias independientes y sus salas no se comparten.

## Pruebas

Con Node.js 20 o superior:

```powershell
npm ci
npm test
```

## Arquitectura resumida

Node.js entrega la interfaz y retransmite la senalizacion WebSocket necesaria
para iniciar WebRTC. Audio, video, chat y archivos viajan directamente entre
navegadores; los archivos se fragmentan y se verifica su integridad con
SHA-256. El receptor conserva los datos en memoria hasta terminar la
verificacion, por lo que archivos muy grandes pueden estar limitados por la
memoria disponible. Algunas redes pueden requerir TURN; solo se configura STUN.

## Video

En el siguiente enlace se encuentra el Video de presentacion:
https://drive.google.com/file/d/1jmdHfF3FWpCs27YNnW_Q-dKi7Ew4_LvP/view?usp=sharing

## Documentacion

- [Manual tecnico y de usuario (PDF)](./docs/manual-tecnico-usuario.pdf)
- [Fuente HTML del manual](./docs/manual-tecnico-usuario.html)
- [Guion para la demostracion de 5 minutos](./docs/guion-demo.md)
- [Bitacora del proyecto](./BITACORA.md)
- [Informe de investigacion](./docs/Informe%20de%20investigaci%C3%B3n%20-%20Mensajero%20WebRTC%20en%20contenedores%20Docker.pdf)
