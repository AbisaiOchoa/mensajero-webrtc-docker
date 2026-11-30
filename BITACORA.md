# Bitacora de desarrollo

Registro de los cambios realizados por rama. Cada registro debe indicar que se
hizo, como se verifico y que queda pendiente. No se marca una funcion como
completada hasta probarla.

## Plan de ramas

### `docs/bitacora`

- [x] Sincronizar la rama local `main` con el merge del informe.
- [x] Crear esta bitacora y acordar objetivos verificables.
- [ ] Revisar el contenido en VS Code antes de integrar la rama.

### `feat/senalizacion-websocket`

- [ ] Crear el servidor Node.js y el endpoint WebSocket para senalizacion.
- [ ] Implementar el intercambio de mensajes necesarios para iniciar una conexion
  entre dos navegadores.
- [ ] Verificar la conexion y el intercambio de senales desde dos clientes.

### `feat/despliegue-docker-compose`

- [ ] Crear la imagen y la configuracion Compose para `nodo-a` y `nodo-b`.
- [ ] Conectar ambos servicios mediante una red bridge con descubrimiento por
  nombre.
- [ ] Verificar que ambos nodos sirvan la aplicacion y puedan comunicarse.

### `feat/interfaz-webrtc`

- [ ] Crear una interfaz sencilla para iniciar y terminar una llamada.
- [ ] Solicitar acceso a camara y microfono y mostrar el video local y remoto.
- [ ] Verificar una llamada entre dos clientes usando la senalizacion.

### `feat/chat-archivos-p2p`

- [ ] Implementar chat mediante `RTCDataChannel`.
- [ ] Implementar envio y recepcion de archivos entre navegadores.
- [ ] Verificar el contenido recibido y documentar los limites probados.

### `docs/entrega-final-demo`

- [ ] Completar README e instrucciones de ejecucion y uso.
- [ ] Revisar que la documentacion cubra los entregables y diagramas requeridos.
- [ ] Preparar una secuencia reproducible para la demostracion final.

El reto opcional se considerara solo despues de completar y verificar los
requisitos principales.

## Registro de trabajo

| Fecha | Rama / referencia | Trabajo y verificacion |
|---|---|---|
| 2026-11-29 | `docs/add-final-report` / PR #1 | Se agrego el informe PDF a `docs/` y se integro en `main` mediante el PR. |
| 2026-11-29 | `docs/bitacora` | Se sincronizo `main` despues del merge y se documento el plan de ramas. Pendiente: revision local antes de integrar. |
