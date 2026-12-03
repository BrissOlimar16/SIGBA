# Decisiones de diseño

1. **Sin InsightFace en producción.** El código es MIT, pero los modelos preentrenados (`buffalo_l`) son solo para uso no comercial.
2. **YuNet + SFace + MiniFASNet.** Licencias permisivas, CPU, sin descargas en tiempo de ejecución.
3. **Modelos versionados en el repositorio.** El sistema no depende de servidores de terceros.
4. **HTTPS interno.** El navegador exige HTTPS para usar la cámara fuera de localhost.
5. **bytea y no pgvector.** 300 a 500 alumnos, verificación 1:1.
6. **La sexta falta no cancela sola.** La beca pasa a `pendiente_baja` y un Admin confirma.
7. **Umbrales provisionales.** `FACE_MATCH_THRESHOLD=0.50` sigue vigente hasta calibrar con ~20 personas (`scripts/calibrar.py`).
8. **Detector YuNet a 960 px.** Las fotos grandes se redimensionan antes de detectar y las coordenadas se reescalan; `CONFIANZA_DETECCION=0.9`.
9. **Lector local.** El código de 10 dígitos se resuelve contra `estudiantes` y `credenciales` de SIGBA; no se depende del `rfid` del snapshot universitario.
10. **Retención mínima.** El embedding se elimina al revocar el consentimiento `v1`, al dar de baja al estudiante o al marcarlo inactivo por `PATCH`.
11. **Sin fotos crudas en el backend.** El enrolamiento procesa las imágenes en memoria y persiste únicamente el embedding `float32` de 128 dimensiones.
12. **Asistencia final única.** Se mantiene `UNIQUE (beca_id, fecha, tipo_servicio_id)`; la fila final registra `metodo_identificacion`, `similitud` y `liveness_score`.
