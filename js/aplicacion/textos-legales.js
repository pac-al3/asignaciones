// 1.0.195 Privacidad y condiciones de uso: los dos textos (castellano y valenciano), la ventana donde se leen y las casillas
// de quien crea su cuenta. Si cambia qué datos guarda Atril o se añade un servicio de fuera, hay que cambiarlos y poner al día FECHA_TEXTOS.
// Aún no dicen quién lleva Atril, por decisión del dueño: solo el correo de contacto. No añadas nombres sin su permiso.
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, $, $$, dialogo } from "../comun/ui.js";
import { CORREO_ATRIL, FECHA_TEXTOS } from "../config.js";
const ES = {
    privacidad: [
        { h: "Lo más importante" },
        { l: [
                "Atril sirve para preparar las reuniones y las tareas de una congregación. No tiene anuncios ni vende datos.",
                "Los datos de los hermanos y los programas se cifran en tu dispositivo antes de subirse. Quien lleva Atril no tiene la clave para leerlos.",
                "Usar Atril en una congregación da a entender tu religión. La ley protege ese dato de forma especial, y por eso te pedimos permiso al crear la cuenta.",
                `Puedes ver, corregir y borrar tus datos. Escribe a ${CORREO_ATRIL}.`,
            ] },
        { h: "Quién se encarga de tus datos" },
        { p: `De tu cuenta y de los avisos que envías se encarga quien lleva Atril. Puedes escribirle a ${CORREO_ATRIL}.` },
        { p: "De las fichas, los programas, los territorios y las horas se encarga tu congregación, que decide qué se apunta. Atril solo los guarda por encargo suyo. Para corregirlos o borrarlos, habla con el responsable de tu congregación. Atril no puede leerlos, pero si nos escribes te diremos cómo hacerlo." },
        { p: "Atril es independiente: no es una app oficial de los Testigos de Jehová ni de jw.org." },
        { h: "Qué datos se usan y para qué" },
        { l: [
                "Tu cuenta: el correo, la contraseña (el servidor solo guarda una huella), tu nombre cifrado, tus permisos, tu última visita y qué textos aceptaste. Sirven para que puedas entrar y ver lo que te toca. Se usan porque aceptas las condiciones y das tu permiso.",
                "La ficha de cada hermano: nombre, sexo, privilegio, grupo, cónyuge, teléfono, disponibilidad, qué puede hacer, lecciones, notas y si se ha ido de la congregación. Sirven para preparar los programas, avisar y repartir las tareas.",
                "Programas, servicios, discursos (también los que se dan en otras congregaciones), turnos, territorios, horas y cuánto duran las partes de la reunión: sirven para organizar la congregación y llevar sus registros.",
                "«Mis horas»: sirve para que organices tu predicación. Va cifrado con tu llave y nadie más puede leerlo.",
                "Los avisos de error y las sugerencias: lo que escribes y, si lo pones, tu nombre o tu correo. Sirven para arreglar el fallo y contestarte. Se usan con tu permiso, al enviarlos.",
                "Las notificaciones, solo si las activas: la dirección de aviso que da tu navegador y la fecha, sin tu nombre ni tu congregación. Sirven para avisarte de que hay una versión nueva.",
                "La dirección de internet del dispositivo: hace falta para abrir la app y evitar abusos.",
            ] },
        { p: "El correo y la contraseña son necesarios para tener cuenta. Atril propone quién hace cada parte, pero siempre decide una persona, que puede cambiarlo." },
        { p: "Si el responsable quiere, el nombre, el municipio, el país y el idioma de la congregación salen en una lista que cualquiera puede consultar desde Atril. Esos datos no van cifrados y no incluyen a ninguna persona. El responsable puede quitarla en Ajustes." },
        { h: "Si no usas Atril" },
        { p: "Puede que tu nombre esté en Atril porque quien prepara las reuniones te ha apuntado. Los datos vienen de tu congregación. Tienes los mismos derechos que quien usa la app." },
        { h: "Menores" },
        { p: "Para crear una cuenta hay que tener 14 años o más. Si un menor de 14 años tiene ficha en Atril, el responsable de la congregación se encarga de pedir permiso a su padre, madre o tutor cuando haga falta." },
        { h: "Quién más interviene" },
        { l: [
                "Supabase: guarda las cuentas y los datos cifrados.",
                "Resend (Estados Unidos): entrega por correo los avisos de error y las sugerencias.",
                "Google (Gmail): recibe esos avisos y entrega los correos con los códigos de tu cuenta.",
                "GitHub: sirve la web de Atril.",
                "Google, Apple, Mozilla o Microsoft: según tu navegador, entregan las notificaciones si las activas.",
            ] },
        { p: "Algunos de estos servicios pueden tratar datos fuera de la Unión Europea, con las garantías de sus contratos." },
        { p: "Atril también se conecta a jw.org para traer la Guía, las canciones y los temas de La Atalaya. Para los mapas usa OpenStreetMap, IGN, Esri o Catastro y, si el responsable los activa, MapTiler, Mapbox o Thunderforest. Esos servicios reciben la dirección de internet del dispositivo y la zona del mapa o la dirección que se busca." },
        { p: "WhatsApp y Google Maps solo se abren cuando tocas su botón. Desde ahí se aplican sus propias normas." },
        { h: "Cuánto tiempo se guardan" },
        { l: [
                "Tu cuenta: hasta que la eliminas.",
                "Los datos de la congregación: hasta que el responsable los borra.",
                "Lo borrado en el dispositivo: 30 días en la papelera.",
                "Las copias automáticas del dispositivo: las cuatro últimas.",
                "Las notificaciones: hasta que las desactivas.",
                "Los avisos de error y las sugerencias: quedan en el correo de Atril. Puedes pedir que se borren.",
                "Las copias de seguridad de los servicios de fuera: el tiempo que marque su contrato.",
            ] },
        { h: "Lo que se guarda en tu dispositivo" },
        { p: "Atril guarda en el navegador los datos y tus ajustes para funcionar sin internet. No usa cookies de publicidad ni de estadísticas. Supabase puede usar una cookie técnica de seguridad. Lo guardado en el dispositivo no va cifrado por Atril: protégelo con el bloqueo de pantalla o con el PIN de Atril." },
        { h: "Tus derechos" },
        { p: "Puedes pedir:" },
        { l: [
                "ver tus datos y recibir una copia;",
                "corregirlos o borrarlos;",
                "limitar su uso u oponerte a él;",
                "llevártelos a otro servicio, cuando la ley lo permita;",
                "retirar tu permiso cuando quieras, sin que afecte a lo anterior.",
            ] },
        { p: "Para borrar tu cuenta, entra en tu perfil y toca «Eliminar mi cuenta». Tu ficha y tu nombre en los programas de la congregación no se borran con ella: eso pídeselo al responsable." },
        { p: `Para lo demás, escribe a ${CORREO_ATRIL}. Contestaremos en el plazo de un mes. Si no quedas conforme, puedes reclamar ante la Agencia Española de Protección de Datos, en www.aepd.es.` },
        { h: "Cambios" },
        { p: "Si cambia algo importante, Atril te lo dirá al abrirla." },
    ],
    condiciones: [
        { h: "1. Qué es Atril" },
        { p: `Atril es una app gratuita para preparar las reuniones y las tareas de una congregación. Para cualquier cosa, escribe a ${CORREO_ATRIL}.` },
        { p: "Es independiente. No es una app oficial de los Testigos de Jehová ni de jw.org, ni tiene su aprobación." },
        { h: "2. Quién puede usarla" },
        { p: "Para crear una cuenta hay que tener 14 años o más y dar datos verdaderos. Tu cuenta es personal: no compartas la contraseña, y da el código de la congregación solo a quien deba entrar. Si olvidas la contraseña, puedes poner otra con un código que llega a tu correo; Atril nunca puede ver la tuya." },
        { h: "3. Qué puedes hacer y qué no" },
        { p: "Usa Atril solo para las tareas de tu congregación. No está permitido:" },
        { l: [
                "apuntar datos que no hagan falta, como salud, asuntos judiciales o problemas personales;",
                "sacar datos de otros hermanos para fines ajenos a la congregación;",
                "intentar entrar en congregaciones o apartados que no te corresponden;",
                "estropear el servicio o usarlo para algo ilegal.",
            ] },
        { h: "4. Si eres el responsable de una congregación" },
        { p: "Al crear una congregación, te comprometes a:" },
        { l: [
                "tener autorización para llevar esos datos en Atril;",
                "informar a los hermanos, también a los que no usan la app;",
                "tener el permiso de los padres o tutores cuando haga falta;",
                "dar a cada uno solo los permisos que necesita y quitárselos cuando deje la tarea;",
                "borrar lo que ya no hace falta y responder a quien pida ver, corregir o borrar sus datos.",
            ] },
        { h: "5. Cómo trata Atril los datos de la congregación" },
        { l: [
                "Para qué: solo para guardarlos y sincronizarlos mientras la congregación use Atril.",
                "Seguridad: se cifran en el dispositivo antes de subirse, cada uno recibe lo de su tarea y cada congregación va aparte.",
                "Secreto: quien lleva Atril no tiene la clave para leerlos y guardará secreto de lo que pueda conocer.",
                "Otros servicios: los datos cifrados se guardan en Supabase. Si eso va a cambiar, Atril avisará antes.",
                "Ayuda: Atril ayudará al responsable a contestar a quien pida ver, corregir o borrar sus datos.",
                "Fallos de seguridad: Atril avisará sin demora en cuanto conozca un fallo que afecte a los datos.",
                "Al terminar: la congregación puede descargar una copia y pedir que se borre todo.",
            ] },
        { h: "6. Comprueba siempre el resultado" },
        { p: "Atril propone programas y repartos, pero puede equivocarse. Revísalos antes de imprimirlos o enviarlos. Haz copias de seguridad: si se pierden el código y todos los dispositivos, nadie puede descifrar los datos." },
        { h: "7. Funcionamiento y responsabilidad" },
        { p: "Atril es gratuita y se ofrece tal como está. Puede fallar, cambiar o dejar de funcionar. Si va a cerrar, avisaremos antes para que puedas descargar tus datos." },
        { p: "En lo que permita la ley, no respondemos de los daños causados por un mal uso, por datos mal apuntados o por fallos de otros servicios. Esto no limita los derechos que la ley te da, tampoco los de protección de datos." },
        { h: "8. Contenido de otros" },
        { p: "La Guía, las canciones y otras publicaciones son de sus dueños. Atril las busca en jw.org y no te da ningún derecho sobre ellas." },
        { h: "9. Dejar de usar Atril" },
        { p: "Puedes eliminar tu cuenta cuando quieras desde tu perfil. Si eres el único responsable y hay más personas, antes nombra a otro. Podemos cerrar una cuenta que incumpla estas condiciones, y avisaremos antes salvo que haya un riesgo urgente." },
        { h: "10. Cambios y ley aplicable" },
        { p: "Si cambian estas condiciones, Atril lo dirá al abrirla y podrás dejar de usarla. Se aplica la ley española. Si hay un desacuerdo, decidirán los tribunales que correspondan por ley." },
    ],
};
const VA = {
    privacidad: [
        { h: "El més important" },
        { l: [
                "Atril servix per a preparar les reunions i les tasques d'una congregació. No té anuncis ni ven dades.",
                "Les dades dels germans i els programes es xifren en el teu dispositiu abans de pujar-se. Qui porta Atril no té la clau per a llegir-les.",
                "Usar Atril en una congregació dona a entendre la teua religió. La llei protegix eixa dada de manera especial, i per això et demanem permís en crear el compte.",
                `Pots veure, corregir i esborrar les teues dades. Escriu a ${CORREO_ATRIL}.`,
            ] },
        { h: "Qui s'encarrega de les teues dades" },
        { p: `Del teu compte i dels avisos que envies s'encarrega qui porta Atril. Pots escriure-li a ${CORREO_ATRIL}.` },
        { p: "De les fitxes, els programes, els territoris i les hores s'encarrega la teua congregació, que decidix què s'apunta. Atril només les guarda per encàrrec seu. Per a corregir-les o esborrar-les, parla amb el responsable de la teua congregació. Atril no pot llegir-les, però si ens escrius et direm com fer-ho." },
        { p: "Atril és independent: no és una app oficial dels Testimonis de Jehovà ni de jw.org." },
        { h: "Quines dades s'usen i per a què" },
        { l: [
                "El teu compte: el correu, la contrasenya (el servidor només guarda una empremta), el teu nom xifrat, els teus permisos, la teua última visita i quins textos vas acceptar. Servixen perquè pugues entrar i veure el que et toca. S'usen perquè acceptes les condicions i dones el teu permís.",
                "La fitxa de cada germà: nom, sexe, privilegi, grup, cònjuge, telèfon, disponibilitat, què pot fer, lliçons, notes i si se n'ha anat de la congregació. Servixen per a preparar els programes, avisar i repartir les tasques.",
                "Programes, servicis, discursos (també els que es fan en altres congregacions), torns, territoris, hores i quant duren les parts de la reunió: servixen per a organitzar la congregació i portar els seus registres.",
                "«Les meues hores»: servix perquè organitzes la teua predicació. Va xifrat amb la teua clau i ningú més pot llegir-ho.",
                "Els avisos d'error i els suggeriments: el que escrius i, si ho poses, el teu nom o el teu correu. Servixen per a arreglar la fallada i contestar-te. S'usen amb el teu permís, en enviar-los.",
                "Les notificacions, només si les actives: l'adreça d'avís que dona el teu navegador i la data, sense el teu nom ni la teua congregació. Servixen per a avisar-te que hi ha una versió nova.",
                "L'adreça d'internet del dispositiu: fa falta per a obrir l'app i evitar abusos.",
            ] },
        { p: "El correu i la contrasenya són necessaris per a tindre compte. Atril proposa qui fa cada part, però sempre decidix una persona, que pot canviar-ho." },
        { p: "Si el responsable vol, el nom, el municipi, el país i l'idioma de la congregació ixen en una llista que qualsevol pot consultar des d'Atril. Eixes dades no van xifrades i no inclouen cap persona. El responsable pot llevar-la en Ajustos." },
        { h: "Si no uses Atril" },
        { p: "Pot ser que el teu nom estiga en Atril perquè qui prepara les reunions t'ha apuntat. Les dades venen de la teua congregació. Tens els mateixos drets que qui usa l'app." },
        { h: "Menors" },
        { p: "Per a crear un compte cal tindre 14 anys o més. Si un menor de 14 anys té fitxa en Atril, el responsable de la congregació s'encarrega de demanar permís al seu pare, mare o tutor quan faça falta." },
        { h: "Qui més hi intervé" },
        { l: [
                "Supabase: guarda els comptes i les dades xifrades.",
                "Resend (Estats Units): entrega per correu els avisos d'error i els suggeriments.",
                "Google (Gmail): rep eixos avisos i entrega els correus amb els codis del teu compte.",
                "GitHub: servix la web d'Atril.",
                "Google, Apple, Mozilla o Microsoft: segons el teu navegador, entreguen les notificacions si les actives.",
            ] },
        { p: "Alguns d'estos servicis poden tractar dades fora de la Unió Europea, amb les garanties dels seus contractes." },
        { p: "Atril també es connecta a jw.org per a portar la Guia, les cançons i els temes de La Talaia. Per als mapes usa OpenStreetMap, IGN, Esri o Cadastre i, si el responsable els activa, MapTiler, Mapbox o Thunderforest. Eixos servicis reben l'adreça d'internet del dispositiu i la zona del mapa o l'adreça que es busca." },
        { p: "WhatsApp i Google Maps només s'obrin quan toques el seu botó. Des d'ahí s'apliquen les seues pròpies normes." },
        { h: "Quant de temps es guarden" },
        { l: [
                "El teu compte: fins que l'elimines.",
                "Les dades de la congregació: fins que el responsable les esborra.",
                "El que s'esborra en el dispositiu: 30 dies en la paperera.",
                "Les còpies automàtiques del dispositiu: les quatre últimes.",
                "Les notificacions: fins que les desactives.",
                "Els avisos d'error i els suggeriments: queden en el correu d'Atril. Pots demanar que s'esborren.",
                "Les còpies de seguretat dels servicis de fora: el temps que marque el seu contracte.",
            ] },
        { h: "El que es guarda en el teu dispositiu" },
        { p: "Atril guarda en el navegador les dades i els teus ajustos per a funcionar sense internet. No usa galetes de publicitat ni d'estadístiques. Supabase pot usar una galeta tècnica de seguretat. El que es guarda en el dispositiu no va xifrat per Atril: protegix-ho amb el bloqueig de pantalla o amb el PIN d'Atril." },
        { h: "Els teus drets" },
        { p: "Pots demanar:" },
        { l: [
                "veure les teues dades i rebre'n una còpia;",
                "corregir-les o esborrar-les;",
                "limitar-ne l'ús o oposar-t'hi;",
                "emportar-te-les a un altre servici, quan la llei ho permeta;",
                "retirar el teu permís quan vulgues, sense que afecte el que s'ha fet abans.",
            ] },
        { p: "Per a esborrar el teu compte, entra en el teu perfil i toca «Eliminar el meu compte». La teua fitxa i el teu nom en els programes de la congregació no s'esborren amb ell: això demana-ho al responsable." },
        { p: `Per a la resta, escriu a ${CORREO_ATRIL}. Contestarem en el termini d'un mes. Si no quedes conforme, pots reclamar davant de l'Agència Espanyola de Protecció de Dades, en www.aepd.es.` },
        { h: "Canvis" },
        { p: "Si canvia alguna cosa important, Atril t'ho dirà en obrir-la." },
    ],
    condiciones: [
        { h: "1. Què és Atril" },
        { p: `Atril és una app gratuïta per a preparar les reunions i les tasques d'una congregació. Per a qualsevol cosa, escriu a ${CORREO_ATRIL}.` },
        { p: "És independent. No és una app oficial dels Testimonis de Jehovà ni de jw.org, ni té la seua aprovació." },
        { h: "2. Qui pot usar-la" },
        { p: "Per a crear un compte cal tindre 14 anys o més i donar dades verdaderes. El teu compte és personal: no compartisques la contrasenya, i dona el codi de la congregació només a qui haja d'entrar. Si oblides la contrasenya, pots posar-ne una altra amb un codi que arriba al teu correu; Atril mai no pot vore la teua." },
        { h: "3. Què pots fer i què no" },
        { p: "Usa Atril només per a les tasques de la teua congregació. No està permés:" },
        { l: [
                "apuntar dades que no facen falta, com salut, assumptes judicials o problemes personals;",
                "traure dades d'altres germans per a fins aliens a la congregació;",
                "intentar entrar en congregacions o apartats que no et corresponen;",
                "fer malbé el servici o usar-lo per a alguna cosa il·legal.",
            ] },
        { h: "4. Si eres el responsable d'una congregació" },
        { p: "En crear una congregació, et compromets a:" },
        { l: [
                "tindre autorització per a portar eixes dades en Atril;",
                "informar els germans, també els que no usen l'app;",
                "tindre el permís dels pares o tutors quan faça falta;",
                "donar a cada u només els permisos que necessita i llevar-los-hi quan deixe la tasca;",
                "esborrar el que ja no fa falta i respondre a qui demane veure, corregir o esborrar les seues dades.",
            ] },
        { h: "5. Com tracta Atril les dades de la congregació" },
        { l: [
                "Per a què: només per a guardar-les i sincronitzar-les mentres la congregació use Atril.",
                "Seguretat: es xifren en el dispositiu abans de pujar-se, cada u rep el de la seua tasca i cada congregació va a banda.",
                "Secret: qui porta Atril no té la clau per a llegir-les i guardarà secret del que puga conéixer.",
                "Altres servicis: les dades xifrades es guarden en Supabase. Si això ha de canviar, Atril avisarà abans.",
                "Ajuda: Atril ajudarà el responsable a contestar a qui demane veure, corregir o esborrar les seues dades.",
                "Fallades de seguretat: Atril avisarà sense demora quan conega una fallada que afecte les dades.",
                "En acabar: la congregació pot descarregar una còpia i demanar que s'esborre tot.",
            ] },
        { h: "6. Comprova sempre el resultat" },
        { p: "Atril proposa programes i repartiments, però pot equivocar-se. Revisa'ls abans d'imprimir-los o enviar-los. Fes còpies de seguretat: si es perden el codi i tots els dispositius, ningú pot desxifrar les dades." },
        { h: "7. Funcionament i responsabilitat" },
        { p: "Atril és gratuïta i s'oferix tal com està. Pot fallar, canviar o deixar de funcionar. Si ha de tancar, avisarem abans perquè pugues descarregar les teues dades." },
        { p: "En el que permeta la llei, no responem dels danys causats per un mal ús, per dades mal apuntades o per fallades d'altres servicis. Això no limita els drets que la llei et dona, tampoc els de protecció de dades." },
        { h: "8. Contingut d'altres" },
        { p: "La Guia, les cançons i altres publicacions són dels seus amos. Atril les busca en jw.org i no et dona cap dret sobre elles." },
        { h: "9. Deixar d'usar Atril" },
        { p: "Pots eliminar el teu compte quan vulgues des del teu perfil. Si eres l'únic responsable i hi ha més persones, abans nomena'n un altre. Podem tancar un compte que incomplisca estes condicions, i avisarem abans llevat que hi haja un risc urgent." },
        { h: "10. Canvis i llei aplicable" },
        { p: "Si canvien estes condicions, Atril ho dirà en obrir-la i podràs deixar d'usar-la. S'aplica la llei espanyola. Si hi ha un desacord, decidiran els tribunals que corresponguen per llei." },
    ],
};
export const TEXTOS = { es: ES, va: VA };
/** El correo de Atril y la web de la AEPD, para tocarlos. */
const conEnlaces = (x) => esc(x).replaceAll(CORREO_ATRIL, `<a href="mailto:${CORREO_ATRIL}">${CORREO_ATRIL}</a>`)
    .replaceAll("www.aepd.es", `<a href="https://www.aepd.es" target="_blank" rel="noopener">www.aepd.es</a>`);
