# Atril (versión web)

App para preparar la reunión **Vida y Ministerio Cristianos**: programa del mes, reparto automático de partes,
avisos, PDF del programa, hojitas S-89, recordatorios por WhatsApp, servicios (acomodadores, micros, vídeo, sonido,
plataforma, oración, lectura de La Atalaya) y Equilibrio (cuánto sale cada uno).

- Funciona en Android, iPhone, iPad, Mac y Windows (se instala desde el navegador): https://mi-atril.github.io/
- La dirección antigua, https://pac-al3.github.io/asignaciones/, sigue disponible pero queda congelada para las instalaciones que ya la usan. Para una instalación nueva, usa Mi-Atril.
- **En línea**: cada congregación tiene su espacio compartido (Supabase). Los datos van **cifrados** desde el
  dispositivo con una clave que sale del código de invitación: el servidor no puede leerlos.
- Las versiones nuevas se publican manualmente; una vez publicadas, las instalaciones se actualizan al abrir Atril.

## Desarrollo local

Con Node.js 22 y pnpm 10.33.4, instala las dependencias y arranca el servidor desde la raíz del proyecto.

```bash
pnpm install
pnpm dev
```

Abre [Atril en local](http://127.0.0.1:5173/). Para probar la instalación y la caché sin conexión, usa
`pnpm dev:pwa` y abre [Atril en modo PWA](http://127.0.0.1:5174/).

- `pnpm build` compila los módulos de `src/` a `js/`. Los archivos compilados se guardan en Git para que GitHub Pages y la PWA sigan funcionando directamente.
- El código de `src/` se agrupa por función; los módulos de la raíz mantienen la compatibilidad con las rutas anteriores. Añade los archivos nuevos de `js/` a la lista de caché de `sw.js`.
- `pnpm dev` y `pnpm dev:pwa` recompilan al cambiar los módulos TypeScript. Edita `src/` y ejecuta `pnpm build` antes de guardar los cambios de `js/`.
- `pnpm test` ejecuta las pruebas de Node, incluidas las de la caché.
- `pnpm check` comprueba los tipos, ejecuta las pruebas y verifica las traducciones.

Las pruebas de navegador y de En línea se describen en [CLAUDE.md](CLAUDE.md).
