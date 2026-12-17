#!/usr/bin/env python3
"""Pone la versión en la fuente y el service worker. Después ejecuta pnpm build."""
import re, sys, pathlib
v = sys.argv[1]
raiz = pathlib.Path(__file__).resolve().parent
for f, patron in (("src/config.ts", r'export const VERSION = "[^"]+";'), ("sw.js", r'const VERSION = "[^"]+";')):
    p = raiz / f
    s = p.read_text(encoding="utf-8")
    nuevo = patron.split('"')[0] + f'"{v}";'
    s2 = re.sub(patron, nuevo, s)
    assert s2 != s or nuevo in s, f
    p.write_text(s2, encoding="utf-8")
print("versión", v, "— ejecuta pnpm build")
