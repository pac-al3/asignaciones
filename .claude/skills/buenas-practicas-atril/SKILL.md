---
name: buenas-practicas-atril
description: Aplica buenas prácticas al implementar o revisar cambios en Atril, especialmente cuando afectan a datos, sincronización, seguridad o funcionamiento sin conexión.
---

# Buenas prácticas para Atril

- Conserva las reglas del proyecto en `CLAUDE.md` y utiliza la skill `typescript-atril` para los cambios de código y estructura.
- Agrupa el código por función y separa sus responsabilidades cuando ayude: interfaz, reglas y acceso a datos. Mantén en `comun` solo lo compartido; evita dependencias innecesarias entre funciones.
- Haz cambios acotados y conserva el comportamiento existente. Usa tipos concretos en el código nuevo, valida los datos que entran desde archivos, navegador y red, y trata explícitamente errores y estados sin conexión.
- Protege los datos reales: las pruebas usan datos ficticios; no incluyas datos personales ni secretos en el repositorio. Mantén el cifrado en el dispositivo y comprueba los permisos en el servidor, no solo en la interfaz.
- No cambies formatos guardados, claves locales o protocolo de sincronización sin contemplar compatibilidad y migraciones. Verifica que una actualización desde una versión anterior conserve datos y permita trabajar sin conexión.
- Para cada cambio, ejecuta las comprobaciones pertinentes y añade pruebas que cubran comportamiento y fallos relevantes. Para una revisión de PWA o sincronización, usa también `probar-atril`; comunica las comprobaciones que no puedan ejecutarse.
