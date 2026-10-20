# Política de cookies y almacenamiento local

**BORRADOR — revisión legal recomendada**

La aplicación **no usa cookies de analítica, publicidad ni de terceros** y no carga recursos de
terceros (fuentes y avatares se sirven desde el propio servidor). Por eso no muestra banner de
consentimiento: solo usa elementos técnicos exentos (art. 22.2 LSSI).

| Nombre | Tipo | Finalidad | Duración |
|---|---|---|---|
| `xyon_session` | Cookie propia, HttpOnly, Secure, SameSite=Strict | Mantener la sesión iniciada | 24 horas |
| `user`, `sessionExp` | Almacenamiento local | Datos básicos de tu perfil y caducidad de la sesión | Hasta cerrar sesión |
| `theme_<id>`, `color_<id>` | Almacenamiento local | Tema claro/oscuro y color elegidos | Persistente |
| `xyon.sidebarCollapsed` | Almacenamiento local | Preferencias de la interfaz (menú plegado) | Persistente |
| `pendingNotifyId` | Almacenamiento de sesión | Abrir la noticia enlazada desde un aviso | Sesión |
| `reloaded_for_version` | Almacenamiento de sesión | Evitar recargas repetidas al actualizar la app | Sesión |
| `rememberedEmail` | Almacenamiento local | "Recordarme" en el login (solo si lo marcas) | Hasta desmarcarlo |
| `workMode` | Almacenamiento local | Última modalidad elegida al fichar (oficina/casa) | Persistente |
| `asset_version` | Almacenamiento local | Detectar nuevas versiones de la app | Persistente |

App Android: guarda la sesión cifrada con el almacén de claves del dispositivo y una caché local
para el modo sin conexión, que se borra al cerrar sesión.