const punto = (x) => { const i = x.indexOf(": "); return `<li>${i > 0 ? `<b>${conEnlaces(x.slice(0, i + 1))}</b>${conEnlaces(x.slice(i + 1))}` : conEnlaces(x)}</li>`; };
const enHtml = (l) => l.map((b) => ("h" in b ? `<h3>${esc(b.h)}</h3>` : "p" in b ? `<p>${conEnlaces(b.p)}</p>` : `<ul>${b.l.map(punto).join("")}</ul>`)).join("");
/** La ventana con los dos textos, en el idioma de la app. */
export function abrirTextos(cual = "privacidad") {
    const cuerpo = el(`<div class="legal"><div class="segmento"><button type="button" data-v="privacidad">${esc(t("Privacidad"))}</button><button type="button" data-v="condiciones">${esc(t("Condiciones de uso"))}</button></div>
    <p class="suave peq">${esc(t("Última actualización: {f}", { f: FECHA_TEXTOS.split("-").reverse().join("-") }))}</p><div class="legal-texto"></div></div>`);
    const pinta = (que) => {
        $$("[data-v]", cuerpo).forEach((b) => { b.classList.toggle("activa", b.dataset.v === que); b.setAttribute("aria-pressed", String(b.dataset.v === que)); });
        $(".legal-texto", cuerpo).innerHTML = enHtml(TEXTOS[idiomaActual() === "va" ? "va" : "es"][que]);
    };
    $$("[data-v]", cuerpo).forEach((b) => { b.onclick = () => { pinta(b.dataset.v); d.velo.querySelector(".dialogo").scrollTop = 0; d.cuerpo.scrollTop = 0; }; });
    pinta(cual);
    const d = dialogo({ titulo: t("Privacidad y condiciones"), cuerpo, clase: "sin-foco", pie: [{ texto: t("Cerrar"), clase: "acento", valor: true }] });
}
/** Los dos enlaces, para la portada y junto a las casillas. */
export function enlacesTextos() {
    const c = el(`<p class="legal-enlaces"><button type="button" class="enlace peq" data-legal="privacidad">${esc(t("Privacidad"))}</button><span aria-hidden="true">·</span><button type="button" class="enlace peq" data-legal="condiciones">${esc(t("Condiciones de uso"))}</button></p>`);
    $$("[data-legal]", c).forEach((b) => { b.onclick = () => abrirTextos(b.dataset.legal); });
    return c;
}
/** Las casillas de quien crea su cuenta (sin marcar). `falta` dice qué queda por marcar, o "" si está todo. */
export function casillasCuenta(responsable = false) {
    const casilla = (k, texto) => `<label class="check peq"><input type="checkbox" data-c="${k}"> <span>${esc(texto)}</span></label>`;
    const nodo = el(`<div class="legal-casillas"><p class="suave peq">${esc(t("Tus datos sirven para que entres y veas lo que te toca. Puedes verlos, corregirlos o borrarlos cuando quieras."))}</p>
    ${casilla("acepta", t("Tengo 14 años o más y acepto las condiciones de uso."))}
    ${casilla("permiso", t("Doy permiso para que Atril guarde mi cuenta, aunque eso dé a entender mi religión."))}
    ${responsable ? casilla("autorizado", t("Tengo autorización para llevar los datos de la congregación en Atril e informaré a los hermanos.")) : ""}</div>`);
    nodo.appendChild(enlacesTextos());
    return { nodo, falta: () => $$("input", nodo).every((x) => x.checked) ? "" : t("Para seguir, lee y marca las casillas de privacidad y condiciones.") };
}
