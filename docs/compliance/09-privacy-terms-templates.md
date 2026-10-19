# 09 — Políticas, avisos y términos

**Estado:** borrador · **Revisión legal:** obligatoria antes de publicar

> Los textos de este documento son **estructuras y borradores**, no documentos legales
> finales. Un abogado/a debe adaptarlos a la sociedad, el servicio y los clientes.

## 1. Documentos necesarios

| Documento | Destinatario | Dónde publicar |
|---|---|---|
| Aviso legal LSSI | Visitantes/web | Web |
| Política de privacidad web | Visitantes/clientes | Web |
| Política de cookies | Visitantes | Web |
| Términos y condiciones | Cliente | Web/contrato |
| DPA | Cliente | Anexo contrato |
| Anexo de seguridad | Cliente | Anexo DPA |
| Lista de subencargados | Cliente | Web/trust center |
| Aviso de privacidad para empleados | Empleados del cliente | App/web del empleado |
| Política de retención | Cliente | Anexo |
| Procedimiento de derechos | Interesados | Web |
| Plan de incidentes | Cliente | Anexo/trust center |
| Data Safety | Google Play | Play Console |
| Política de privacidad de la app | Usuarios Android | Play/Web |

## 2. Aviso legal (LSSI)

Debe incluir:

- denominación social;
- NIF;
- domicilio;
- email y teléfono;
- datos registrales si aplica;
- actividad;
- condiciones de uso;
- propiedad intelectual;
- responsabilidad;
- enlaces;
- legislación aplicable;
- resolución de conflictos.

Placeholders:

```
[RAZÓN SOCIAL]
[NIF]
[DOMICILIO]
[EMAIL]
[TELÉFONO]
[REGISTRO MERCANTIL]
```

## 3. Política de privacidad web

Secciones:

1. Responsable del tratamiento.
2. Datos que recogemos.
3. Finalidades y bases jurídicas.
4. Plazos de conservación.
5. Destinatarios y subencargados.
6. Transferencias internacionales.
7. Derechos.
8. Seguridad.
9. Cookies.
10. Menores.
11. Cambios.
12. Contacto/DPO.

Distinguir:

- visitantes de la web;
- contactos comerciales;
- clientes;
- empleados del cliente (Xyon es encargado, no responsable).

## 4. Política de cookies

| Cookie/localStorage | Tipo | Finalidad | Duración | Consentimiento |
|---|---|---|---|---|
| `token` | Técnica | Sesión autenticada | Sesión/1 día | No (estrictamente necesaria) |
| `user` | Técnica | Datos de sesión | Sesión | No |
| `asset_version` | Técnica | Versión de assets | Persistente | No |
| Tema/color | Preferencia | UI | Persistente | No |
| Analítica | No esencial | Métricas | — | Sí |
| Publicidad | No esencial | Marketing | — | Sí |

Si no hay analítica/publicidad, el banner puede no ser necesario, pero debe haber
información clara. Si se añade Google Analytics, Hotjar, mapas o vídeos, sí.

## 5. Términos y condiciones (B2B)

Secciones:

1. Partes y objeto.
2. Alta y cuenta.
3. Planes, precios y facturación.
4. Uso aceptable.
5. Obligaciones del cliente.
6. Datos personales/DPA.
7. Propiedad intelectual.
8. Disponibilidad/SLA.
9. Soporte.
10. Backups y continuidad.
11. Seguridad.
12. Subencargados.
13. Confidencialidad.
14. Responsabilidad.
15. Indemnidad.
16. Suspensión/terminación.
17. Salida y exportación.
18. Modificaciones.
19. Ley y jurisdicción.
20. Anexos.

Cláusulas específicas:

- el cliente es responsable de la licitud de los datos;
- Xyon no usa datos para fines propios;
- el cliente debe informar a empleados y consultar a representantes;
- límites de responsabilidad;
- SLA y créditos;
- causa de fuerza mayor;
- plan de salida.

## 6. Aviso de privacidad para empleados

Modelo breve (el cliente lo adapta y publica):

```
[EMPRESA] trata tus datos para gestionar la relación laboral, el registro de jornada,
las nóminas, las vacaciones y las comunicaciones internas.

Base jurídica: ejecución del contrato, obligaciones legales y, cuando proceda,
consentimiento o interés legítimo.

Datos: identificativos, laborales, fichajes, nóminas, ausencias y, si los aportas,
justificantes. [Si aplica] ubicación al fichar.

Conservación: durante la relación laboral y los plazos legales (por ejemplo, 4 años para
el registro de jornada y obligaciones fiscales).

Destinatarios: [EMPRESA], proveedores de nóminas, [XYON] como encargado, y autoridades
cuando sea obligatorio.

Derechos: acceso, rectificación, supresión, limitación, portabilidad y oposición.
Contacto: [EMAIL/DPO].

Puedes consultar la información completa en [URL].
```

Adaptar según:

- geolocalización;
- datos de salud;
- teletrabajo;
- convenio;
- representantes.

## 7. DPA (estructura)

Ver [`03-roles-dpa.md`](03-roles-dpa.md). Anexos:

- Anexo I: datos y finalidades.
- Anexo II: medidas de seguridad.
- Anexo III: subencargados.
- Anexo IV: SCC/TIA si aplica.
- Anexo V: SLA/soporte.

## 8. Anexo de medidas de seguridad

Incluir:

- control de acceso y MFA;
- cifrado en tránsito/reposo;
- segregación de clientes;
- backups cifrados;
- registro de auditoría;
- gestión de vulnerabilidades;
- respuesta a incidentes;
- formación;
- gestión de proveedores;
- continuidad;
- borrado seguro.

No prometer controles que no existen. Marcar `Pendiente` hasta implementarlos.

## 9. SLA y soporte

Definir:

- horario y canal;
- tiempos de respuesta;
- disponibilidad objetivo;
- mantenimiento;
- escalado;
- créditos;
- exclusiones;
- contacto de seguridad.

## 10. Google Play Data Safety

Declarar:

- datos recogidos: identificadores, nombre, email, información laboral, ubicación
  (si se usa), archivos, diagnósticos;
- finalidad;
- cifrado en tránsito;
- eliminación;
- compartición con terceros;
- permisos;
- prácticas de seguridad.

La política de privacidad debe ser pública y accesible sin login.

## 11. Procedimiento de derechos

1. Canal: `[EMAIL]`.
2. Verificación de identidad.
3. Registro.
4. Plazo: 1 mes (prorrogable 2).
5. Coordinación con el cliente si Xyon es encargado.
6. Respuesta.
7. Excepciones legales.
8. Documentación.

## 12. Checklist de publicación

- [ ] Sociedad y datos LSSI.
- [ ] Política de privacidad.
- [ ] Aviso legal.
- [ ] Cookies.
- [ ] Términos.
- [ ] DPA.
- [ ] Anexo de seguridad.
- [ ] Subencargados.
- [ ] Aviso para empleados.
- [ ] Retención.
- [ ] Derechos.
- [ ] Data Safety.
- [ ] Revisión legal.
- [ ] Fecha de última actualización.
