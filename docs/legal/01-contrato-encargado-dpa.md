# Contrato de encargado del tratamiento (art. 28 RGPD)

**BORRADOR — revisión legal obligatoria**

Entre **[EMPRESA CLIENTE]**, con NIF [ ], domicilio en [ ] ("el Responsable"), y
**Xyon Platforms** [razón social completa], con NIF [ ], domicilio en [ ] ("el Encargado"), titular
del software XyonWork.

## 1. Objeto
El Encargado presta al Responsable el servicio XyonWork (portal del empleado: registro de
jornada, ausencias, nóminas, documentos, comunicaciones) en una instancia dedicada, y trata por su
cuenta los datos personales necesarios para ello.

## 2. Duración
La del contrato de servicio. Al terminar se aplica la cláusula 12.

## 3. Naturaleza y finalidad
Alojamiento, mantenimiento, copias de seguridad, soporte técnico y operación del servicio. El
Encargado **no** usa los datos para fines propios (analítica, marketing, entrenamiento de modelos).

## 4. Tipos de datos y categorías de interesados
- **Interesados:** personas trabajadoras del Responsable y usuarios que este autorice.
- **Datos:** identificativos y de contacto; puesto y departamento; registro de jornada (horas,
  modalidad oficina/teletrabajo, geolocalización solo en oficina si el Responsable la activa);
  ausencias y vacaciones; nóminas (PDF e importes); justificantes, que pueden contener **datos de
  salud** (art. 9 RGPD); comunicaciones internas; registros de acceso y auditoría.

## 5. Obligaciones del Encargado
a) Tratar los datos solo según instrucciones documentadas del Responsable (este contrato y la
configuración que el Responsable hace en la aplicación).
b) Confidencialidad del personal con acceso.
c) Medidas de seguridad del art. 32 (Anexo I).
d) Subencargados solo con autorización (cláusula 7).
e) Asistir en el ejercicio de derechos (la aplicación permite al trabajador descargar sus datos y
su registro; el Responsable gestiona rectificación y supresión).
f) Asistir en seguridad, notificación de brechas y evaluaciones de impacto.
g) Devolver o suprimir los datos al final (cláusula 12).
h) Poner a disposición la información para demostrar el cumplimiento y permitir auditorías
(cláusula 11).
i) Informar si una instrucción infringe la normativa.
j) **Acceso a los datos solo a petición del Responsable.** El Encargado no tiene cuenta propia en la
instancia. Para soporte, un administrador del Responsable activa en Configuración → Soporte un
acceso temporal (máximo 72 h, con motivo) y entrega al Encargado un código de un solo uso. El
Responsable puede cerrarlo en cualquier momento y consulta en la misma pantalla cada acceso y cada
acción realizada. Fuera de ese acceso, el personal técnico del Encargado solo interviene en la
infraestructura (servidor, base de datos, copias) para mantenimiento, seguridad, incidencias graves o
por obligación legal, sin consultar el contenido de los datos salvo que sea imprescindible, y lo
comunica al Responsable.

## 6. Obligaciones del Responsable
Base jurídica e información a la plantilla (aviso de privacidad); consulta a la representación legal
cuando proceda (registro de jornada, geolocalización); configuración de accesos y roles; decidir si
activa la geolocalización y realizar la DPIA si la activa o trata datos de salud.

## 7. Subencargados
Autorización general a los listados en el Anexo II. Cambios: aviso con [30] días de antelación y
derecho de oposición. El Encargado impone a cada subencargado las mismas obligaciones.

## 8. Transferencias internacionales
Los datos se alojan en la **Unión Europea**. Ninguna transferencia fuera del EEE sin garantías del
capítulo V RGPD y aviso previo al Responsable.

## 9. Brechas de seguridad
Notificación al Responsable **sin dilación indebida y en un máximo de [24/48] horas** desde que se
conozca, con la información del art. 33.3 disponible.

## 10. Copias de seguridad
Copias automáticas cifradas diarias (retención 7 diarias, 4 semanales, 12 mensuales) y, según plan,
copia fuera del servidor en la UE. Pruebas de restauración periódicas.

## 11. Auditorías
Información técnica bajo petición; auditoría in situ con preaviso de [30] días, una vez al año salvo
brecha, a cargo del Responsable.

## 12. Fin del contrato
Entrega de un **export completo cifrado** en un plazo de [30] días y supresión de la instancia y de
las copias tras [90] días, salvo obligación legal de conservación, con certificado de borrado.

## Anexo I — Medidas de seguridad (resumen verificable)
- Instancia y base de datos dedicadas por cliente; secretos únicos.
- HTTPS (HSTS), CSP, cabeceras de seguridad; sesión web en cookie HttpOnly; protección CSRF.
- Verificación en dos pasos obligatoria para administradores; revocación de sesiones.
- Nóminas y justificantes cifrados en reposo (AES-256-GCM); contraseña para abrir nóminas.
- Campos sensibles cifrados en la base de datos (AES-256-GCM): teléfono, dirección y contacto de
  emergencia, importes de nómina, justificaciones de retraso, motivos de ajuste y notas de horario.
  No se cifran email, nombre, departamento ni horas de fichaje (necesarios para el servicio).
- Acceso de soporte del Encargado solo con código temporal emitido por el Responsable, revocable y
  registrado en su totalidad; la sesión de soporte no puede exportar la base de datos ni ampliar su acceso.
- Registro de jornada con historial inalterable y cadena de integridad.
- Auditoría inalterable de accesos y acciones sensibles.
- Copias cifradas, retención y prueba de restauración.
- Contraseñas con hash bcrypt; política de 12+ caracteres.

## Anexo II — Subencargados
Ver `07-subencargados.md`.

Firmas: ______________________ (Responsable) ______________________ (Encargado)
