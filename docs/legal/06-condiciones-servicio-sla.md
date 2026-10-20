# Condiciones del servicio y nivel de servicio (SLA)

**BORRADOR — revisión legal obligatoria**

## Servicio
Instancia dedicada de XyonEmpleados (web + app Android) en `https://[cliente].xyonwork.com` o en un
dominio del cliente, con el plan contratado (`docs/compliance/18-planes.md`).

## Disponibilidad
Objetivo mensual: **[99,5 %]** (básico) / **[99,9 %]** (empresa), excluidas ventanas de mantenimiento
anunciadas con [48 h]. Compensación por incumplimiento: [ ] % de la cuota mensual.

## Copias y recuperación
| Plan | Copia | Fuera del servidor | RPO | RTO |
|---|---|---|---|---|
| Básico | Diaria cifrada | No | 24 h | 8 h |
| Profesional | Diaria cifrada | Sí (UE) | 24 h | 4 h |
| Empresa | Cada 6 h (configurable) | Sí (UE) | 6 h | 2 h |

## Soporte
Canal [email/portal]. Respuesta: [24 h laborables] (básico), [8 h] (profesional), [4 h] (empresa).
El soporte no accede a datos personales salvo autorización del cliente para una incidencia concreta.

## Seguridad y datos
Según el contrato de encargado (DPA) y su Anexo I.

## Salida
A la terminación: export completo cifrado en [30] días y borrado según el DPA.

## Responsabilidad
Limitada a [12 meses de cuotas], salvo dolo o culpa grave y lo que la ley no permita limitar.
