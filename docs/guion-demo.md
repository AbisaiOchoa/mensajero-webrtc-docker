# Guion de demostracion (maximo 5 minutos)

## Preparacion antes de grabar

- Ejecutar `npm test` y confirmar que las cinco pruebas pasan.
- Ejecutar `docker compose up --build --wait -d` y comprobar que `nodo-a` y `nodo-b` estan `healthy`.
- Abrir dos pestañas del mismo nodo (por ejemplo, `http://localhost:3001`).
- Preparar camara, microfono, audifonos y un archivo de prueba de 2 MB.
- Cerrar otros programas que usen la camara o el microfono.

## Recorrido sugerido

| Tiempo | Demostracion |
|---|---|
| 0:00-0:30 | Presentar el objetivo: llamada WebRTC de dos navegadores y dos nodos Docker. |
| 0:30-1:00 | Mostrar `docker compose ps` y los dos nodos saludables; visitar `/health` en 3001 y 3002. |
| 1:00-1:45 | Abrir dos pestañas en 3001, introducir el mismo codigo y unirse a la misma sala. |
| 1:45-2:30 | Aceptar permisos, iniciar la llamada y mostrar audio/video local y remoto. |
| 2:30-3:00 | Enviar mensajes en ambos sentidos por el chat P2P. |
| 3:00-4:00 | Transferir el archivo de prueba, mostrar progreso y el enlace disponible tras SHA-256. |
| 4:00-4:35 | Mostrar que los navegadores deben usar el mismo nodo y explicar que medios/datos no pasan por el servidor. |
| 4:35-5:00 | Cerrar la llamada y explicar limites: salas de dos participantes, memoria para archivos y STUN sin TURN. |

## Plan de respaldo

Si una red bloquea WebRTC, mostrar el estado de error y explicar que esa red puede necesitar TURN. No afirmar que la llamada funciona si el navegador no muestra una conexion directa. El chat y los archivos requieren que el canal P2P este abierto.

## Cierre

Al finalizar la demostracion local, detener los servicios con `docker compose down`. Adjuntar el video, el informe de investigacion, este manual y la bitacora en la entrega solicitada por el curso.
