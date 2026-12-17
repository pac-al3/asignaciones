// El verificador local del PIN admite los registros SHA-256 de versiones anteriores.
const codificar = (texto) => new TextEncoder().encode(texto);
const hexadecimal = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
async function derivar(pin, sal) {
    const clave = await crypto.subtle.importKey("raw", codificar(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: codificar(sal), iterations: 310000, hash: "SHA-256" }, clave, 256);
    return hexadecimal(bits);
}
export async function crearVerificador(pin) {
    const sal = hexadecimal(crypto.getRandomValues(new Uint8Array(16)));
    return { version: 2, sal, hash: await derivar(pin, sal) };
}
export async function comprobarPin(pin, registro) {
    if (!registro || typeof registro.sal !== "string" || !/^[a-f0-9]{64}$/.test(registro.hash))
        return false;
    let hash;
    if (registro.version === 2)
        hash = await derivar(pin, registro.sal);
    else if (registro.version === undefined)
        hash = hexadecimal(await crypto.subtle.digest("SHA-256", codificar(registro.sal + "|" + pin)));
    else
        return false;
    let diferencia = 0;
    for (let i = 0; i < hash.length; i++)
        diferencia |= hash.charCodeAt(i) ^ registro.hash.charCodeAt(i);
    return diferencia === 0;
}
