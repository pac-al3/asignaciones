---
name: typescript-atril
description: Usa esta guía al modificar o revisar TypeScript, tipos o estructura de código de Atril, especialmente al añadir módulos o cambiar la PWA.
---

# TypeScript y estructura de Atril

- Lee `CLAUDE.md` para las reglas del proyecto. El código de la aplicación está en `src/`; `pnpm build` genera `js/`, que también se guarda en Git para que GitHub Pages funcione sin compilar. Cambia la fuente y regenera la salida, sin editar por separado los archivos generados.
- Mantén los módulos ES con sus rutas de importación `.js` en el código TypeScript: son las rutas que usará el navegador. Los tipos compartidos y las declaraciones del navegador están en `tipos/`; reutilízalos cuando corresponda.
- El compilador de la aplicación usa `strict`. Da tipos concretos al código nuevo y valida los datos externos antes de confiar en ellos; no desactives comprobaciones ni amplíes tipos solo para ocultar errores. Conserva el comportamiento existente cuando hagas cambios de tipos.
- Coloca la lógica de dominio en módulos que puedan probarse sin interfaz; deja el DOM en los módulos de pantalla y el almacenamiento y la sincronización en sus módulos existentes. Sigue las convenciones del código cercano y evita reorganizaciones ajenas al encargo.
- Si añades un módulo usado por la aplicación, incluye su archivo generado en `ARCHIVOS` de `sw.js` para que esté disponible sin conexión. Comprueba también sus dependencias y las pruebas de caché.
- Tras cambiar TypeScript, ejecuta `pnpm build` y `pnpm check`. Este último comprueba los tipos de la aplicación, los trabajadores y las pruebas, además de ejecutar las pruebas y revisar las traducciones. Si el cambio afecta a la interfaz, el modo sin conexión o la sincronización, añade las comprobaciones de navegador o de En línea apropiadas descritas en la skill `probar-atril`. Usa exclusivamente datos ficticios.
