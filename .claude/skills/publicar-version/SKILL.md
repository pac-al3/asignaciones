---
name: publicar-version
description: Publica una versión nueva de la web de Atril (número de versión, novedades, valenciano, tutorial, pruebas, commit y push). Úsala siempre que un cambio de la app esté listo para que lo veal dueño del proyecto.
---

# Publicar una versión de Atril (web)

1. **Número**: mira la última en `novedades.json` (`versiones`) y súmale uno al último número (1.0.43 → 1.0.44).
2. **Novedades** en `novedades.json` → `versiones["1.0.44"] = {"es": [...], "va": [...]}`.
   Frases cortas, pensadas paral dueño del proyecto: qué va a notar él, no cómo está hecho.
3. **Valenciano**: `node pruebas/faltan.mjs`. Si lista textos, añádelos a `src/idiomas/va.ts` y ejecuta `pnpm build`,
   en valenciano normativo de la zona («este», «eixir», «ací»…) como el resto del archivo.
4. **Tutorial** (`src/aplicacion/tutorial.ts`, lista `GUIA`): cada cosa nueva o cambiada lleva su paso con `desde: "1.0.44"`,
   `pagina`, `sel` (selectores; el primero que exista) y `titulo`/`texto` cortos. Si es un tema nuevo, añádelo a `TEMAS`.
   Los textos también van al valenciano (paso 3).
5. **Archivos nuevos** en `js/` o `vendor/`: añádelos a `ARCHIVOS` de `sw.js`.
6. `python3 version.py 1.0.44` y `pnpm build`.
7. **Pruebas**: usa la skill **probar-atril**. Si algo falla, arréglalo antes de seguir.
8. **Privacidad**: `git diff --stat` y revisa que no hay datos reales ni el código de acceso (ver CLAUDE.md).
9. **Commit y push**:
   ```bash
   git add -A
   git -c user.name="pac-al3" -c user.email="pac-al3@users.noreply.github.com" commit -m "1.0.44: <resumen>"
   git push
   ```
10. **Publicación** en https://mi-atril.github.io/ (el push a `main` no publica por sí solo). Si no hay otra en marcha:
    ```bash
    gh api -X POST repos/mi-atril/mi-atril.github.io/actions/workflows/publicar.yml/dispatches -f ref=main
    gh api "repos/mi-atril/mi-atril.github.io/actions/runs?per_page=1" --jq '.workflow_runs[0]|[.status,.conclusion]'
    ```
    Tarda unos 15 minutos. Está publicada cuando pone `completed` y `success`; si falla, la web sigue con la versión
    anterior: mira el registro y arréglalo. La rama `web-antigua` no se toca.
11. **Cuéntaselo al dueño del proyecto** en pocas líneas: qué cambia, cómo verlo y si tiene que hacer algo
    (las apps se actualizan solas al abrirlas).
