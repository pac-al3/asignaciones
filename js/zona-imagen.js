// 1.0.73: la zona dibujada en la imagen del mapa de un territorio (sin nada de pantalla: se prueba sin navegador).
// ---------------------------------------------------------------- 1. el contorno en la imagen
/** Las zonas dibujadas en la imagen ({data, width, height}): [{ puntos: [[x, y]…], area }], de la más grande a la más pequeña.
 *  El contorno es rojo fuerte (en las tarjetas, rgb(200,60,55)) y el relleno, rosa transparente. */
export function zonasDeImagen({ data, width: W, height: H }) {
    const N = W * H;
    const borde = new Uint8Array(N), rojizo = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
        const r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2], d = r - Math.max(g, b);
        if (d > 95 && r > 140)
            borde[i] = 1;
        if (d > 30 && r > 95)
            rojizo[i] = 1;
    }
    const muro = dilatar(borde, W, H, 1);
    // lo que no se alcanza desde el filo de la imagen sin cruzar el contorno, está dentro
    const fuera = inundar(muro, W, H);
    let comps = componentes((i) => !muro[i] && !fuera[i], W, H)
        .filter((c) => c.length > N * 0.0015 && c.reduce((k, i) => k + rojizo[i], 0) > c.length * 0.5);
    // si el contorno no se cierra (o no hay), lo rosa: la mancha más grande, con sus huecos tapados
    if (!comps.length) {
        comps = componentes((i) => rojizo[i], W, H).filter((c) => c.length > N * 0.004).slice(0, 3);
        comps = comps.map((c) => { const m = new Uint8Array(N); for (const i of c)
            m[i] = 1; const f = inundar(m, W, H); const r = []; for (let i = 0; i < N; i++)
            if (!f[i])
                r.push(i); return r; });
    }
    const res = [];
    for (const c of comps) {
        const m = new Uint8Array(N);
        for (const i of c)
            m[i] = 1;
        const m2 = dilatar(m, W, H, 1); // hasta la mitad del contorno
        const pts = contorno(m2, W, H);
        if (pts.length < 3)
            continue;
        res.push({ puntos: simplificar(pts, 1.2), area: c.length });
    }
    return res.sort((a, b) => b.area - a.area);
}
function dilatar(m, W, H, r) {
    const o = new Uint8Array(m);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            if (!m[y * W + x])
                continue;
            for (let dy = -r; dy <= r; dy++)
                for (let dx = -r; dx <= r; dx++) {
                    const xx = x + dx, yy = y + dy;
                    if (xx >= 0 && yy >= 0 && xx < W && yy < H)
                        o[yy * W + xx] = 1;
                }
        }
    return o;
}
/** Lo que se alcanza desde el filo sin pisar lo marcado. */
function inundar(muro, W, H) {
    const f = new Uint8Array(W * H), cola = new Int32Array(W * H);
    let a = 0, z = 0;
    const meter = (i) => { if (!muro[i] && !f[i]) {
        f[i] = 1;
        cola[z++] = i;
    } };
    for (let x = 0; x < W; x++) {
        meter(x);
        meter((H - 1) * W + x);
    }
    for (let y = 0; y < H; y++) {
        meter(y * W);
        meter(y * W + W - 1);
    }
    while (a < z) {
        const i = cola[a++], x = i % W;
        if (x > 0)
            meter(i - 1);
        if (x < W - 1)
            meter(i + 1);
        if (i >= W)
            meter(i - W);
        if (i < W * (H - 1))
            meter(i + W);
    }
    return f;
}
/** Las manchas (4-vecinos) de los píxeles que cumplen `si`, de la más grande a la más pequeña. */
function componentes(si, W, H) {
    const vista = new Uint8Array(W * H), res = [];
    for (let s = 0; s < W * H; s++) {
        if (vista[s] || !si(s))
            continue;
        const c = [s];
        vista[s] = 1;
        for (let k = 0; k < c.length; k++) {
            const i = c[k], x = i % W;
            for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
                if (j < 0 || j >= W * H || vista[j] || !si(j))
                    continue;
                vista[j] = 1;
                c.push(j);
            }
        }
        res.push(c);
    }
    return res.sort((a, b) => b.length - a.length);
}
/** El borde de una mancha (recorrido de Moore), como [[x, y]…] en el sentido de las agujas del reloj. */
function contorno(m, W, H) {
    const en = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x];
    let s = -1;
    for (let i = 0; i < W * H; i++)
        if (m[i]) {
            s = i;
            break;
        }
    if (s < 0)
        return [];
    const sx = s % W, sy = Math.floor(s / W);
    const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const pts = [[sx, sy]];
    let x = sx, y = sy, d = 6; // se llega «desde arriba»
    for (let paso = 0; paso < 4 * W * H; paso++) {
        let hallado = false;
        for (let k = 0; k < 8; k++) {
            const nd = (d + 6 + k) % 8, nx = x + DIR[nd][0], ny = y + DIR[nd][1];
            if (en(nx, ny)) {
                x = nx;
                y = ny;
                d = nd;
                hallado = true;
                break;
            }
        }
        if (!hallado || (x === sx && y === sy))
            break;
        pts.push([x, y]);
    }
    return pts.map(([px, py]) => [px + 0.5, py + 0.5]);
}
/** Quita los puntos que sobran (Douglas-Peucker), con una tolerancia en píxeles. */
function simplificar(pts, tol) {
    if (pts.length < 4)
        return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const pila = [[0, pts.length - 1]];
    while (pila.length) {
        const [a, b] = pila.pop();
        let dmax = 0, k = -1;
        const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        for (let i = a + 1; i < b; i++) {
            const [px, py] = pts[i];
            let u = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
            u = Math.max(0, Math.min(1, u));
            const dd = Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
            if (dd > dmax) {
                dmax = dd;
                k = i;
            }
        }
        if (k > 0 && dmax > tol) {
            keep[k] = 1;
            pila.push([a, k], [k, b]);
        }
    }
    return pts.filter((_, i) => keep[i]);
}
/** El centro (de masas) de un polígono en píxeles. */
export function centroPx(p) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < p.length; i++) {
        const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], f = x0 * y1 - x1 * y0;
        a += f;
        cx += (x0 + x1) * f;
        cy += (y0 + y1) * f;
    }
    if (!a)
        return [p.reduce((k, q) => k + q[0], 0) / p.length, p.reduce((k, q) => k + q[1], 0) / p.length];
    return [cx / (3 * a), cy / (3 * a)];
}
