# Auditoría de diseño UI/UX: secciones, menús, botones, animación y háptica

**Fecha:** 2026-10-21 · Web (`xyonwork`) y app Android (`xyonworkapp`), rama `audit/fichaje-hardening`.
**Criterios:** lista de verificación de *UI/UX Pro Max* (`nextlevelbuilder/ui-ux-pro-max-skill`, ~138 k estrellas, MIT;
usada solo como referencia de lectura, sin instalar ni ejecutar sus scripts), WCAG 2.2 AA y Material 3 (48 dp).
**Método:** análisis automático en el navegador a 375 px sobre 9 pantallas (objetivos táctiles, nombres accesibles,
contraste, etiquetas, encabezados, texto pequeño, desbordes), recorrido visual de todos los paneles de empleado,
responsable y administrador, y lectura del código de navegación, animación y háptica.
**Límite:** no hay dispositivo físico: la vibración real y TalkBack no se han podido sentir/escuchar; se revisó el código.

## 1. Resumen
El sistema visual (papel/tinta, lima, coral, lila; bordes gruesos; tipografía Inter Tight) es coherente y reconocible, y
la interacción tiene detalles de calidad (muelles, cápsula de navegación, ráfaga al fichar). Los problemas eran de
**tamaño táctil, contraste, semántica accesible y consistencia de la háptica**, no de identidad visual.

| Área | Antes | Después |
|---|---|---|
| Objetivos táctiles < 44 px en móvil (por pantalla) | 3–37 | **0** (calendario: celdas de día de 39×44 px, ver §3) |
| Controles sin nombre accesible | 0 | 0 |
| Contrastes < 4,5:1 (texto normal) | 1–3 por pantalla | pendientes solo 3 menores (§3) |
| Encabezado `h1` ausente | 1 pantalla | 0 |
| Campos sin etiqueta asociada | 3 (Perfil) | 0 |
| Texto < 12 px | 11 px en insignias | 12 px mínimo |

## 2. Hallazgos y correcciones

### Menú y navegación
| Hallazgo | Estado |
|---|---|
| **«Calendario» y «Ausencias» usaban casi el mismo icono** (dos calendarios) en la cápsula móvil y en la barra lateral: había que leer para distinguirlos. | **Corregido:** Ausencias = avión (el mismo del panel de Inicio); Solicitudes (admin) = portapapeles. |
| El menú «Más» (móvil) y el menú de usuario no se cerraban con **Escape**. | **Corregido** |
| Sin enlace **«Saltar al contenido»** para teclado en una página con menú lateral. | **Corregido** (`#main`) |
| App: la barra inferior no anunciaba «pestaña, seleccionada» a TalkBack. | **Corregido** (`Role.Tab` + `selected`) |
| Cápsula móvil solo con iconos (sin texto). Tiene `aria-label` y `title`, y es la misma pauta que la app nativa. | Decisión de producto: valorar mostrar la etiqueta de la pestaña activa |

### Botones y controles
| Hallazgo | Estado |
|---|---|
| Cabecera móvil (tema, notificaciones, avatar, logo) de 36–40 px; pestañas segmentadas de 38–40 px; «Cancelar solicitud» y «Leer más» de 20–28 px; campos de 38 px. | **Corregido** con una regla global para pantallas táctiles: 44 px mínimo (los botones de solo icono también de ancho). |
| Interruptores del Perfil: casilla invisible sin nombre accesible ni estado. | **Corregido:** componente `Switch` (`role="switch"`, nombre, descripción, 44 px, teclado). |
| Botón «Aprobar» (responsable) con 3,3:1; texto inactivo del selector Oficina/Casa con 3,8:1. | **Corregido** |
| Tarjeta de horas con «46:02 h» partida en dos líneas en móvil. | **Corregido** |
| App: botones «Atrás» de 44/46 dp (Material pide 48). | **Corregido** (48 dp) |
| Campo de teléfono sin `inputmode`/`autocomplete`, etiquetas no vinculadas. | **Corregido** |

### Animación
| Hallazgo | Estado |
|---|---|
| Respeta `prefers-reduced-motion` (CSS y animaciones en JS). | ✅ ya estaba bien |
| El fondo «aurora» de toda la app animaba a 30 fps con un render de React por fotograma, siempre. La guía recomienda movimiento continuo solo para indicadores de carga. | **Mejorado:** 12 fps (imperceptible a esa velocidad, 60 % menos renders y batería); sigue pausándose con la pestaña oculta. |
| Entrada de página y filas con cascada: acorde a la marca, se anula con movimiento reducido. | ✅ |

### Háptica
La guía dice: *vibrar en confirmaciones y acciones importantes, no en cada toque*, y ofrecer control al usuario.
| Hallazgo | Estado |
|---|---|
| Web: sin ajuste ni respeto de movimiento reducido. Solo vibra en acciones (fichar, aprobar, rechazar, guardar, error): ya cumple el criterio. | **Corregido:** ajuste «Vibración» en Perfil (solo si el dispositivo vibra) y desactivada con movimiento reducido. |
| App: tick en **cada** toque (decisión de la 7.4) y sin interruptor propio. | **Corregido:** ajuste «Vibración» en Perfil que gobierna *toda* la háptica (barra, botones, interruptores, fichaje); además sigue valiendo el ajuste del sistema. Se mantiene el comportamiento por defecto. |
| Patrón de fichaje (confirmar/rechazar del sistema Android 11+) y tick ligero: coherentes. | ✅ |

### Formularios, feedback y estados vacíos (revisión)
Etiquetas visibles, errores específicos junto al campo, avisos que se cierran solos en 3–4 s, estados vacíos con
mensaje y acción, confirmación antes de borrar (con motivo obligatorio): **bien**. Se corrigieron las excepciones
detectadas (Perfil y categorías en inglés en Comunicados, ver auditoría anterior).

## 3. Pendiente / recomendaciones
1. Celdas de día del calendario móvil: 39×44 px (cuadrícula de 7). Cumple WCAG 2.2 (24 px) pero queda por debajo de 44;
   alternativa: pasar a vista de lista en < 360 px.
2. Contrastes menores: iniciales de avatar (4,2:1), placeholder «–» (3,3:1), texto de ayuda gris claro.
3. Pestañas de «Gestión de equipo» y de «Ajustes» con estilo antiguo (subrayado azul) y barra que se corta sin indicio
   de desplazamiento: llevarlas al patrón de píldoras de la marca.
4. Etiqueta visible en la pestaña activa de la cápsula móvil.
5. Probar en dispositivo real: sensación de la vibración (duraciones 10–60 ms) y lectura con TalkBack/VoiceOver.
