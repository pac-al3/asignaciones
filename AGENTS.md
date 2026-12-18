# Instrucciones para trabajar en Atril

Lee `CLAUDE.md` para conocer las reglas y convenciones del proyecto. Los archivos
originales de las skills están en `.claude/skills/`; las entradas equivalentes en
`.agents/skills/` permiten que Codex las descubra y remiten a esos originales.
Tras añadir o cambiar las descripciones de las skills originales, ejecuta
`node herramientas/sincronizar-skills.mjs` para actualizar las entradas de Codex.

Las instrucciones explícitas del usuario y las de mayor prioridad prevalecen sobre
las convenciones y las skills del proyecto.
