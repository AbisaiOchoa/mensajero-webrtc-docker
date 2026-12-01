# Bitacora de desarrollo

Registro de los cambios realizados por rama. Cada registro debe indicar que se
hizo, como se verifico y que queda pendiente. No se marca una funcion como
completada hasta probarla.

## Plan de ramas

### `docs/bitacora`

- [x] Sincronizar la rama local `main` con el merge del informe.
- [x] Crear esta bitacora y acordar objetivos verificables.
- [x] Revisar el contenido en VS Code antes de integrar la rama.

### `feat/senalizacion-websocket`

- [x] Crear el servidor Node.js y el endpoint WebSocket para senalizacion.
- [x] Implementar salas de dos participantes y retransmitir offer, answer e ICE.
- [x] Verificar con pruebas automatizadas el health check, ingreso a salas,
  retransmision de offer, limite de dos participantes y salida por desconexion.
- [x] Probar la senalizacion desde dos navegadores al integrar la interfaz.

### `feat/despliegue-docker-compose`

- [x] Crear la imagen y la configuracion Compose para `nodo-a` y `nodo-b`.
- [x] Conectar ambos servicios mediante una red bridge con descubrimiento por
  nombre.
- [x] Verificar los health checks de ambos nodos y la comunicacion entre ellos
  usando DNS de Compose; comprobar que el endpoint WebSocket responde en ambos
  puertos publicados.
- [x] Probar los pasos manuales y revisar los cambios antes de integrar.

### `feat/interfaz-webrtc`

- [x] Crear una interfaz sencilla para entrar a una sala e iniciar/salir de una
  llamada.
- [x] Solicitar acceso a camara y microfono, y mostrar el video local y remoto.
- [x] Verificar una llamada entre dos navegadores usando la senalizacion.
- [x] Probar los pasos manuales y revisar los cambios antes de integrar.

### `feat/chat-archivos-p2p`

- [x] Implementar chat mediante `RTCDataChannel`.
- [x] Implementar envio y recepcion de archivos por bloques con verificacion
  SHA-256.
- [x] Verificar en navegador el chat P2P y la transferencia de un archivo de
  prueba de 2 MB; el SHA-256 recibido coincide con el original.
- [x] Documentar en README que el receptor conserva los bloques en memoria; el
  tamano maximo practico depende de los recursos del navegador.
- [x] Probar manualmente la llamada, chat y transferencia de 2 MB; el usuario
  confirmo que los SHA-256 del archivo original y el recibido coinciden.

### `docs/entrega-final-demo`

- [x] Completar README e instrucciones de ejecucion y uso.
- [x] Crear manual tecnico/de usuario con diagramas de arquitectura, estados e interfaz, y exportarlo a PDF.
- [x] Preparar una secuencia reproducible para la demostracion final.
- [ ] Grabar y adjuntar el video final de maximo cinco minutos.

El reto opcional se considerara solo despues de completar y verificar los
requisitos principales.

## Registro de trabajo

| Fecha | Rama / referencia | Trabajo y verificacion |
|---|---|---|
| 2026-11-29 | `docs/add-final-report` / PR #1 | Se agrego el informe PDF a `docs/` y se integro en `main` mediante el PR. |
| 2026-11-29 | `docs/bitacora` | Se sincronizo `main`, se documento el plan de ramas y se integro mediante PR #2. |
| 2026-11-30 | `feat/senalizacion-websocket` | Se implementaron el servidor HTTP/WebSocket, salas de dos clientes y retransmision de senales. Cuatro pruebas pasaron con Node.js 26 LTS; pendiente: integracion con navegadores y revision antes de integrar. |
| 2026-11-30 | `feat/despliegue-docker-compose` | Se definieron la imagen Node.js 20 y los servicios `nodo-a` y `nodo-b` en una red bridge. Ambos pasaron el health check, se probaron por los puertos 3001/3002, resolvieron el nombre del otro y aceptaron conexiones WebSocket. Cuatro pruebas del servidor tambien pasaron. |
| 2026-11-30 | `feat/interfaz-webrtc` | Se agregaron la interfaz, el servicio de archivos estaticos y la logica WebRTC. Cinco pruebas, sintaxis y Compose pasan; el usuario verifico manualmente audio y video entre dos pestañas del navegador. |
| 2026-11-30 | `feat/chat-archivos-p2p` | Se agregaron mensajes y transferencia de archivos en bloques por `RTCDataChannel`, con control de flujo y SHA-256. Cinco pruebas y sintaxis pasan; navegador automatizado y usuario verificaron un archivo de 2 MB con hashes coincidentes. |
| 2026-11-30 | `docs/entrega-final-demo` | README, manual HTML/PDF con diagramas y referencias, y guion de demostracion. PDF abierto en navegador; `git diff --check`, cinco pruebas y validacion de Compose pasan. Pendiente grabar el video final. |
