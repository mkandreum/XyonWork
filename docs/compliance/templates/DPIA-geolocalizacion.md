# DPIA — Geolocalización en fichajes

**Estado:** plantilla · **Revisión:** DPO/abogado/a · **Fecha:** 2026-10-19

> Evaluación de impacto relativa a la protección de datos (art. 35 RGPD) para el uso de
> geolocalización en el registro de jornada. El cliente es el responsable; Xyon asiste.
> Esta plantilla debe completarse con la realidad de cada cliente.

## 1. Descripción del tratamiento

| Campo | Contenido |
|---|---|
| Responsable | [Cliente] |
| Encargado | [Xyon Platforms] |
| Actividad | Registro de jornada con geolocalización |
| Sistema | XyonWork web/Android |
| Datos | Latitud, longitud, precisión, timestamp, usuario, tipo de fichaje |
| Interesados | Empleados que fichan |
| Finalidad | Verificar presencia en centro de trabajo y cumplir registro horario |
| Base jurídica | ET 34.9 / RDL 8/2019; contrato; interés legítimo si se justifica |
| Destinatarios | Cliente, managers autorizados, Xyon (soporte), backups |
| Transferencias | [Proveedor hosting/backups] |
| Retención | Ubicación: `GEO_RETENTION_DAYS` (30 días por defecto, borrado automático); hora del fichaje: 4 años |
| Alcance configurado | Configuración → Ubicación: [general / departamentos / personas] en [oficina / teletrabajo] |

> **Teletrabajo:** registrar la ubicación en teletrabajo trata datos del domicilio. Solo debe activarse
> si se justifica aquí que es imprescindible y proporcionado, con información a la plantilla y a la
> representación legal (art. 90 LOPDGDD, art. 17 Ley 10/2021). Por defecto está desactivado y, sin
> configuración, la aplicación no toma la ubicación en ninguna modalidad (salvo departamentos con
> ubicación de oficina ya configurada, en oficina).

## 2. Necesidad y proporcionalidad

Responder:

1. ¿Es imprescindible la ubicación para el control horario o basta el fichaje?
2. ¿Se usa para verificar presencia, para vigilancia continua o para evaluar desempeño?
3. ¿Hay alternativas menos invasivas (fichaje en terminal, IP, horario)?
4. ¿Se recoge también fuera de la jornada?
5. ¿Se guarda la ubicación exacta o solo una zona?
6. ¿Durante cuánto tiempo?
7. ¿Quién puede verla?
8. ¿Se informa al trabajador y se consulta a representantes?
9. ¿Se ha hecho prueba piloto y evaluación de impacto?
10. ¿Se puede desactivar por puesto o por empleado?

Criterios de proporcionalidad:

- finalidad legítima y explícita;
- datos adecuados y limitados;
- retención mínima;
- acceso restringido;
- alternativa sin GPS;
- información y consulta;
- no vigilancia continua;
- no decisiones disciplinarias automáticas.

## 3. Riesgos

| Riesgo | Probabilidad | Impacto | Nivel |
|---|---|---|---|
| Vigilancia excesiva | Media | Alto | Alto |
| Acceso no autorizado | Media | Alto | Alto |
| Uso para fines no previstos | Media | Alto | Alto |
| Retención excesiva | Alta | Medio | Alto |
| Transferencia internacional | Media | Medio | Medio |
| Error de ubicación/precisión | Media | Medio | Medio |
| Presión sobre el trabajador | Media | Alto | Alto |
| Represalias por negarse | Baja | Alto | Medio |
| Fuga en backup | Baja | Alto | Medio |

## 4. Medidas

### Organizativas

- Política de uso de geolocalización.
- Información al trabajador.
- Consulta con representantes.
- Autorización por roles.
- Prohibición de uso disciplinario automático.
- Retención y borrado.
- Formación a managers.
- Auditoría de accesos.
- Procedimiento de reclamaciones.

### Técnicas

- GPS opcional por configuración.
- Redondeo de precisión.
- Cifrado en tránsito/reposo.
- Acceso restringido.
- Registro de auditoría.
- Borrado automático.
- Backups cifrados.
- No incluir ubicación en informes innecesarios.
- No enviar a terceros.

### Alternativas

- Fichaje sin GPS.
- Código QR/NFC en centro.
- Terminal físico.
- Validación por IP de red corporativa.

## 5. Consulta

- DPO: [nombre/fecha].
- Representantes: [fecha/acta].
- Trabajadores: [comunicación].
- Proveedor: [DPA].

## 6. Decisión

- [ ] Aprobado con medidas.
- [ ] Aprobado solo para puestos concretos.
- [ ] Rechazado por desproporcionado.
- [ ] Pendiente de cambios.

## 7. Revisión

- Fecha: [ ]
- Responsable: [ ]
- Próxima revisión: [ ]
- Cambios que obligan a revisar: nueva finalidad, nuevo proveedor, nueva tecnología,
  incidente, cambio legal.

## 8. Anexos

- Aviso de privacidad.
- Acta de consulta.
- Configuración técnica.
- Contrato/DPA.
- Registro de accesos.
