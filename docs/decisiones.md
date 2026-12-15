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
13. **Faltas justificadas no cuentan.** El riesgo y la suspensión solo consideran faltas `anulada = false` y `justificada = false`; un permiso autorizado marca la falta como justificada.
14. **Planificador protegido en pruebas.** `SCHEDULER_ENABLED` permite apagarlo y la aplicación lo omite automáticamente bajo pytest para no arrancar jobs durante los `TestClient`.
15. **Usuarios administrados por superadmin.** Las altas y ediciones de cuentas quedan en `superadmin`; `admin` puede consultarlas. Un usuario `cafeteria` siempre requiere `cafeteria_id`.
16. **Días inhábiles dentro del periodo.** El rango debe estar contenido en el periodo; el planificador los omite y se administran desde Calendario con auditoría.
17. **Reporte PDF por periodo.** WeasyPrint genera el PDF con filtros opcionales de cafetería y parcial; las faltas anuladas o justificadas no cuentan como riesgo.
18. **Casos sin tabla nueva.** La pantalla de Casos se alimenta en solo lectura de `intentos_verificacion`, conservando el detalle de intentos fallidos y duplicados sin duplicar información.
19. **Horarios por cafetería.** `horarios_cafeteria` guarda la ventana de desayuno y comida de cada cafetería. El planificador crea un job por horario y usa el horario global como respaldo; la terminal valida la misma ventana antes de registrar.
20. **Confirmar baja en una operación.** La alerta de baja se atiende al cancelar la beca; descartar solo marca la alerta como atendida y conserva la beca.
21. **Rechazo de permisos sin columnas nuevas.** El rechazo cambia el estatus del permiso y registra auditoría; no modifica la falta ni agrega campos.
22. **Parámetros faciales y de terminal informativos.** La configuración de la interfaz muestra esos valores solo como referencia; no se persisten en la base de datos.
