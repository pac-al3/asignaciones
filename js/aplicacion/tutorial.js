import { OPINIONES_LISTO } from "../config.js";
// Tutorial guiado: recorre las pantallas de verdad señalando cada botón
// (se oscurece todo menos lo que se explica, con un círculo y un globo con flecha).
// Cada paso lleva la versión en la que apareció («desde»): tras una actualización, a quien ya lo vio
// solo se le enseñan los pasos nuevos. Al añadir algo a la app, se añade aquí su paso.
import * as S from "../datos/store.js";
import { acceso } from "../hermanos/permisos-hermanos.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, esMovil, dialogo } from "../comun/ui.js";
// ---------------------------------------------------------------- abrir y cerrar cosas durante el recorrido
const pulsar = (sel) => () => {
    const todos = [...document.querySelectorAll(sel)];
    const e = todos.find((x) => x.getBoundingClientRect().width > 0) || todos.find((x) => x.closest(".en-menu")); // en el móvil puede estar dentro de «⋯»
    if (e)
        e.click();
};
const siNoHay = (hay, fn) => () => (document.querySelector(hay) ? undefined : fn());
const cerrarVentanas = () => document.querySelectorAll("#capas .velo .cerrar").forEach((b) => /** @type {HTMLElement} */ b.click());
// Las opciones de cada apartado de Preparar están en su lateral (en el móvil, en una hoja que se abre)
const seVe = (sel) => [...document.querySelectorAll(sel)].some((x) => x.getBoundingClientRect().width > 0);
const abrirLateral = async () => {
    if (seVe(".lateral .lat-mas[open] .lat-op"))
        return;
    if (document.querySelector("#capas .velo")) {
        cerrarVentanas();
        await esperar(80);
    }
    pulsar(".con-lateral .lat-cerrar")();
    if (!seVe(".lateral .lat-mas"))
        pulsar("[data-a=abrir-opciones]")();
    await esperar(60);
    document.querySelectorAll(".lat-mas").forEach((x) => { x.open = true; });
};
const parteReunion = (id) => async () => {
    if (document.querySelector("#capas .velo")) {
        cerrarVentanas();
        await esperar(80);
    }
    pulsar(`.prog-fila[data-sel="${id}"]`)();
    await esperar(80);
};
const importarReunion = siNoHay(".opcion[data-v]", async () => { await abrirLateral(); pulsar(".lateral [data-a=importar]")(); await esperar(80); });
const listaReunion = siNoHay(".velo .leyenda", async () => { await parteReunion("tesoros:0")(); pulsar(".lateral [data-a=ver-todos]")(); });
// ---------------------------------------------------------------- los pasos
// para: a quién se le enseña («todo», «responsable» o las tareas; sin él, a todos): ver leToca en lo-mio.ts
// pagina: a qué pantalla se va · sel: qué se señala (el primero que se vea) · si no hay nada que señalar, el paso se salta
export const GUIA = [
    { desde: "1.0.201", pagina: "mas", sel: ["[data-op=campana]"],
        titulo: "Saber si llegan los avisos", texto: "En «Más › Avisos en este dispositivo» ves cuándo llegó el último aviso a este móvil. Con «Mandarme un aviso de prueba» compruebas al momento si te funcionan." },
    { desde: "1.0.200", pagina: "territorios", sel: [".tb-salidas"],
        titulo: "Territorio para cada salida", texto: "Para cada salida de la congregación, Atril propone un territorio libre que está cerca y lleva tiempo sin hacerse. Toca «Entregar» y se apunta en el S-13 con su encargado y su fecha. Si prefieres otro, debajo tienes dos más." },
    { desde: "1.0.200", pagina: "territorios", sel: [".tb-salidas .tb-pie"],
        titulo: "Dónde os reunís", texto: "Di una vez al lado de qué territorio está cada lugar de salida, y Atril sabrá cuáles están cerca. El Salón del Reino lo toma de las opciones de Territorios." },
    { desde: "1.0.200", pagina: "ppoc", sel: [".tb-salidas"],
        titulo: "El territorio, también en el mes", texto: "Debajo del mes están las propuestas para sus salidas, y el territorio entregado sale en la tarjeta de ese día. Solo lo ve quien lleva los territorios y la predicación pública." },
    { desde: "1.0.199", pagina: "modo", sel: [".mo-dos", ".barra"],
        titulo: "¿Vais en hora?", texto: "En el Modo reunión, toca «Empezar» en la primera canción y «Siguiente» en cada parte. Arriba verás si vais en hora o cuántos minutos tarde, a qué hora acabaríais y qué parte se puede acortar." },
    { desde: "1.0.199", pagina: "modo", sel: [".mo-suelen", ".mo-dos", ".barra"],
        titulo: "Las partes que suelen pasarse", texto: "En la última canción, toca «Terminar»: ves cómo ha ido de tiempo. Cuando lo hayáis usado en 3 reuniones, aquí saldrá qué partes suelen pasarse. Solo la clase de parte, sin nombres." },
    { desde: "1.0.198", pagina: "mas", sel: ["[data-op=campana]"],
        titulo: "Probar los avisos", texto: "Con los avisos activados, toca aquí y luego «Mandarme un aviso de prueba». Llega por el mismo camino que los de verdad, también si cierras Atril: así sabes si te funcionan." },
    { desde: "1.0.198", pagina: "mas", sel: ["[data-op=campana]"],
        titulo: "Notificaciones, al entrar", texto: "Al entrar por primera vez, Atril te pregunta si quieres activar las notificaciones. Si dijiste que no, o quieres quitarlas, está aquí, en «Avisos en este dispositivo»." },
    { desde: "1.0.197", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Con tu cuenta, entras directo", texto: "Si ya usabas Atril y entras en otro móvil u ordenador, o lo añades a la pantalla de inicio, ya no te pregunta qué vas a preparar: al iniciar sesión sale todo con tus permisos." },
    { desde: "1.0.196", pagina: "discursos", sel: ["[data-a=programar]", "[data-a=abrir-opciones]", ".disc-seg"],
        titulo: "Invitar a un orador", texto: "Al poner un discurso con un orador de otra congregación, toca «Invitarle a dar un discurso»: sale el mensaje ya escrito, con el día, la hora, el lugar y el bosquejo. Lo copias o lo abres en WhatsApp." },
    { desde: "1.0.196", pagina: "discursos", sel: ["[data-a=programar]", "[data-a=abrir-opciones]", ".disc-seg"],
        titulo: "El mensaje de invitación, a vuestro gusto", texto: "Con «Cambiar el mensaje para siempre», al invitar a un orador, escribes el texto como queráis. Queda guardado para todos los oradores y para los que lleváis los discursos." },
    { desde: "1.0.196", pagina: "discursos", sel: ["[data-a=salida]", "[data-a=abrir-opciones]", ".disc-seg"],
        titulo: "Cuando un orador vuestro sale fuera", texto: "Con «Apuntar discurso fuera» dices quién va, qué día y a dónde. Atril te avisa si ese día ya tenía algo aquí y no le pondrá nada más." },
    { desde: "1.0.196", pagina: "hojitas", para: "hojitas", antes: abrirLateral, sel: [".lateral [data-a=recordar]"], despues: cerrarVentanas,
        titulo: "Quién ha dicho que sí", texto: "En los recordatorios, cuando te contesten, toca «Ha dicho que sí». Arriba ves cuántos faltan por contestar. Si alguien no puede, con «No puede» buscas a otro." },
    { desde: "1.0.196", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Cambiar tu contraseña", texto: "Aquí, en tu perfil, puedes cambiar la contraseña. Si un día la olvidas, en «Iniciar sesión» toca «He olvidado la contraseña» y te llega un código al correo." },
    { desde: "1.0.195", pagina: "mas", sel: ["[data-op=escudo]"],
        titulo: "Privacidad y condiciones", texto: "Aquí puedes leer qué datos usa Atril, para qué, quién los ve y cómo pedir que se borren. También están las condiciones de uso." },
    { desde: "1.0.194", pagina: "discursos", sel: ["[data-a=mapa]", "[data-a=abrir-opciones]", ".disc-seg"],
        titulo: "El mapa de congregaciones, más a mano", texto: "En Discursos, «Mapa de congregaciones» está siempre en «¿Qué quieres hacer?». También con el botón «Mapa» de la pestaña Congregaciones." },
    { desde: "1.0.193", pagina: "mas", sel: ["[data-op=campana]"],
        titulo: "Avisos de versión nueva", texto: "En «Más › Avisos en este dispositivo», Atril también te manda una notificación cuando hay una versión nueva, aunque esté cerrada. Ahí mismo puedes quitarlo." },
    { desde: "1.0.192", pagina: "hermanos", para: "todo", sel: [".h-tarj", ".barra"],
        titulo: "En la ficha, solo lo necesario", texto: "En «Situación» queda «En la congregación» o «Se ha ido». Si alguien no tiene asignaciones por un tiempo, márcalo en «Cuándo puede», sin decir por qué." },
    { desde: "1.0.191", pagina: "discursos/oradores", sel: [".mun-cab", ".mun-rejilla", ".cong-cab"],
        titulo: "Congregaciones, por municipio", texto: "Las de alrededor ya están puestas, agrupadas por municipio. Toca «Orador» para añadir los suyos. En «Mapa» están todas, también la tuya, y puedes ver solo un idioma o un municipio." },
    { desde: "1.0.191", pagina: "mas/ajustes", para: "responsable", sel: [".ajustes [data-k=congregacion]"],
        titulo: "Tu congregación, de la lista", texto: "En «Congregación» el responsable elige la vuestra: primero el idioma y luego, por municipio, la congregación. Si no sale, se escribe." },
    { desde: "1.0.190", pagina: "discursos/oradores", sel: ["[data-a=mapa-cong]", ".cong-cab", ".barra"],
        titulo: "Las congregaciones, en un mapa", texto: "Con «Añadir congregación › Desde un PDF de JW Hub» entran todas las de tu zona de golpe. En «Mapa» sale un punto por salón: tócalo y ves qué congregaciones se reúnen ahí y cuándo." },
    { desde: "1.0.189", pagina: "discursos/oradores", sel: [".cong-cab", ".disc-seg", ".barra"],
        titulo: "Los oradores, por congregaciones", texto: "Cada congregación tiene su tarjeta, como en Grupos, con sus oradores dentro y cuánto hace que cada uno dio un discurso aquí. Con «Añadir congregación» pones las de alrededor: nombre, población e idioma." },
    { desde: "1.0.189", pagina: "discursos/oradores", sel: [".cong [data-a=anadir-a]", ".disc-seg", ".barra"],
        titulo: "Añadir sus oradores", texto: "En cada congregación, «Añadir oradores» deja escribir un nombre, pegar varios o leer una lista (Excel, PDF, Word o foto). Toca a un orador para cambiarlo o pasarlo a otra congregación." },
    { desde: "1.0.189", pagina: "finde", para: "reunion discursos", sel: [".prog-fila[data-sel=discurso]"],
        titulo: "De qué congregación es el orador", texto: "Toca el discurso: salen los oradores que más tiempo llevan sin dar uno aquí, con su congregación. Al elegirlo, debajo de su nombre queda de dónde es." },
    { desde: "1.0.187", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Todo más pequeño o más grande", texto: "Toca tu círculo, arriba a la derecha (en el ordenador, abajo a la izquierda), y luego «Tamaño de todo». Elige entre cinco tamaños: la pantalla cambia al momento y solo en este dispositivo." },
    { desde: "1.0.186", pagina: "inicio", sel: [".ag-dias"], movil: true,
        titulo: "Tu agenda", texto: "El móvil es nuevo. Al abrir Atril ves la semana: el punto dice qué día hay reunión, y si es naranja, falta algo. Toca un día para ir a él, o el nombre del mes para ver otra semana." },
    { desde: "1.0.186", pagina: "inicio", sel: ["[data-reunion]"], movil: true,
        titulo: "Cada reunión, con lo que falta", texto: "Cada reunión sale en su día con su programa, sus servicios y sus hojitas. En rojo, lo que falta. Toca una línea para abrirla." },
    { desde: "1.0.186", pagina: "reunion", sel: [".pest-reunion"], movil: true,
        titulo: "Todo lo de una reunión, junto", texto: "Arriba cambias entre Programa, Servicios y Hojitas de esa misma reunión. El número dice cuánto falta. Toca la fecha para ver otra semana, o desliza con el dedo." },
    { desde: "1.0.186", pagina: "reunion", sel: ["#cab-titulo [data-a=abrir-opciones]"], movil: true,
        titulo: "Lo demás, en «⋯»", texto: "Aquí está todo lo que se puede hacer: rellenar, alguien no puede, el PDF, WhatsApp, añadir una parte y deshacer. Al lado tienes el Modo reunión." },
    { desde: "1.0.186", pagina: "inicio", sel: ["#pestanas"], movil: true,
        titulo: "Abajo, solo lo justo", texto: "Agenda, Hermanos y «Más», con todos los demás apartados. En «Más › Cambiar la barra de abajo» pones los que más uses." },
    { desde: "1.0.180", pagina: "mas", sel: [".pagina [data-a=atras]"],
        titulo: "Volver a donde estabas", texto: "En «Más» y en «En línea», la flecha de arriba te lleva a la pantalla en la que estabas." },
    { desde: "1.0.180", pagina: "mas", para: "responsable", sel: [".menu-mas"],
        titulo: "A cada uno, solo lo suyo", texto: "Quien espera tu permiso ya no ve aquí ni En línea, ni Ajustes, ni el tutorial. Cuando se lo das, ve lo de su tarea y el tutorial le enseña solo eso." },
    { desde: "1.0.178", pagina: "reunion/sustituciones", sel: [".sus-sala", ".sus-lista", ".seg-hojitas"],
        titulo: "Sustituciones, también en Reunión", texto: "Al lado de «Programa» tienes «Sustituciones»: quién tiene parte ese día, separado en sala principal y sala auxiliar. Toca «No puede» en quien haya avisado y elige a otro." },
    { desde: "1.0.178", pagina: "reunion", antes: abrirLateral, sel: [".lateral .lat-grupo", ".lateral"], despues: cerrarVentanas,
        titulo: "Los botones, siempre en su sitio", texto: "Arriba, lo que toca ahora. Debajo, siempre en el mismo orden: rellenar, alguien no puede, el PDF y WhatsApp. Lo que se usa poco está en «Más opciones», por grupos." },
    { desde: "1.0.178", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=pdf]", ".prog-semana"], despues: cerrarVentanas,
        titulo: "Las horas, a tu gusto en el PDF", texto: "Con la hora de la reunión puesta, en el programa ves siempre a qué hora empieza y termina cada parte. En «PDF del programa», la casilla «Horas de cada parte» las pone o las quita solo en el PDF." },
    { desde: "1.0.178", pagina: "reunion", sel: ['[data-sel^="maestros"]', ".prog-semana"],
        titulo: "«Explique sus creencias»", texto: "Atril mira qué dice la Guía esa semana. Si es una escenificación, la hacen dos hermanos o dos hermanas. Si es un discurso, lo da un varón, sin ayudante: la opción de elegir a una hermana sale apagada, y solo se activa si no hay ningún varón que pueda." },
    { desde: "1.0.178", pagina: "finde", antes: abrirLateral, sel: [".lateral [data-a=pdf]", ".finde-dos .prog-semana"], despues: cerrarVentanas,
        titulo: "El PDF del fin de semana", texto: "En «PDF del programa» ves el mes entero de la reunión del fin de semana: presidente, discurso, orador y La Atalaya. Lo puedes imprimir, descargar o mandar, con horas o sin ellas." },
    { desde: "1.0.174", pagina: "mas", sel: ["[data-op=libro]"],
        titulo: "Atril empieza siempre igual", texto: "Si no tienes la sesión abierta, sale siempre la bienvenida: con «Iniciar sesión» entras con tu correo. Para verla ahora: «Tutorial › La bienvenida»." },
    { desde: "1.0.170", pagina: "mas", sel: ["[data-op=libro]"],
        titulo: "Atril en marcha", texto: "La bienvenida enseña ahora cómo funciona Atril: el programa que se rellena, las hojitas, los territorios y tus horas. Está en «Tutorial › La bienvenida»." },
    { desde: "1.0.167", pagina: "mas", sel: ["[data-op=libro]"],
        titulo: "Una bienvenida nueva", texto: "Quien entra por primera vez contesta dos preguntas y, si quiere, ve lo básico en un minuto. En «Tutorial › La bienvenida» puedes verla tú también." },
    { desde: "1.0.135", pagina: "servicios", antes: abrirLateral, sel: [".con-lateral > .lateral", ".velo .lateral"], despues: cerrarVentanas,
        titulo: "El lateral, en todos los apartados", texto: "Hojitas, Servicios, Territorios, Discursos y Predicación pública tienen ahora sus opciones a un lado, como Reunión. En el móvil se abren con «⋯», arriba." },
    { desde: "1.0.135", pagina: "territorios", antes: abrirLateral, sel: [".lateral .lat-ahora", ".lateral .lat-grupo"], despues: cerrarVentanas,
        titulo: "Lo que toca en cada apartado", texto: "«Ahora toca» te dice el siguiente paso: la hojita que falta por mandar, el territorio que lleva mucho tiempo fuera, el próximo discurso sin poner…" },
    { desde: "1.0.135", pagina: "discursos", sel: [".disc-fila", ".disc-seg"],
        titulo: "Toca algo para cambiarlo", texto: "En el ordenador, lo que tocas (un nombre, un territorio, un discurso o una salida) se abre en el lateral y queda marcado. Así no se tapa lo demás." },
    { desde: "1.0.147", pagina: "inicio", para: "reunion hojitas servicios discursos", sel: [".sem-reuniones", ".sem-cab", "[data-reunion]"],
        titulo: "Las dos reuniones de la semana", texto: "Al abrir Atril ves la reunión de entre semana y la del fin de semana: quién preside y qué falta, en rojo. Aquí solo se miran: con «Ver la reunión» lees todas las partes. Quien la lleva la cambia en su apartado." },
    { desde: "1.0.147", pagina: "inicio", sel: [".sem-hacer", ".ag-fila[data-paso]"],
        titulo: "Lo que queda por hacer", texto: "Debajo sale lo demás que falta, cada cosa con su botón: hojitas, recordatorios, territorios… Cuando no quede nada, sale «Todo al día»." },
    { desde: "1.0.147", pagina: "inicio", sel: [".sem-mas"],
        titulo: "Lo demás, a un toque", texto: "Los avisos, preparar el mes que viene, los cambios recientes y la semana entera están en una línea cada uno. Tócala para abrirla y otra vez para cerrarla." },
    { desde: "1.0.0", pagina: "hermanos", sel: ["#pestanas [data-pag=hermanos]", "#nav [data-pag=hermanos]"],
        titulo: "Hermanos", texto: "Aquí tienes a todos los hermanos de la congregación. Empieza por aquí." },
    { desde: "1.0.48", pagina: "hermanos", para: "todo", sel: [".barra .mas-movil"],
        titulo: "Más opciones en «⋯»", texto: "En el móvil, arriba solo está el botón principal. Lo que se usa menos está aquí, en «⋯», para que la pantalla esté despejada." },
    { desde: "1.0.0", pagina: "hermanos", para: "todo", sel: ["[data-a=nuevo]"],
        titulo: "Añadir un hermano", texto: "Para añadir a alguien: escribe su nombre y elige si es hermano o hermana y su privilegio." },
    { desde: "1.0.74", pagina: "hermanos", para: "reunion hojitas servicios discursos ppoc", sel: [".h-tarj", "[data-a=nuevo]"],
        titulo: "Cuando alguien estará fuera", texto: "En la ficha de cada hermano, «Estará fuera» guarda sus vacaciones o viajes. Esos días «Rellenar» no le pone partes ni servicios, al elegir a mano sale como ocupado y, si ya tenía algo, te avisa. Después vuelve solo." },
    { desde: "1.0.0", pagina: "hermanos", para: "todo", sel: ["[data-a=mas-op]"],
        titulo: "Añadir varios de golpe", texto: "En «⋯»: pega una lista de nombres (uno por línea) y elige qué son todos: ancianos, siervos, bautizados…" },
    { desde: "1.0.3", pagina: "hermanos", para: "reunion hojitas servicios discursos", sel: [".h-grupos"],
        titulo: "Filtrar por grupo", texto: "Toca un grupo para ver solo a los ancianos, siervos, hermanos, hermanas, no bautizados o estudiantes." },
    { desde: "1.0.16", pagina: "hermanos", para: "reunion hojitas servicios discursos", sel: [".bloque-cab"],
        titulo: "Por bloques", texto: "Cada grupo en su bloque: ancianos, siervos, publicadores… Toca el título para plegarlo. Arriba puedes ordenarlos de la A a la Z o por quien menos asignaciones ha tenido." },
    { desde: "1.0.16", pagina: "hermanos", para: "todo", sel: ["[data-a=elegir]"],
        titulo: "Cambiar a varios a la vez", texto: "Marca a varios (o un bloque entero) y con «Qué pueden hacer» les das o quitas partes y servicios de una vez. También el privilegio, la situación o borrarlos." },
    { desde: "1.0.16", pagina: "hermanos", para: "todo", sel: ["[data-a=mas-op]"],
        titulo: "Pasar o imprimir", texto: "En «⋯»: un archivo con todos los hermanos y lo que puede hacer cada uno, para abrirlo en otro móvil u ordenador, o la lista en PDF." },
    { desde: "1.0.37", pagina: "hermanos", para: "reunion servicios", sel: ["#nav [data-pag=equilibrio]", "[data-a=mas-op]"],
        titulo: "Equilibrio", texto: "Aquí decides cuánto sale cada uno: por ejemplo, que en La Atalaya lean más los siervos que los ancianos. Lo vemos en su propio tema." },
    { desde: "1.0.0", pagina: "hermanos", para: "todo", sel: [".h-tarj"],
        titulo: "La ficha de cada uno", texto: "Toca un nombre para ver su ficha: privilegio, si de momento no quiere asignaciones, su teléfono…" },
    { desde: "1.0.115", pagina: "hermanos", para: "todo", sel: [".h-tarj"],
        titulo: "Disponibilidad y eliminación", texto: "En la ficha, «De momento no» oculta los ajustes de disponibilidad hasta que vuelva a estar disponible. También puedes eliminar a alguien de la lista y recuperarlo desde la papelera de este dispositivo." },
    { desde: "1.0.7", pagina: "hermanos", antes: siNoHay(".velo .fi", pulsar(".lista li.toca:not(.grupo)")), sel: [".velo .dialogo"],
        despues: cerrarVentanas, titulo: "Así es una ficha",
        texto: "Está por secciones: quién es, cuándo puede, su contacto y qué puede hacer en cada reunión, como estudiante, en servicios y en la predicación. En el móvil, toca una sección para entrar." },
    { desde: "1.0.0", pagina: "hermanos", para: "reunion", sel: ["[data-v=tabla]"],
        titulo: "Qué puede hacer cada uno", texto: "En «Responsabilidades» ves una tabla con todas las partes. Toca una casilla para marcarla o quitarla." },
    { desde: "1.0.0", pagina: "reunion", sel: ["#pestanas [data-pag=reunion]", "#nav [data-pag=reunion]"],
        titulo: "Reunión", texto: "Aquí preparas el programa de cada mes." },
    { desde: "1.0.0", pagina: "reunion", sel: [".meses-nav [data-a=anadir-mes]", ".pantalla-inicio [data-a=preparar]"],
        titulo: "Importa la Guía", texto: "Aquí empieza cada mes. Mira las opciones:" },
    { desde: "1.0.130", pagina: "reunion", sel: [".meses-nav [data-a=anadir-mes]"],
        titulo: "Añade el mes que falta", texto: "Junto a los meses sale el que falta, por ejemplo «+ Enero y febrero». Tócalo y Atril busca esa Guía en jw.org: solo tienes que añadirla." },
    { desde: "1.0.7", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=jw]"],
        titulo: "Buscar la Guía en jw.org", texto: "Ves los números publicados en jw.org y eliges el del mes." },
    { desde: "1.0.133", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=jw]"],
        titulo: "Elige las Guías por su portada", texto: "Salen las Guías de jw.org con su portada y sus meses. Toca una o varias y Atril las añade solas. Si quieres, marca la casilla para guardar también el PDF en tu dispositivo. Arriba cambias entre castellano y valenciano." },
    { desde: "1.0.7", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=pdf]"],
        titulo: "Tengo el PDF de la Guía", texto: "Si ya la descargaste, elige el PDF y se ponen solas todas las semanas: lectura, canciones, partes y minutos." },
    { desde: "1.0.131", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=pdf]"],
        titulo: "PDF en castellano o valenciano", texto: "Aunque la fecha aparezca con espacios entre letras, Atril reconoce la semana y pone el programa en su fecha correcta." },
    { desde: "1.0.8", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=hecho]"],
        titulo: "Programa ya hecho", texto: "¿Ya tienes el PDF del mes con los nombres puestos? Añádelo aquí y la app lee todos los nombres: así sacas las hojitas directamente." },
    { desde: "1.0.7", pagina: "reunion", antes: importarReunion, sel: [".opcion[data-v=vacio]"],
        despues: cerrarVentanas, titulo: "Mes vacío", texto: "Crea un mes con las semanas vacías para escribir tú las partes y los nombres a mano." },
    { desde: "1.0.0", pagina: "reunion", sel: [".semana-nav"],
        titulo: "Cambia de semana", texto: "Arriba eliges el mes y, al lado, la semana: toca la que quieras ver." },
    { desde: "1.0.129", pagina: "reunion", sel: [".prog-semana"],
        titulo: "El programa, en limpio", texto: "La semana se lee de un vistazo: cada parte, sus minutos y quién la hace. Si falta alguien, sale «Falta elegir». Toca una parte para cambiarla." },
    { desde: "1.0.142", pagina: "reunion", sel: [".pf-trata", ".prog-semana"],
        titulo: "De qué trata cada parte", texto: "Con la Guía añadida, toca «De qué trata» debajo de una parte y verás lo que dice: dónde se hace, la lección, las preguntas y los vídeos. Si añadiste el mes hace tiempo, vuelve a añadir la Guía para verlo todo: los nombres se quedan." },
    { desde: "1.0.129", pagina: "reunion", antes: abrirLateral, sel: [".reunion-dos > .lateral", ".velo .lateral"], despues: cerrarVentanas,
        titulo: "Todas las opciones, en el lateral", texto: "Aquí está todo lo que puedes hacer con la semana. En el móvil se abre con «⋯», arriba." },
    { desde: "1.0.130", pagina: "reunion", antes: abrirLateral, sel: [".lateral .lat-ahora", ".lateral .lat-grupo"], despues: cerrarVentanas,
        titulo: "Ahora toca", texto: "El botón grande es lo que sigue: rellenar si faltan nombres, ir a la semana que falta, el PDF si el mes está completo o el Modo reunión si es hoy. Lo que se usa poco está en «Más opciones»." },
    { desde: "1.0.129", pagina: "reunion", antes: parteReunion("maestros:0"), sel: [".lat-sitios", ".lat-persona"],
        titulo: "Solo lo de la parte que tocas", texto: "Al tocar una parte, el lateral enseña solo lo suyo: el estudiante, el ayudante y la sala auxiliar. Al elegir a uno, pasa solo al siguiente que falta." },
    { desde: "1.0.0", pagina: "reunion", antes: parteReunion("tesoros:0"), sel: [".lat-persona", ".prog-fila"],
        titulo: "Elige quién hace cada parte", texto: "Salen primero los que están libres y llevan más tiempo sin parte. En «Ver todos o escribir un nombre» está la lista entera." },
    { desde: "1.0.7", pagina: "reunion", antes: listaReunion, sel: [".velo .leyenda"],
        titulo: "Los puntos de colores", texto: "Verde: libre · naranja: tiene parte 1 o 2 semanas antes o después · rojo: ya tiene algo esa semana. Los libres salen primero." },
    { desde: "1.0.7", pagina: "reunion", antes: listaReunion, sel: [".velo .persona"],
        despues: cerrarVentanas, titulo: "Su última y su próxima parte",
        texto: "Debajo de cada nombre ves cuándo fue su última parte y cuál es la próxima. Tócalo para ponerlo." },
    { desde: "1.0.13", pagina: "reunion", sel: [".opciones-semana"],
        titulo: "Visita y eventos", texto: "Aquí ves si esa semana hay visita del superintendente, asamblea o Conmemoración. Se apuntan en Eventos y todo se adapta solo." },
    { desde: "1.0.13", pagina: "reunion", antes: parteReunion("semana"), sel: ["[data-a=grupos]"], despues: cerrarVentanas,
        titulo: "Grupos de limpieza", texto: "Di qué grupos limpian una semana y la app pone los siguientes solos, de 2 en 2. Las semanas de asamblea no cuentan." },
    { desde: "1.0.22", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=whatsapp]"],
        titulo: "Compartir la semana", texto: "Manda el programa de la semana por WhatsApp, saca el PDF o abre el Modo reunión para el presidente." },
    { desde: "1.0.9", pagina: "reunion", antes: parteReunion("vida:0"), sel: [".lat-mic"], despues: cerrarVentanas,
        titulo: "Partes con micrófonos", texto: "En las partes de Vida cristiana, marca si se usan micrófonos. Quien lleva micrófonos no hace esas partes." },
    { desde: "1.0.0", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=rellenar]"], despues: cerrarVentanas,
        titulo: "O que la app lo rellene", texto: "Pone primero a quien lleva más tiempo sin parte, sin repetir la misma asignación ni la misma pareja. Tiene en cuenta lo que pongas en «Equilibrio». Si no te gusta, «Deshacer»." },
    { desde: "1.0.0", pagina: "reunion", sel: [".revisa"],
        titulo: "Revisa esta semana", texto: "Te avisa si alguien tiene dos cosas, repite parte o va muy seguido. Si todo está bien, sale en verde." },
    { desde: "1.0.38", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=pdf]"], despues: cerrarVentanas,
        titulo: "El PDF del programa", texto: "Vista previa con 1 o 2 semanas por hoja. A la derecha te digo si hay algo mal puesto (alguien con dos cosas, una hermana donde no toca…). Luego lo descargas, imprimes o compartes." },
    { desde: "1.0.1", pagina: "hojitas", sel: ["#pestanas [data-pag=hojitas]", "#nav [data-pag=hojitas]"],
        titulo: "Hojitas", texto: "Aquí salen los estudiantes del mes con sus hojitas S-89, que ya vienen incluidas en castellano y valenciano." },
    { desde: "1.0.47", pagina: "hojitas", sel: [".asig [data-a=hojita]", ".asig .acciones"],
        titulo: "Mandar la hojita", texto: "«Hojita» enseña su hojita. Toca «Abrir su chat»: WhatsApp se abre con el mensaje ya escrito y la hojita copiada; solo tienes que pegarla. Queda marcada con ✓ como mandada." },
    { desde: "1.0.46", pagina: "hojitas", sel: [".asig .marcar-hoj"],
        titulo: "Ya mandada", texto: "Toca «Mandada» en las hojitas que ya has mandado: se marcan con ✓ y las que faltan quedan arriba." },
    { desde: "1.0.26", pagina: "hojitas", sel: [".seg-hojitas [data-s=sustituciones]"],
        titulo: "Sustituciones", texto: "Sustituciones: mira quién tiene parte en cada reunión. Si alguien no puede, toca «No puede» y elige a otro o deja que lo elija la app." },
    { desde: "1.0.27", pagina: "hojitas/sustituciones", sel: [".sus-dias"],
        titulo: "Elige el día", texto: "Arriba están las próximas reuniones. Toca una y ves a todos los que tienen algo ese día." },
    { desde: "1.0.27", pagina: "hojitas/sustituciones", sel: [".sus-fila .no-puede"],
        titulo: "«No puede»", texto: "Si alguien no puede, toca aquí. Te digo quién está libre y lleva más tiempo sin parte, o lo elijo yo. Abajo quedan apuntados los cambios para que avises." },
    { desde: "1.0.46", pagina: "hojitas", sel: [".asig [data-a=hojita]"],
        titulo: "Si alguien no puede", texto: "Abre su «Hojita» y toca «Cambiar persona» para poner a otro hermano o hermana (o usa Sustituciones). Arriba salen los que llevan más tiempo sin parte." },
    { desde: "1.0.9", pagina: "hojitas", antes: abrirLateral, sel: [".lateral [data-a=recordar]"], despues: cerrarVentanas,
        titulo: "Recordatorios por WhatsApp", texto: "Todos los de la semana que viene con su mensaje ya escrito. «Copiar mensaje» o «Abrir WhatsApp» (aunque no tengas su teléfono) y márcalo con ✓ cuando lo mandes. El día que elijas, la app te avisa si faltan." },
    { desde: "1.0.8", pagina: "hojitas", antes: abrirLateral, sel: [".lateral [data-a=hecho]", ".pantalla-inicio [data-a=preparar]"], despues: cerrarVentanas,
        titulo: "Añadir programa ya hecho", texto: "También desde aquí: elige uno o varios PDF del programa con los nombres y salen sus hojitas." },
    { desde: "1.0.46", pagina: "hojitas", sel: [".asig [data-a=hojita]"],
        titulo: "Imprimir una sola", texto: "Para imprimir solo una, abre su «Hojita» y toca «Imprimir». Junto a cada semana tienes también para imprimir esa semana." },
    { desde: "1.0.38", pagina: "hojitas", antes: abrirLateral, sel: [".lateral [data-a=todas]"], despues: cerrarVentanas,
        titulo: "Elige cuáles imprimir", texto: "Marcas las que quieras: unas pocas de una semana, el mes entero o todo menos una semana. Salen 4 por hoja." },
    { desde: "1.0.9", pagina: "servicios", sel: ["#pestanas [data-pag=servicios]", "#nav [data-pag=servicios]"],
        titulo: "Servicios", texto: "La tabla de siempre: oración, acomodador, micros, vídeo/sonido, plataforma y lector de La Atalaya, el miércoles y el sábado." },
    { desde: "1.0.32", pagina: "servicios", sel: [".barra [data-a=meses]"],
        titulo: "Elige los meses", texto: "Ves y preparas los meses que quieras: uno, dos o los que elijas. Se marcan tocándolos." },
    { desde: "1.0.10", pagina: "servicios", sel: [".tabla-serv-env", ".serv-movil"],
        titulo: "Toca un nombre para cambiarlo", texto: "Sale la lista de los que pueden, con quién está libre. En rojo, si choca con su parte en la reunión. Toca la fecha para marcar una semana de asamblea." },
    { desde: "1.0.13", pagina: "servicios", sel: [".tabla-serv tr.semana-ini td.fecha"],
        titulo: "Cada semana, un bloque", texto: "La oración es de cada reunión (miércoles arriba, sábado abajo). Lo demás es una sola casilla: los mismos dos hermanos los dos días." },
    { desde: "1.0.24", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Más opciones", texto: "Lo que no se usa a diario: quién puede hacer cada puesto, si el sábado van otros hermanos, añadir una tabla hecha (desde una foto) o borrarlo todo." },
    { desde: "1.0.18", pagina: "servicios", sel: [".revisa"],
        titulo: "Revisa los servicios", texto: "Te avisa de quién sirve semanas seguidas, quién tiene ya una parte esa semana o dos servicios a la vez. Toca un nombre de «Cambiar por» y queda cambiado." },
    { desde: "1.0.23", pagina: "servicios", sel: [".tabla-serv-env td.nombre-c", ".serv-movil .sm-quien button"],
        titulo: "Poner o quitar", texto: "Toca un puesto: arriba sale quién está y el botón para quitarlo, y debajo los que te recomiendo (los que más tiempo llevan sin hacerlo)." },
    { desde: "1.0.9", pagina: "servicios", antes: abrirLateral, sel: [".lateral [data-a=rellenar]"], despues: cerrarVentanas,
        titulo: "Rellenar en rueda", texto: "Sin choques con la reunión y en rueda: quien estuvo en vídeo o sonido pasa a plataforma, de plataforma a micros y de micros a vídeo o sonido. Si ya hay nombres, te pregunta si repartirlo todo de nuevo o solo los huecos. Tiene en cuenta «Equilibrio»." },
    { desde: "1.0.38", pagina: "servicios", antes: abrirLateral, sel: [".lateral [data-a=pdf]"], despues: cerrarVentanas,
        titulo: "Ver, imprimir o compartir", texto: "Ves el PDF en vertical y a la derecha si hay algo mal (alguien que repite o choca). Desde ahí lo imprimes, lo descargas, lo compartes o copias el texto para WhatsApp." },
    { desde: "1.0.37", pagina: "equilibrio", sel: ["#nav [data-pag=equilibrio]", ".titulo-pag"],
        titulo: "Equilibrio", texto: "Aquí decides cuánto sale cada uno al pulsar «Rellenar», en Servicios y en la Reunión." },
    { desde: "1.0.37", pagina: "equilibrio", sel: [".equi-grupos"],
        titulo: "Por grupos", texto: "Para ancianos, siervos y los demás, en cada puesto: «Menos» sale la mitad, «Más» el doble y «Mucho más» el triple. De serie, en La Atalaya leen más los siervos." },
    { desde: "1.0.43", pagina: "equilibrio", sel: [".prevision"],
        titulo: "Lo que va a salir", texto: "Cuántos de cada grupo saldrán de cada 4 semanas con lo que has puesto. Cada mes salen de todos los grupos, aunque más del que esté en «Más»." },
    { desde: "1.0.37", pagina: "equilibrio", sel: [".equi-comova"],
        titulo: "Cómo va", texto: "Cuántas veces ha salido de media cada grupo en los últimos meses. Así compruebas si está equilibrado." },
    { desde: "1.0.39", pagina: "equilibrio", sel: [".equi-pers .filtros"],
        titulo: "Filtrar", texto: "Ve solo a los hermanos, las hermanas, los ancianos, los siervos, los publicadores bautizados o no bautizados, o los estudiantes de la Biblia." },
    { desde: "1.0.37", pagina: "equilibrio", sel: [".equi-pers .equi-fila select.nivel"],
        titulo: "Una persona en concreto", texto: "«En todo» cambia cuánto sale en todo lo que hace." },
    { desde: "1.0.37", pagina: "equilibrio", sel: [".equi-pers [data-a=puesto]"],
        titulo: "Solo en un puesto", texto: "Con «Por puesto» lo ajustas en una sola cosa: por ejemplo, que haga más micros o menos oraciones. Se aplica la próxima vez que pulses «Rellenar»." },
    { desde: "1.0.16", pagina: "eventos", sel: ["#pestanas [data-pag=eventos]", "#nav [data-pag=eventos]"],
        titulo: "Eventos especiales", texto: "Su propio apartado: asambleas, Conmemoración, visita del superintendente u otros. Se apuntan una vez y todo se adapta solo." },
    { desde: "1.0.16", pagina: "eventos", sel: [".ev-tiles"],
        titulo: "Añadir un evento", texto: "Toca el tipo, elige el día y listo. Debajo verás los próximos, con lo que cambia cada uno." },
    { desde: "1.0.49", pagina: "territorios", sel: ["#pestanas [data-pag=territorios]", "#nav [data-pag=territorios]", ".titulo-pag"],
        titulo: "Territorios", texto: "Aquí llevas los territorios: quién tiene cada uno, desde cuándo y cuáles llevan más tiempo sin trabajarse." },
    { desde: "1.0.49", pagina: "territorios", antes: abrirLateral, sel: [".pantalla-inicio [data-a=preparar]", ".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Importar el S-13", texto: "Descarga del Drive el S-13 en Word (.docx) e impórtalo: salen todos los territorios y quién tiene cada uno. Cuando ya tienes territorios, tócalo en «S-13 › Actualizar el S-13»." },
    { desde: "1.0.57", pagina: "territorios", antes: abrirLateral, sel: [".pantalla-inicio [data-a=csv]", ".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Importar una lista (CSV)", texto: "Si tienes los territorios en Excel, Google Sheets u Hourglass, guárdalos en CSV e impórtalos: salen todos de golpe con su número, nombre y notas. Si lo importas otra vez, solo se añade o se corrige lo que cambie. Cuando ya tienes territorios, está en «Más opciones › Importar»." },
    { desde: "1.0.49", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=entregar]"], despues: cerrarVentanas,
        titulo: "Entregar un territorio", texto: "Eliges el territorio (arriba, los que llevan más tiempo sin trabajarse), a quién y la fecha. Se apunta solo en el S-13. Recuerda asignarlo también en Hourglass." },
    { desde: "1.0.49", pagina: "territorios", sel: [".terr-fila:not(.libre) .btn"],
        titulo: "Devuelto", texto: "Cuando te lo devuelven, toca aquí: se pone la fecha en que se completó y el territorio queda libre." },
    { desde: "1.0.49", pagina: "territorios", sel: [".terr-filtros"],
        titulo: "Buscar y filtrar", texto: "Ve solo los entregados, los libres o los que llevan más de 4 meses fuera (el aviso lo cambias en «Más opciones › Opciones»), o busca por número o por nombre." },
    { desde: "1.0.49", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=mapas]"], despues: cerrarVentanas,
        titulo: "Los mapas", texto: "Añade las imágenes de los mapas o el .zip de la carpeta del Drive. Por el nombre de cada imagen sé qué territorios trae." },
    { desde: "1.0.49", pagina: "territorios", sel: [".terr-fila"],
        titulo: "La ficha de cada territorio", texto: "Toca un territorio para ver su mapa y su historial, corregir fechas, recortar solo su parte del mapa o mandarlo por WhatsApp." },
    { desde: "1.0.49", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=entregar]"], despues: cerrarVentanas,
        titulo: "Para quien no tiene la app", texto: "En su ficha de Hermanos, en «Contacto», marca que no tiene la app de territorios. Al entregarle uno, te preparo el mapa con el mensaje para WhatsApp." },
    { desde: "1.0.50", pagina: "territorios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Añadir territorio", texto: "En «Más opciones › Añadir territorio»: eliges el número y haces su mapa aquí mismo. Si ese número ya existe, se mete en su sitio y los siguientes suben uno." },
    { desde: "1.0.50", pagina: "territorios", sel: [".terr-fila"],
        titulo: "Editar un territorio", texto: "En su ficha, «Editar»: hacer su mapa aquí, cambiar la imagen (PNG o PDF), recortar, cambiar el número, ocultarlo o quitarlo si ya no existe (los siguientes bajan un número)." },
    { desde: "1.0.50", pagina: "territorios", sel: [".terr-fila"],
        titulo: "Hacer el mapa en la app", texto: "Sin My Maps ni la plantilla: buscas la calle, tocas las esquinas de la zona, pones el punto y sale la tarjeta de siempre, con su número y el QR que abre Google Maps justo ahí." },
    { desde: "1.0.50", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=mapas]"], despues: cerrarVentanas,
        titulo: "Cada uno, recortado solo", texto: "Al añadir las hojas de mapas, cada territorio se recorta solo de su hoja: en su ficha y en WhatsApp sale solo el suyo." },
    { desde: "1.0.50", pagina: "territorios", sel: [".terr-filtros"],
        titulo: "Territorios ocultos", texto: "Los que tiene otra congregación los puedes ocultar (en «Opciones», todos de una vez). No salen en la lista, pero sí en el S-13." },
    { desde: "1.0.51", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=nuevo]"], despues: cerrarVentanas,
        titulo: "Mapas al día", texto: "Al hacer un mapa, el callejero y la foto aérea son los oficiales del Instituto Geográfico Nacional, y puedes ver las fincas del Catastro para dibujar la zona justo por su borde. El QR se ve ya en el recuadro." },
    { desde: "1.0.55", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=nuevo]"], despues: cerrarVentanas,
        titulo: "Elige el mapa", texto: "Al hacer un mapa eliges el proveedor: OpenStreetMap, Esri (calles o satélite), el IGN… y también MapTiler, MapBox o Thunderforest con tu clave gratuita, como en Hourglass." },
    { desde: "1.0.55", pagina: "territorios", sel: [".terr-fila"],
        titulo: "El número, también en la imagen", texto: "Si cambias el número de un territorio (o quitas uno y se corren los siguientes), el número del recuadro de su mapa también cambia." },
    { desde: "1.0.56", pagina: "territorios", sel: [".terr-fila:not(.libre) .btn"],
        titulo: "Devuelto o renovado", texto: "Al tocar aquí eliges si lo ha terminado (queda libre) o si lo renueva (se le vuelve a apuntar). Las dos cosas se apuntan en el S-13." },
    { desde: "1.0.56", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=entregar]"], despues: cerrarVentanas,
        titulo: "Avisar en el grupo", texto: "Al entregar, devolver o renovar te preparo el aviso para el grupo de territorios: nombre, número, fecha y si está entregado, devuelto o renovado. Se abre WhatsApp y eliges el grupo. En la ficha de cada territorio puedes avisar también de una entrega pasada." },
    { desde: "1.0.49", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=s13]"], despues: cerrarVentanas,
        titulo: "El S-13", texto: "El Registro de asignación de territorio con todo lo apuntado aquí. Lo puedes corregir casilla a casilla, verlo e imprimirlo, o descargarlo en Word para subirlo al Drive." },
    { desde: "1.0.54", pagina: "territorios", antes: abrirLateral, sel: ["[data-a=deshacer]", ".lateral [data-a=entregar]"], despues: cerrarVentanas,
        titulo: "Deshacer", texto: "¿Te has equivocado? Después de cada cambio (entregar, devolver, borrar, cambiar un número…) sale «Deshacer» abajo y aquí arriba. Si está bien, déjalo así." },
    { desde: "1.0.13", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Modo oscuro", texto: "En tu perfil (arriba a la derecha) › Editar perfil › Apariencia: clara, oscura o como tenga el móvil." },
    { desde: "1.0.0", pagina: "mas", para: "todo", sel: ["[data-op=copia]"],
        titulo: "Copia de seguridad", texto: "Tus datos están solo en este dispositivo. Haz copias de vez en cuando y úsalas para pasarlos a otro móvil u ordenador." },
    { desde: "1.0.134", pagina: "mas/ajustes", para: "responsable", sel: [".ajustes [data-k=oracion_final_en_reunion]"],
        titulo: "Oración final entre semana", texto: "En Ajustes eliges si la oración final se asigna en Servicios o en el programa de la reunión. Si eliges el programa, el presidente hace la oración inicial y la oración final se pone al final del programa." },
    { desde: "1.0.114", pagina: "mas", para: "todo", sel: ["[data-op=copia]"],
        titulo: "Copia con mapas", texto: "Al guardar una copia manual se incluyen las imágenes de mapas que tienes en este dispositivo. Puedes abrirla en otra instalación de Atril." },
    { desde: "1.0.8", pagina: "mas", sel: ["[data-op=movil]"],
        titulo: "Descargar o compartir Atril", texto: "El programa para Windows (.exe) o, en iPhone, iPad, Mac y Android, cómo ponerla en la pantalla de inicio como una app. Aquí también pasas el enlace por WhatsApp; para entrar, la otra persona necesitará el código de la congregación." },
    { desde: "1.0.43", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Qué hago en la app", texto: "En tu perfil (arriba a la derecha) › Editar perfil › Qué hago en la app. Puedes elegir una o varias cosas: por ejemplo, preparar la reunión y también los servicios. Verás solo lo tuyo." },
    { desde: "1.0.40", pagina: "mas", sel: ["[data-op=nube]"],
        titulo: "En línea", texto: "Para trabajar entre varios: quien prepara la reunión, quien hace las hojitas y quien hace los servicios con los mismos datos. Lo que cambia uno, les llega solo a los demás." },
    { desde: "1.0.42", pagina: "enlinea", sel: [".enlinea-estado", ".enlinea-op"],
        titulo: "El código de la congregación", texto: "Para entrar en Atril hace falta el código de tu congregación. Quien creó el espacio lo tiene aquí para pasarlo a los demás. Los datos van cifrados: solo los ve quien tiene el código." },
    { desde: "1.0.40", pagina: "enlinea", sel: ["[data-a=mandar]", ".enlinea-op [data-a=unir]"],
        titulo: "Invitar y ver quién está", texto: "«Mandar invitación» envía el enlace y el código por WhatsApp. Abajo ves quién está y qué hace cada uno. Arriba, junto al nombre, el punto verde dice que está todo al día." },
    { desde: "1.0.63", pagina: "servicios", sel: [".serv-progs", ".barra"],
        titulo: "Ver el programa de la reunión", texto: "Debajo de «Servicios» tienes el programa de la reunión de cada mes, con si ya está hecho o le faltan partes. Tócalo para verlo en PDF (solo verlo; lo cambia quien prepara la reunión). En «Ver todos» están todos los meses." },
    { desde: "1.0.88", pagina: "hermanos", para: "reunion hojitas servicios discursos", sel: [".h-grupos"],
        titulo: "Hermanos en bloques", texto: "Arriba, cada grupo es un bloque con cuántos hay: tócalo para ver solo a esos. Debajo, cada hermano en su tarjeta con su última parte y sus etiquetas." },
    { desde: "1.0.88", pagina: "hermanos", para: "reunion hojitas", sel: [".h-etiquetas", ".h-tarj"],
        titulo: "Etiquetas: padre, madre, joven…", texto: "En la ficha de cada hermano, en «Datos › Etiquetas», marca si es padre o madre, casado, joven, mayor o precursor. Aquí arriba ves a los de cada etiqueta." },
    { desde: "1.0.88", pagina: "reunion", antes: parteReunion("vida:0"), sel: [".perfil-parte.si", ".perfil-parte", ".barra"], despues: cerrarVentanas,
        titulo: "Partes para padres, jóvenes o ancianos", texto: "Al leer la Guía miro de qué trata cada parte. Si habla de hijos, al rellenar se la doy a padres o madres; si es un tema delicado, como la sangre, a ancianos o siervos ministeriales. Toca «Para…» para cambiarlo." },
    { desde: "1.0.95", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=mapas]", "[data-b=mapas]", ".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Mapas que ocupan poco", texto: "Con En línea, los mapas se suben en tamaño reducido para que ocupen poco en la congregación (en tu dispositivo se queda la original). Las imágenes que quitas de «Mapas» se borran también de En línea a los pocos días." },
    { desde: "1.0.97", pagina: "enlinea", para: "responsable", sel: [".cong-numero", ".enlinea-estado"],
        titulo: "Sin congregaciones repetidas", texto: "Al crear una congregación se escribe su número. Si ya está en Atril, no se crea otra: tu cuenta queda hecha y el responsable te acepta. Si tu congregación es de antes, el responsable pone el número aquí una vez." },
    { desde: "1.0.98", pagina: "hermanos", para: "todo", sel: ["[data-a=nuevo]"],
        titulo: "Añadir hermanos desde un archivo", texto: "En «Añadir › Desde un archivo» sube la lista de la congregación (Excel, CSV, Word, PDF o una foto). Antes de guardar ves a quién he encontrado y eliges si es hermano o hermana y su privilegio. Los que ya están salen desmarcados." },
    { desde: "1.0.98", pagina: "discursos", antes: abrirLateral, sel: [".lateral [data-a=orador]", ".barra"], despues: cerrarVentanas,
        titulo: "Oradores desde Excel o CSV", texto: "En «Añadir oradores › Desde un archivo» ahora se lee bien la tabla: nombre y apellidos por separado, títulos encima, varias hojas y las tildes. Antes de importar ves cada orador con su congregación y sus bosquejos y quitas a quien sobre." },
    { desde: "1.0.99", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Diseño de la tabla de servicios", texto: "En «Más opciones › Diseño de la tabla» eliges cuántos acomodadores, micros o plataformas hacen falta, en qué orden van las columnas y cómo se llama cada una. Se ve igual en la tabla, en el móvil, al rellenar y en el PDF (también en vuestra propia plantilla)." },
    { desde: "1.0.148", pagina: "hermanos", para: "reunion hojitas servicios territorios discursos ppoc", sel: [".h-tarj"],
        titulo: "La ficha, por secciones", texto: "Toca un nombre: las secciones están al lado (en el móvil, en una lista) y cada una dice cuántas cosas tiene marcadas. Se guarda al momento." },
    { desde: "1.0.148", pagina: "hermanos", para: "reunion", sel: [".h-tarj"],
        titulo: "Siervos que presiden y ancianos como estudiantes", texto: "En «Reunión entre semana» puedes marcar «Presidente» a un siervo ministerial. En «Como estudiante», a un anciano la lectura de la Biblia y el discurso. Hasta que no lo marques, no les toca." },
    { desde: "1.0.148", pagina: "reunion", sel: [".revisa", ".prog-semana"],
        titulo: "Menos avisos y una sola tarea", texto: "Atril avisa de que alguien repite solo si otro hermano libre podía hacerlo, y te dice quién. Al rellenar, quien ya sirve esa semana no recibe también una parte, salvo que no quede nadie más." },
    { desde: "1.0.179", pagina: "reunion", sel: [".prog-fila[data-sel=semana]", ".prog-semana"],
        titulo: "Los nombres de las canciones", texto: "Donde sale el número de una canción, sale también su nombre y el texto bíblico en el que se basa: en el programa, en el Modo reunión y en el PDF. Si pones una más nueva, Atril busca su nombre en jw.org." },
    { desde: "1.0.179", pagina: "finde", sel: [".prog-fila[data-sel=cancion]", ".finde-dos .prog-semana"],
        titulo: "La canción del discurso, con su nombre", texto: "Al escribir el número que te da el orador, debajo aparecen el nombre y el texto bíblico. Así ves enseguida si te has equivocado de número." },
    { desde: "1.0.143", pagina: "finde", sel: [".finde-dos .prog-semana"],
        titulo: "La reunión del fin de semana, aparte", texto: "Tiene su propio apartado: presidente, discurso público, canción del discurso y estudio de La Atalaya. Toca una línea para cambiarla. En el móvil se abre desde la agenda." },
    { desde: "1.0.143", pagina: "finde", sel: [".prog-fila[data-sel=discurso]"],
        titulo: "El discurso viene de Discursos", texto: "El orador y el bosquejo son los que hay apuntados en Discursos para ese día. Si los cambias en un sitio, cambian en los dos. La canción la escribes tú, en la línea de abajo." },
    { desde: "1.0.143", pagina: "finde", sel: [".prog-fila[data-sel=conductor]"],
        titulo: "El tema de La Atalaya, de jw.org", texto: "Atril busca solo en jw.org el tema de cada semana. Si aún no está publicado, lo puedes escribir tú al tocar la línea." },
    { desde: "1.0.143", pagina: "finde", sel: [".prog-fila[data-sel=lector]", ".finde-dos .prog-semana"],
        titulo: "El lector, el mismo que en Servicios", texto: "El lector y el presidente son los de Servicios. Si aún no hay nadie, elígelo tú o toca «Rellenar este fin de semana» y Atril propone a quien más tiempo lleva sin hacerlo." },
    { desde: "1.0.143", pagina: "mas/ajustes", para: "responsable", sel: [".ajustes [data-k=conductor_atalaya]"],
        titulo: "Quién conduce siempre La Atalaya", texto: "Elige aquí al anciano que conduce el estudio de La Atalaya y saldrá puesto todas las semanas. Si un día la conduce otro, cámbialo solo ese día en Reunión fin de semana." },
    { desde: "1.0.145", pagina: "coordinacion/superintendente", sel: [".coord-super", ".coord-seg"],
        titulo: "Para el superintendente", texto: "En Coordinación › Superintendente descargas el S-13 del año de servicio y la asistencia a las reuniones. Elige el año arriba. El S-13 solo le sale a quien lleva los territorios." },
    { desde: "1.0.144", pagina: "territorios", sel: [".tb-visita", ".terr-panel"],
        titulo: "La visita del superintendente, en una línea", texto: "Cuando se acerca la visita, sale aquí a todo lo ancho, con el botón «Apartar» al lado. Al apartar los dos territorios te dice cuáles son." },
    { desde: "1.0.140", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=s13]"], despues: cerrarVentanas,
        titulo: "Actualizar el S-13", texto: "Si el S-13 del Drive ha cambiado, descárgalo en Word y súbelo aquí, con «Actualizar el S-13». Ves qué es nuevo, qué se ha devuelto y qué se ha corregido, y guardas solo lo que dejes marcado." },
    { desde: "1.0.184", pagina: "ppoc/hermanos", para: "ppoc", sel: [".ppoc-dia-boton", ".ppoc-hfiltro", ".titulo-pag"],
        titulo: "El día entero y su hora", texto: "Cada turno sale con el día completo y la hora que pusiste en «Turnos», por ejemplo «Martes, de 10:00 a 12:30». También en la ficha de cada hermano. Si cambias la hora del turno, aquí cambia sola." },
    { desde: "1.0.181", pagina: "hermanos", para: "ppoc", sel: [".h-limite", ".h-tarj"],
        titulo: "Predicación pública en Hermanos", texto: "En «Hermanos», quien lleva solo la predicación pública abre a cada uno directamente en «Predicación pública»: marca qué días sale y cuándo estará fuera. Las asignaciones de la reunión no le salen. Los grupos los ve, pero no los cambia." },
    { desde: "1.0.181", pagina: "inicio", sel: ["[data-a=ver-reunion]", ".sem-reuniones", "[data-reunion]"],
        titulo: "Cada uno cambia solo lo suyo", texto: "Cada uno cambia lo de su tarea en su apartado. Lo de otra tarea que le sirve lo ve con «Solo para verlo». La planificación de las dos reuniones la miran todos en «Esta semana», con «Ver la reunión»." },
    { desde: "1.0.181", pagina: "inicio", sel: [".ini-yo", ".sem-mas", "#perfil-btn"],
        titulo: "Tus turnos de predicación", texto: "En «Lo que te toca», cada uno ve también sus turnos de predicación pública y las salidas que dirige, junto a sus partes y sus servicios. Con «Al calendario» pasan a su móvil." },
    { desde: "1.0.183", pagina: "inicio", sel: ["#nav [data-pag=reunion]", "#nav", "#pestanas"],
        titulo: "El menú, más grande", texto: "En el ordenador, los apartados tienen la letra y los iconos más grandes. Si no caben todos, baja con la rueda del ratón encima del menú: el buscador, «Mis horas» y tu nombre se quedan siempre a la vista." },
    { desde: "1.0.177", pagina: "modo", sel: [".mo-dos", ".barra"],
        titulo: "Modo reunión, en el menú", texto: "Elige la semana y abre la reunión de entre semana o la del fin de semana. Usa lo mismo que el programa: si alguien cambia algo, aquí también cambia, aunque lo tengas abierto. Si sales y vuelves a entrar, sigue por donde iba." },
    { desde: "1.0.177", pagina: "modo", sel: [".mo-horas", ".mo-dos"],
        titulo: "Las horas, solo del Modo reunión", texto: "Marca la casilla para ver a qué hora empieza y acaba cada parte. Vale solo para el Modo reunión de este dispositivo: no cambia el PDF." },
    { desde: "1.0.177", pagina: "inicio", sel: ["#nav .nav-n:not(.oculto)", "#pestanas .nav-n:not(.oculto)", "#nav [data-pag=reunion]", "#pestanas"],
        titulo: "Un punto rojo donde falta algo", texto: "El menú ya no lleva números: si en un apartado falta algo, sale un punto rojo." },
    { desde: "1.0.177", pagina: "inicio", sel: ["#nav [data-pag=mishoras]", "#pestanas"],
        titulo: "«Mis horas», para todos", texto: "Le sale a todo el mundo, haga lo que haga en la app, también a quien espera el permiso del responsable. En el móvil está en «Más»." },
    { desde: "1.0.173", pagina: "enlinea", para: "responsable", sel: [".miembros", ".barra"],
        titulo: "A cada dispositivo, solo lo suyo", texto: "Quien lleva una tarea recibe solo los datos de esa tarea. Las notas, y quién ya no está en la congregación, solo los recibe quien lo lleva todo. Si le cambias la tarea, lo de antes se quita de su dispositivo." },
    { desde: "1.0.171", pagina: "enlinea", sel: [".miembros", ".barra"],
        titulo: "Lo que vas a hacer lo acepta el responsable", texto: "Cada uno elige qué va a hacer en la congregación, pero es una petición: no cambia nada hasta que el responsable la acepta. Para pedir otra cosa: tu nombre › «Editar perfil» › «Qué hago en la app». El responsable lo ve en «Quién está» y lo acepta, lo cambia o lo deja como estaba." },
    { desde: "1.0.167", pagina: "servicios", sel: [".tabla-serv-env", ".serv-movil"],
        titulo: "Quien está fuera, avisado", texto: "Si un hermano tiene apuntado en su ficha que estará fuera, al tocar un hueco de Servicios ya no sale entre los recomendados. Y si ya estaba puesto, sale en los avisos." },
    { desde: "1.0.167", pagina: "reunion", sel: [".semana-nav"],
        titulo: "Pasar de semana con el dedo", texto: "En el móvil y en el iPad, desliza el programa hacia un lado para ver la semana siguiente o la anterior. Vale para las dos reuniones." },
    { desde: "1.0.167", pagina: "inicio", sel: ["#nav [data-pag=mishoras]", "#pestanas [data-pag=mas]"],
        titulo: "El menú, mejor ordenado", texto: "«Mis horas» está ahora abajo del todo, en «Personal». Las reuniones, Discursos, Servicios y Hojitas van seguidos, y después la predicación. En el móvil los tienes en «Más», por grupos." },
    { desde: "1.0.167", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Mi disponibilidad", texto: "Toca tu nombre y «Mi disponibilidad»: pones cuándo puedes, si estarás fuera y qué días sales en la predicación pública. Lo puede hacer cada uno con su ficha, aunque lleve otra tarea." },
    { desde: "1.0.167", pagina: "enlinea", para: "responsable", sel: [".miembros", ".barra"],
        titulo: "Cada uno ve lo suyo de los hermanos", texto: "En «En línea › Permisos» eliges las tareas de cada uno. Todos ven la lista de hermanos, pero en cada ficha solo lo de su tarea: quien lleva la predicación pública, cuándo puede cada uno y qué días sale." },
    { desde: "1.0.167", pagina: "hermanos", para: "todo", sel: [".h-limite", ".h-tarj"],
        titulo: "Las fichas enteras, solo quien las lleva", texto: "Añadir o borrar hermanos, cambiar su privilegio, su situación o su grupo y hacer copias de seguridad lo hacen el responsable y quien tiene todas las tareas." },
    { desde: "1.0.163", pagina: "inicio", para: "reunion hojitas servicios discursos", sel: [".sem-pie [data-a=abrir-modo]", ".sem-reunion"],
        titulo: "El Modo reunión, a la vista", texto: "En «Esta semana», cada reunión tiene su botón «Modo reunión»: cada parte en grande, con quién la hace y su tiempo. También lo tienes encima del programa, en las dos reuniones." },
    { desde: "1.0.163", pagina: "finde", sel: [".abre-modo", ".finde-dos .prog-semana"],
        titulo: "Modo reunión, también el fin de semana", texto: "Al tocarlo salen las canciones, el discurso público con su orador y el estudio de La Atalaya con quien lo conduce y quien lo lee, cada uno con su reloj. Con el botón del reloj pones a qué hora empieza." },
    { desde: "1.0.163", pagina: "reunion", sel: [".abre-modo", ".prog-semana"],
        titulo: "De qué trata, solo si lo tocas", texto: "En el Modo reunión cada sección se anuncia con su nombre, y debajo ves la parte y quién la hace. «De qué trata» está cerrado: tócalo para abrirlo. En el móvil, «Ver todas las partes» enseña la reunión entera." },
    { desde: "1.0.162", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=horas-partes]", ".prog-semana"], despues: cerrarVentanas,
        titulo: "La hora de cada parte", texto: "En «Hora de la reunión» dices a qué hora empieza y Atril pone a qué hora empieza y termina cada parte del programa." },
    { desde: "1.0.162", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=modo-reunion]", ".prog-semana"], despues: cerrarVentanas,
        titulo: "De qué trata, también en el Modo reunión", texto: "En «De qué trata», debajo del reloj, está lo que dice la Guía de cada parte: dónde se hace, la lección y las indicaciones. Arriba, el botón del reloj pone o quita las horas." },
    { desde: "1.0.162", pagina: "reunion", sel: [".prog-sec .ico-reu", ".prog-semana"],
        titulo: "Los iconos de la Guía, en la reunión", texto: "En el programa de la semana, cada sección lleva su icono: la gema en Tesoros de la Biblia, la espiga en Seamos mejores maestros y la oveja en Nuestra vida cristiana. También salen en el Modo reunión." },
    { desde: "1.0.162", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=diseno-pdf]", ".lateral [data-a=pdf]"], despues: cerrarVentanas,
        titulo: "Y también en el PDF", texto: "El programa que imprimes o mandas lleva los mismos iconos y las notas junto a las canciones. Si usáis vuestra propia plantilla, los pones tú: en «Diseño del PDF», abre la vuestra y elígelos en «Iconos de la Guía»." },
    { desde: "1.0.161", pagina: "ppoc", sel: [".ppoc-semanas", "[data-p=salidas]", ".ppoc-seg"],
        titulo: "El mes de las salidas, a la vista", texto: "En «Salidas» ves el primer sábado, el segundo, el tercero… y quién sale cada uno. Toca uno para cambiarlo: toda la congregación, cada grupo en su sitio, de dos en dos, algunos grupos o uno cada vez, por turno. Se repite todos los meses. Si está vacío, «Rellenar con lo más corriente» lo pone todo de un toque." },
    { desde: "1.0.161", pagina: "ppoc", sel: [".ppoc-rueda", "[data-p=salidas]", ".ppoc-seg"],
        titulo: "Grupos de dos en dos", texto: "Las parejas duran todo el mes y al siguiente cambian (1 y 2, luego 1 y 3…). Debajo ves las de este mes y las del que viene. Si prefieres que sean «Siempre los mismos», toca esa semana y elígelas. Para cambiar solo un día, toca esa salida en «Mes»." },
    { desde: "1.0.161", pagina: "ppoc", sel: [".ppoc-semanas", "[data-p=salidas]", ".ppoc-seg"],
        titulo: "Dónde se reúnen", texto: "Al tocar una semana eliges también el lugar. Si aún no lo sabes, deja «Por decidir» para un grupo o para las parejas; cuando lo sepas, toca esa salida en «Mes» y escríbelo. Los lugares y los extras están abajo, recogidos." },
    { desde: "1.0.160", pagina: "ppoc", sel: ["[data-p=hermanos]", ".ppoc-seg"],
        titulo: "Matrimonios, siempre juntos en el turno", texto: "Al rellenar el mes, si los dos pueden ese día, van los dos o no va ninguno, también en los turnos de 3 y aunque el hermano dirija la salida. Si uno no puede, el otro va como siempre. Se separan solo si el turno es de una plaza, si prefieren a otra persona o si quitas «Que salgan juntos en la predicación» en su ficha." },
    { desde: "1.0.160", pagina: "ppoc", sel: [".ppoc-vista", ".ppoc-seg"],
        titulo: "Primero, quien no ha ido", texto: "Quien fue a un carrito la semana anterior deja paso a los demás, también al empezar el mes. Y si llevan los mismos turnos, va antes quien fue menos el mes anterior. Solo se repite si no hay nadie más. Para aplicarlo a un mes ya hecho, usa «Repartir todo de nuevo»." },
    { desde: "1.0.159", pagina: "mishoras", sel: [".hr-reg", ".hr-mes"],
        titulo: "Registrar tiempo con un toque", texto: "Está arriba del todo en «Mis horas»: toca cuánto has predicado hoy, o escribe tú las horas y los minutos y pulsa «Apuntar». Para otro día, «Otro día»." },
    { desde: "1.0.159", pagina: "mishoras", sel: [".hr-crono", ".hr-reg"],
        titulo: "Un cronómetro para predicar", texto: "Pulsa «Empezar el cronómetro» al salir a predicar. Lo puedes pausar, y sigue contando aunque cierres Atril. Con «Terminar» repasas el tiempo y lo guardas." },
    { desde: "1.0.159", pagina: "mishoras", sel: ["[data-a=margen]", ".hr-mes"],
        titulo: "Un margen de horas", texto: "Con «Poner margen» planificas unas horas de más, por si algún día no puedes salir. Atril te dice cuánto te falta contando ese margen." },
    { desde: "1.0.159", pagina: "mishoras", sel: ["[data-a=salida]", ".hr-mes"],
        titulo: "Los turnos de la PPAM", texto: "Al añadir una salida, elige «PPAM» y toca el turno: T1 (9 a 12), T2 (12 a 15), T3 (15 a 18) o T4 (18 a 21). También en tus días fijos." },
    { desde: "1.0.159", pagina: "mishoras", sel: [".hr-dias", ".hr-mes"],
        titulo: "Copiar un día en otros", texto: "Toca un día que ya tenga algo y pulsa «Copiar este día en otros». Luego toca los días donde lo quieras y pulsa «Pegar»: se pone a la misma hora en todos." },
    { desde: "1.0.156", pagina: "mishoras", sel: [".hr-mes .hr-top", ".barra"],
        titulo: "Mis horas", texto: "Un apartado solo para ti. La primera vez te pregunta qué precursorado haces (15, 30 o 50 horas), tus días fijos y cuántos días tienes de PPAM y de PPOC. Luego ves cuánto llevas y cuánto te falta." },
    { desde: "1.0.156", pagina: "mishoras", sel: [".hr-dias", ".hr-mes"],
        titulo: "Tu calendario", texto: "Toca un día para añadir una salida o para apuntar lo que has hecho. Si te ponen en un turno de Predicación pública, ese día entra solo, sin que hagas nada." },
    { desde: "1.0.156", pagina: "mishoras", sel: [".hr-sem"],
        titulo: "Tus días fijos", texto: "Con «Cambiar mis días fijos» dices qué días sales siempre y a qué hora. Se ponen solos en todos los meses. Un día suelto lo puedes quitar tocándolo en el calendario." },
    { desde: "1.0.156", pagina: "mishoras", sel: [".hr-inf"],
        titulo: "Enviar tu informe", texto: "Al acabar el mes, «Enviar mi informe» se lo manda a quien lleva las horas de la congregación: si participaste, tus cursos y, si eres precursor, las horas. Tu calendario no lo ve nadie." },
    { desde: "1.0.156", pagina: "horas", sel: [".hr-mes", ".barra"],
        titulo: "Horas de la congregación", texto: "Aquí se recogen los informes de cada mes: cuántos han informado, los totales de publicadores, auxiliares y regulares, y quién falta. Lo ve el responsable y a quien él dé el permiso «Llevo las horas de la congregación»." },
    { desde: "1.0.156", pagina: "horas", sel: [".hr-grupo"],
        titulo: "Apuntar un informe", texto: "Toca el círculo si participó. A los precursores les sale además la casilla de las horas. Toca el nombre para poner los cursos, una nota o si es auxiliar o regular. Lo que envía cada uno desde «Mis horas» se apunta solo." },
    { desde: "1.0.155", pagina: "ppoc", sel: ["[data-p=salidas]", ".ppoc-seg"],
        titulo: "Sin carritos en las asambleas", texto: "Si en «Salidas» tienes marcado «Semanas especiales», los días de asamblea ya no se ponen ni salidas ni carritos al rellenar el mes. La asamblea se apunta en Eventos especiales. Lo que ya estaba puesto no se quita solo." },
    { desde: "1.0.154", pagina: "ppoc", sel: ["[data-p=hermanos]", ".ppoc-seg"],
        titulo: "Dirigir y salir con su pareja", texto: "Si alguien dirige la salida de la congregación y ese mismo día quiere ir al carrito, Atril ya no lo separa de su cónyuge ni de con quien prefiere salir, aunque la salida y el turno no estén vinculados. En «Quién sale» tiene que tener marcadas las dos cosas: participar y dirigir." },
    { desde: "1.0.153", pagina: "inicio", para: "reunion hojitas servicios discursos", sel: ["[data-pl=detalle]", ".sem-cab"],
        titulo: "Lo siguiente, en el Modo reunión", texto: "Abajo del todo pone «Siguiente:» con la parte que viene después y quién la hace, para ir avisando. Está en «Ver la semana» › «Modo reunión»." },
    { desde: "1.0.152", pagina: "ppoc", sel: ["[data-p=salidas]", ".ppoc-seg"],
        titulo: "Quitar salidas", texto: "Toca la papelera de una salida semanal para quitarla. Si ya está puesta en el mes, Atril te pregunta si la quita también de ahí. Para quitar solo la de un día, ve a «Mes» y toca la fecha. Siempre puedes deshacer." },
    { desde: "1.0.151", pagina: "ppoc", sel: ["[data-p=preferencias]", ".ppoc-seg"],
        titulo: "Con quién le gustaría salir", texto: "En «Preferencias» eliges a un hermano o una hermana y con quién le gustaría salir en el turno. Al rellenar el mes, Atril los pone juntos siempre que puede. En un turno de dos, un hermano y una hermana siguen yendo juntos solo si son matrimonio." },
    { desde: "1.0.150", pagina: "grupos", sel: [".gr-cab", ".gr-empezar", ".barra"],
        titulo: "Grupos, en su propio apartado", texto: "En Congregación › Grupos dices cuántos grupos hay. Con «Ponerlos en su grupo» sale la lista de los que faltan: toca el número del grupo de cada uno." },
    { desde: "1.0.150", pagina: "grupos", para: "todo", sel: [".gr", ".gr-empezar", ".barra"],
        titulo: "Responsable y auxiliar", texto: "En cada grupo, toca «Responsable» o «Auxiliar» para elegirlo. Toca un nombre para cambiarlo de grupo y «Añadir al grupo» para poner a varios a la vez." },
    { desde: "1.0.149", pagina: "ppoc", sel: ["[data-p=salidas]", ".ppoc-seg"],
        titulo: "Extras de las salidas", texto: "En «Salidas», abajo, están los «Extras al rellenar»: que dirija el responsable del grupo, y que Atril tenga en cuenta la visita del superintendente y las asambleas. Están apagados hasta que los marques." },
    { desde: "1.0.149", pagina: "ppoc", sel: ["[data-p=mes]", ".ppoc-seg"],
        titulo: "Recuento y WhatsApp de cada grupo", texto: "Debajo del mes ves cuántas veces sale cada grupo y si alguno se queda sin salir. En «Más opciones», «WhatsApp de un grupo» prepara el texto solo con sus salidas." },
    { desde: "1.0.141", pagina: "ppoc", sel: ["[data-p=mes]", ".ppoc-seg"],
        titulo: "Dirigir la salida e ir al carrito", texto: "Quien dirige la salida también puede ir a los carritos ese día, aunque sea en otro sitio. Atril lo pone si ha marcado que quiere participar ese día." },
    { desde: "1.0.139", pagina: "ppoc", sel: ["[data-p=salidas]", ".ppoc-seg"],
        titulo: "Lugares de salida", texto: "«Salidas» tiene su propia lista de lugares, aparte de las zonas de los carritos. Puedes unir una salida y un turno del mismo día aunque estén en sitios distintos: en el mes verás los dos." },
    { desde: "1.0.138", pagina: "ppoc", sel: ["[data-p=hermanos]", ".ppoc-seg"],
        titulo: "Matrimonios, juntos en la predicación", texto: "En la ficha de cada hermano, en «Datos», pon con quién está casado: queda puesto en los dos. Al rellenar el mes, si los dos pueden ese día, salen juntos. En un turno de dos, un hermano y una hermana solo van juntos si son matrimonio." },
    { desde: "1.0.138", pagina: "ppoc", sel: [".ppoc-seg"],
        titulo: "Turnos y Salidas, cada cosa en su apartado", texto: "Los turnos de los carritos y las salidas de la congregación tienen cada uno su apartado, y se leen en una línea. Toca una para cambiarla. Cada uno tiene su lista de sitios. Si la quitas sin querer, toca «Deshacer». Si las horas de un turno están al revés, Atril avisa y no las guarda." },
    { desde: "1.0.137", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Columnas quitadas, también en vuestra plantilla", texto: "Si usáis vuestra propia plantilla del PDF, las columnas que quites en «Diseño de la tabla» tampoco salen en ella. Si la hoja es un PDF o una foto, se quitan los nombres, pero el título impreso se queda. Al volver a ponerlas, sale como antes." },
    { desde: "1.0.136", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Quitar columnas de Servicios", texto: "En «Más opciones › Diseño de la tabla», toca «Quitar columna» en las que no quieras ver. Tampoco salen en el PDF ni en el texto para WhatsApp. Los nombres se guardan, se siguen repartiendo y con «Volver a poner» aparecen otra vez." },
    { desde: "1.0.126", pagina: "inicio", sel: ["#pestanas [data-pag=mas]"],
        titulo: "Todos los apartados abajo", texto: "En el móvil, «Más» abre todos los apartados: Discursos, Predicación pública, Hermanos… Si estás en uno de ellos, abajo sale con su nombre. En «Cambiar la barra de abajo» eliges los que quieres siempre a mano. Las ventanas se cierran con la ×, arrastrándolas hacia abajo o con «atrás»." },
    { desde: "1.0.125", pagina: "ppoc", sel: [".ppoc-seg", ".barra"],
        titulo: "Discursos y predicación en Preparar", texto: "En el menú, «Discursos» y «Predicación pública» están ahora en «Preparar». En el móvil están en «Más»." },
    { desde: "1.0.124", pagina: "ppoc", sel: [".ppoc-qfila", ".ppoc-vista"],
        titulo: "Solo turnos para las hermanas", texto: "En «Quién sale», las hermanas muestran su número de turnos este mes. Los hermanos también muestran sus salidas de la congregación." },
    { desde: "1.0.123", pagina: "ppoc", sel: [".ppoc-qfila", ".ppoc-vista"],
        titulo: "Turnos y salidas por persona", texto: "En «Quién sale», cada persona muestra por separado sus turnos de carrito y sus salidas de la congregación de este mes." },
    { desde: "1.0.122", pagina: "ppoc", sel: [".ppoc-vista", ".ppoc-seg"],
        titulo: "Salidas sin carrito", texto: "Si una franja solo tiene salida de la congregación, en «Quién sale» se muestran los hermanos que pueden dirigirla. Las hermanas vuelven a aparecer en las franjas con carrito." },
    { desde: "1.0.121", pagina: "ppoc", sel: [".ppoc-vista", ".ppoc-seg"],
        titulo: "Elegir quién sale por día", texto: "En «Quién sale», elige un día y su franja para marcar quién puede participar o dirigir. Puedes filtrar por grupo, marcar varias personas y cambiar a «Vista general» para ver la tabla." },
    { desde: "1.0.120", pagina: "territorios", antes: abrirLateral, sel: ["[data-a=deshacer]", ".lateral [data-a=entregar]"], despues: cerrarVentanas,
        titulo: "Deshacer cambios", texto: "La flecha curva de «Deshacer» permite recuperar el cambio anterior. También aparece en los avisos cuando puedes deshacer una acción." },
    { desde: "1.0.119", pagina: "ppoc", sel: [".ppoc-salidas", "[data-p=salidas]"],
        titulo: "Orden de las salidas", texto: "Al añadir una salida semanal, Atril la coloca después de las existentes. Puedes cambiar el día y la hora." },
    { desde: "1.0.118", pagina: "ppoc", sel: ["[data-p=salidas]", ".ppoc-seg"],
        titulo: "Salidas de la congregación", texto: "En «Salidas» puedes añadir salidas semanales con día, hora y lugar, incluso sin carrito. Si un carrito sale el mismo día, vincúlalo a la salida para mostrar su encargado en azul. En «Quién sale» marcas por separado quién puede dirigir." },
    { desde: "1.0.117", pagina: "ppoc", sel: ["[data-p=hermanos]", ".ppoc-seg"],
        titulo: "Quién sale por días", texto: "En «Quién sale», cada fila es una persona y cada columna es un día y franja. Marca «Participa» y, si puede llevar la salida, también «Dirige». En el móvil desliza la tabla para ver los demás días." },
    { desde: "1.0.116", pagina: "ppoc", sel: [".ppoc-avisos"],
        titulo: "Avisos para revisar", texto: "Debajo del mes, «Para revisar» avisa cuando una persona aparece más de una vez el mismo día o la misma semana." },
    { desde: "1.0.113", pagina: "ppoc", sel: [".ppoc-seg", ".barra"],
        titulo: "Horarios y PDF", texto: "En los turnos y las salidas puedes elegir los minutos de 15 en 15. En el PDF quedan vacíos los espacios anteriores y posteriores al mes." },
    { desde: "1.0.113", pagina: "ppoc", sel: ["[data-p=turnos]", ".ppoc-seg"],
        titulo: "Reunión para la salida", texto: "En cada turno puedes marcar si la reunión para la salida se hace en su zona. Al rellenar el mes, el encargado aparece en azul y cuenta entre los hermanos del turno. También puedes cambiarlo en cada salida." },
    { desde: "1.0.113", pagina: "ppoc", sel: ["[data-p=hermanos]", ".ppoc-seg"],
        titulo: "Disponibilidad para dirigir y participar", texto: "En «Quién sale» marca por separado los días para participar en la predicación pública y para dirigir la salida. Para encargarse de una salida deben coincidir ambos días." },
    { desde: "1.0.113", pagina: "ppoc", sel: ["[data-p=publicaciones]", ".ppoc-seg"],
        titulo: "Publicaciones en los carritos", texto: "En «Publicaciones» añade cada carro, su cartel y las publicaciones de las tres bandas. Para cada publicación puedes elegir castellano, valenciano u otro idioma." },
    { desde: "1.0.113", pagina: "ppoc", sel: ["[data-p=turnos]", ".ppoc-seg"],
        titulo: "Quitar zona", texto: "Antes de quitar una zona, Atril pide confirmación. Los turnos y salidas que ya la usan conservan su nombre." },
    { desde: "1.0.111", pagina: "hermanos", sel: [".barra .titulo-pag", ".barra"],
        titulo: "Cada apartado, con su color", texto: "Arriba de cada apartado ves su nombre con su color, y el botón principal (Rellenar, Añadir, PDF…) es del mismo color. Las pestañas son iguales en todos. En Hermanos, los grupos van en una fila: toca uno para ver solo a esos." },
    { desde: "1.0.110", pagina: "ppoc", sel: [".ppoc-seg", ".barra"],
        titulo: "Predicación pública", texto: "En «Preparar» (en el móvil, en «Más»). Es el programa del mes de las salidas con los carritos: arriba en cada salida el hermano que la lleva y debajo los que les toca carritos. Los sábados, solo el responsable del grupo al que le toca." },
    { desde: "1.0.110", pagina: "ppoc", sel: ["[data-p=turnos]", ".ppoc-seg"],
        titulo: "Turnos", texto: "En «Turnos» añades las zonas de tu congregación y los turnos de cada semana: el día, de qué hora a qué hora, la zona y cuántos hermanos van a los carritos. En «Quién sale» marcas qué días quiere salir cada uno." },
    { desde: "1.0.110", pagina: "ppoc", antes: abrirLateral, sel: [".lateral [data-a=rellenar]", ".barra"], despues: cerrarVentanas,
        titulo: "Rellenar el mes", texto: "Toca «Rellenar el mes» y Atril pone a todos: nadie repite hasta que hayan salido todos los que quieren ese día, ni sale dos veces el mismo día. Toca una salida para cambiarla y «PDF» para imprimirlo como el del tablón." },
    { desde: "1.0.100", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Cada reunión, otros hermanos", texto: "Si lo activas (en «Más opciones» o en «Diseño de la tabla»), acomodadores, micros, vídeo y plataforma van aparte el miércoles y el sábado, y quien sirve en una reunión (también la oración o la lectura de La Atalaya) no repite en la siguiente. Al elegir a mano, quien ya está en la reunión de al lado sale al final; en la tabla, subrayado en naranja." },
    { desde: "1.0.100", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Acomodador de entrada y de auditorio", texto: "En «Más opciones › Diseño de la tabla», junto a Acomodador, marca «Poner dónde va cada uno»: encima de cada nombre sale en pequeño «Entrada» o «Auditorio», también en el PDF. Se adapta a cuántos acomodadores haya y puedes tocar cada uno para cambiarlo." },
    { desde: "1.0.102", pagina: "servicios", antes: abrirLateral, sel: [".lateral .lat-mas"], despues: cerrarVentanas,
        titulo: "Plazas de los servicios", texto: "Al quitar «Cada reunión, otros hermanos», se respetan las plazas que elegiste en «Diseño de la tabla». En Preparar también se cuentan los huecos de sonido y vídeo." },
    { desde: "1.0.103", pagina: "servicios", antes: abrirLateral, sel: [".lateral [data-a=rellenar]"], despues: cerrarVentanas,
        titulo: "Rellenar y deshacer los servicios", texto: "Preparar y Servicios rellenan los huecos de la misma manera. Con «Deshacer» recuperas los turnos y las oraciones que cambió el reparto." },
    { desde: "1.0.100", pagina: "equilibrio", sel: [".equi-grupos"],
        titulo: "Presidente entre semana", texto: "En «Por grupos», la fila «Presidente (miércoles)» ya se puede cambiar también para los siervos y los demás: si en vuestra congregación también presiden, elige «Normal»; y cualquier grupo puede estar en «No hace»." },
    { desde: "1.0.99", pagina: "equilibrio", sel: [".equi-grupos", ".equi-pers"],
        titulo: "Quién hace cada cosa", texto: "En «Por grupos», cada casilla puede estar en «No hace»: por ejemplo, que los ancianos no sean acomodadores. Y donde antes salía una raya, ahora puedes elegir que ese grupo sí lo haga. En «Por puesto» lo mismo para una sola persona." },
    { desde: "1.0.112", pagina: "enlinea", para: "responsable", sel: [".miembros", ".enlinea-estado"],
        titulo: "Permisos de discursos y predicación pública", texto: "Discursos y Predicación pública son ahora permisos aparte. En «Permisos» puedes dar a un hermano solo los discursos, o los discursos y la reunión, o lo que haga falta. Cada uno ve solo lo suyo." },
    { desde: "1.0.96", pagina: "enlinea", para: "responsable", sel: [".miembros", ".enlinea-estado"],
        titulo: "Permisos, administración y entrada", texto: "Si te quitan permisos y luego te los vuelven a dar, ya se ponen bien; y al crear tu congregación eres responsable con todo. Al crear una congregación nueva se borra para siempre lo que había en el dispositivo. El creador de Atril tiene «Más › Administración de Atril» para ver y gestionar todas las congregaciones y cuentas." },
    { desde: "1.0.94", pagina: "enlinea", sel: ["#perfil-btn", ".enlinea-estado"],
        titulo: "Empezar de cero y eliminar la cuenta", texto: "Una congregación nueva empieza vacía: no se lleva nada de la que había en el dispositivo. Al entrar con tu cuenta vas a tu última congregación. Y en tu perfil (arriba a la derecha) puedes «Eliminar mi cuenta» para borrarlo todo y empezar de nuevo." },
    { desde: "1.0.93", pagina: "enlinea", para: "responsable", sel: [".enlinea-estado"],
        titulo: "Congregación nueva al momento", texto: "En «Mi congregación no está en Atril» cualquiera crea su cuenta, escribe el nombre o el número de su congregación y entra ya como responsable. No hace falta ningún código ni esperar a nadie." },
    { desde: "1.0.91", pagina: "enlinea", para: "responsable", sel: [".miembros", ".enlinea-estado"],
        titulo: "Congregación nueva y quitar hermanos", texto: "Quien no tiene su congregación en Atril ya no necesita ningún código: crea su cuenta, escribe el nombre o el número de su congregación y, cuando el administrador de Atril lo aprueba, entra como responsable. Aquí, «Quitar» saca al hermano y «Permisos» cambia lo que puede hacer cuantas veces quieras." },
    { desde: "1.0.89", pagina: "reunion", antes: parteReunion("vida:0"), sel: [".perfil-parte.si", ".perfil-parte", ".barra"], despues: cerrarVentanas,
        titulo: "Leo lo que dice cada parte", texto: "Para saber para quién es una parte, leo también lo que la Guía dice que hay que hacer, no solo el título. Debajo de la parte ves la palabra que lo decidió." },
    { desde: "1.0.92", pagina: "discursos", antes: abrirLateral, sel: [".lateral [data-a=orador]", ".barra"], despues: cerrarVentanas,
        titulo: "Añadir oradores", texto: "Primero los de tu congregación: marca qué ancianos y siervos dan discursos aquí y quiénes también fuera (también en la ficha de cada uno). Los de otras congregaciones los puedes escribir, pegar o traer de un Excel, PDF o Word." },
    { desde: "1.0.92", pagina: "discursos", antes: abrirLateral, sel: [".lateral .lat-mas", ".barra"], despues: cerrarVentanas,
        titulo: "Borrar bosquejos", texto: "En «Más opciones › Borrar bosquejos» puedes quitar todos los bosquejos o empezar de cero. Justo después puedes deshacerlo." },
    { desde: "1.0.90", pagina: "discursos", sel: [".disc-seg", ".barra"],
        titulo: "Discursos", texto: "En «Preparar». Añade los bosquejos (jwpub, PDF, Word, RTF o braille) y saco el número y el título de cada uno. Con «Importar Excel» pasas la lista de los hermanos que tienen cada bosquejo preparado." },
    { desde: "1.0.90", pagina: "discursos", antes: abrirLateral, sel: [".lateral [data-a=programar]", ".barra"], despues: cerrarVentanas,
        titulo: "Poner un discurso", texto: "Elige la fecha y el orador: te recomiendo los bosquejos que hace más tiempo que no se dan y te aviso si ya está programado, si se dio hace menos de un año o si otro hermano también lo tiene preparado." },
    { desde: "1.0.88", pagina: "estadisticas", sel: [".est-kpis"],
        titulo: "Estadísticas", texto: "Quién ha tenido partes y cuántas, de qué tipo, quién repite la misma parte o la misma pareja y quién se ha quedado sin nada. Elige 3, 6 o 12 meses." },
    { desde: "1.0.87", pagina: "hermanos", para: "todo", sel: [".mas-movil", ".barra"],
        titulo: "Menos botones repetidos", texto: "«Más opciones» abre una sola lista con todo (antes había un menú dentro de otro). Si aún no has dicho qué hermano eres, se elige en el botón con tu nombre. El idioma está en «Más › Cómo se ve Atril»." },
    { desde: "1.0.86", pagina: "hermanos", para: "todo", sel: [".mas-movil", ".barra"],
        titulo: "Más opciones", texto: "Arriba de cada apartado están solo los botones principales. Lo que se usa menos está en «Más opciones»." },
    { desde: "1.0.85", pagina: "mas", sel: ["[data-op=ojo]", ".menu-mas"],
        titulo: "Sencillo, Normal o Avanzado", texto: "En «Más › Cómo se ve Atril» eliges cuántas cosas ves a la vez. Sencillo: letra grande y pocos botones. Normal: lo de cada día. Avanzado: todo. Los tres hacen lo mismo." },
    { desde: "1.0.84", pagina: "mas", sel: [".barra"],
        titulo: "Apariencia y letra", texto: "En tu perfil › Editar perfil › Apariencia puedes elegir «Oscura por la noche» y la letra más grande (solo en este dispositivo)." },
    { desde: "1.0.84", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=pdf]", ".barra"], despues: cerrarVentanas,
        titulo: "Nombres cortos en el PDF", texto: "En el PDF del programa puedes marcar «Nombres cortos» para quitar el segundo apellido y que quepa mejor." },
    { desde: "1.0.84", pagina: "inicio", sel: [".sem-cab"],
        titulo: "Atajos de teclado", texto: "En el ordenador, pulsa «?» para ver los atajos: 1 a 7 para cambiar de apartado, las flechas para cambiar de semana y Ctrl Z para deshacer." },
    { desde: "1.0.83", pagina: "coordinacion/mes", sel: ["[data-a=repaso]", ".coord-mes"],
        titulo: "Repasar en 1 minuto", texto: "Semana a semana, todos los nombres del mes de un vistazo, con lo que falta en rojo y los avisos arriba. Al terminar puedes dar el visto bueno." },
    { desde: "1.0.83", pagina: "coordinacion/mes", sel: ["[data-a=mas-coord]", ".coord-mes"],
        titulo: "Informe para la visita", texto: "Un resumen de los últimos 6 meses para el superintendente: partes, hermanos que han participado, asistencia y quién se ha quedado sin parte. Está en «Más opciones». Se imprime o se guarda en PDF." },
    { desde: "1.0.83", pagina: "coordinacion/mes", sel: ["[data-a=mas-coord]", ".coord-mes"],
        titulo: "Excel", texto: "En «Más opciones» descargas el programa del mes en un archivo que se abre con Excel." },
    { desde: "1.0.83", pagina: "coordinacion/mes", sel: [".coord-relevo"],
        titulo: "Pasar el relevo", texto: "Aquí se ve quién prepara cada cosa. Si otro hermano toma el relevo, lo apuntas y le mandas por WhatsApp lo que queda pendiente." },
    { desde: "1.0.83", pagina: "reunion", antes: abrirLateral, sel: [".lateral [data-a=plantillas]", ".barra"], despues: cerrarVentanas,
        titulo: "Plantillas y semanas canceladas", texto: "En las opciones de Reunión puedes guardar una semana especial como plantilla y pasar los nombres a otra semana. Si una reunión se cancela, apúntalo en Eventos como «Reunión cancelada»." },
    { desde: "1.0.83", pagina: "inicio", para: "reunion hojitas", sel: ["[data-pl=cambios]", ".ag-fila[data-a=cambios]", ".sem-cab"],
        titulo: "Cambios recientes", texto: "En «Esta semana» ves los últimos cambios de nombres y quién los hizo." },
    { desde: "1.0.82", pagina: "coordinacion/reparto", sel: [".rep-aus"],
        titulo: "Quién no está", texto: "En Coordinación › Reparto ves en un calendario quién está fuera las próximas semanas. Con «Apuntar ausencia» lo añades sin abrir su ficha." },
    { desde: "1.0.82", pagina: "coordinacion/reparto", sel: [".rep-turnos"],
        titulo: "Turnos", texto: "La lectura de la Biblia, el consejero de la sala auxiliar y las oraciones van por turno: arriba, quien hace más tiempo que no lo tiene." },
    { desde: "1.0.82", pagina: "coordinacion/reparto", sel: [".rep-nuevos"],
        titulo: "Nuevos y estudiantes", texto: "Los no bautizados y los nuevos o que vuelven, con su última parte y la siguiente, para que nadie se quede atrás." },
    { desde: "1.0.82", pagina: "hermanos", para: "reunion hojitas servicios discursos ppoc", sel: [".barra"],
        titulo: "Qué semanas puede", texto: "En la ficha de cada hermano puedes marcar si solo puede algunas semanas del mes, o si es nuevo o vuelve: al rellenar le doy pronto una parte sencilla." },
    { desde: "1.0.82", pagina: "reunion", sel: [".revisa", ".semana-nav"],
        titulo: "Partes que no caben", texto: "Si las partes de una semana suman más tiempo del que hay en la reunión, te aviso en «Revisa esta semana»." },
    { desde: "1.0.81", pagina: "inicio", para: "reunion", sel: ["[data-pl=preparar]", ".ag-fila[data-a=preparar]", ".sem-cab"],
        titulo: "Preparar el mes en un paso", texto: "En «Esta semana» tienes los pasos del mes que viene: la Guía, las partes, los servicios, la revisión y las hojitas. «Hacer lo que falta» rellena las partes y los servicios y pide la revisión de una vez." },
    { desde: "1.0.81", pagina: "reunion/sustituciones", sel: ["[data-a=suplentes]", ".barra"],
        titulo: "Suplentes de reserva", texto: "En «Suplentes de reserva» Atril apunta un hermano libre para cada parte. Si alguien avisa de que no puede, en «Alguien no puede» te lo propone primero." },
    { desde: "1.0.81", pagina: "mas", sel: ["[data-op=campana]"],
        titulo: "Avisos en el móvil", texto: "Activa los avisos y Atril te manda una notificación cuando falta algo: el programa, partes sin nadie o hojitas por mandar." },
    { desde: "1.0.81", pagina: "mas", para: "todo", sel: ["[data-op=copia]"],
        titulo: "Copia automática", texto: "Cada semana Atril guarda sola una copia en este dispositivo. En el ordenador puedes elegir también una carpeta (por ejemplo de OneDrive) para que la copia quede fuera." },
    { desde: "1.0.81", pagina: "inicio", sel: ["[data-pl=yo]", ".ag-fila[data-a=yo]", ".sem-cab"],
        titulo: "Tus partes al calendario", texto: "Con «Al calendario» tus partes (o las de un hermano, desde el buscador) pasan al calendario del móvil, con aviso el día antes." },
    { desde: "1.0.80", pagina: "inicio", para: "reunion hojitas servicios", sel: ["[data-pl=atencion]", ".ag-fila[data-a=avisos]", ".sem-cab"],
        titulo: "Avisar del cambio", texto: "Si cambias una parte de alguien que ya tenía su hojita o su recordatorio, te aviso en «Avisos para revisar» para que se lo digas por WhatsApp. Así nadie se presenta a una parte que ya no es suya." },
    { desde: "1.0.80", pagina: "inicio", para: "reunion hojitas servicios", sel: ["[data-pl=atencion]", ".ag-fila[data-a=avisos]", ".sem-cab"],
        titulo: "Partes que ya no corresponden", texto: "También te aviso si alguien tiene una parte que ya no le toca (porque cambió su privilegio, ya no está activo o estará fuera) y si hay dos hermanos que parecen la misma persona escrita de dos formas." },
    { desde: "1.0.80", pagina: "reunion", sel: [".mes-bloqueado", ".semana-nav"],
        titulo: "Mes con visto bueno", texto: "Cuando un mes tiene el visto bueno, queda bloqueado. Para cambiarlo toca «Cambiar algo»: lo que cambies queda apuntado en Coordinación." },
    { desde: "1.0.80", pagina: "mas", para: "todo", sel: ["[data-op=papelera]"],
        titulo: "Papelera", texto: "Si borras un mes, un hermano o un territorio, se queda 30 días en la papelera por si te equivocas." },
    { desde: "1.0.80", pagina: "mas", sel: ["[data-op=candado]"],
        titulo: "Bloqueo con PIN", texto: "Atril tiene nombres y teléfonos de los hermanos. Pon un PIN para que nadie más pueda abrirla en tu móvil." },
    { desde: "1.0.101", pagina: "mas", sel: ["[data-op=candado]"],
        titulo: "Bloqueo con PIN", texto: "La comprobación del PIN está reforzada. Si ya tenías uno, se actualiza al introducirlo correctamente." },
    { desde: "1.0.105", pagina: "mas", sel: ["[data-op=candado]"],
        titulo: "Protege tu dispositivo", texto: "El PIN bloquea Atril, pero no cifra los datos del dispositivo. Usa también el bloqueo de tu móvil u ordenador." },
    { desde: "1.0.80", pagina: "mas", sel: ["[data-op=info]"],
        titulo: "Sin internet", texto: "En «Acerca de» ves si Atril está lista para usarla sin internet, por ejemplo en el Salón sin cobertura." },
    { desde: "1.0.78", pagina: "coordinacion", sel: [".coord-rev"],
        titulo: "Coordinación: el visto bueno", texto: "Nuevo apartado para los ancianos. Cuando termines el programa del mes, toca «Pedir revisión»; otro anciano lo mira y le da el visto bueno o lo devuelve diciendo qué cambiar. En «Esta semana» se avisa de lo que espera revisión." },
    { desde: "1.0.78", pagina: "coordinacion", sel: [".coord-res", ".coord-mes"],
        titulo: "Resumen del mes", texto: "Cuántas partes hay puestas, quién se ha quedado sin nada y quién tiene muchas, por grupos y comparado con el mes anterior. «Mandar a los ancianos» copia el resumen para el grupo, y «Tablón» saca una hoja para colgar en el Salón." },
    { desde: "1.0.78", pagina: "coordinacion", sel: ["[data-p=anio]"],
        titulo: "El año de un vistazo", texto: "En «Año» ves los próximos 12 meses: cuánto está puesto, si tiene el visto bueno y las asambleas, visitas y la Conmemoración." },
    { desde: "1.0.78", pagina: "coordinacion", sel: ["[data-p=asistencia]"],
        titulo: "Asistencia (S-88)", texto: "En «Asistencia» apuntas cuántos vinieron a cada reunión. Saco los promedios del mes y la tabla del año de servicio para pasarla al S-88." },
    { desde: "1.0.78", pagina: "coordinacion", sel: ["[data-p=cambios]"],
        titulo: "Historial de cambios", texto: "En «Cambios» ves quién ha cambiado cada nombre del programa y cuándo. Si algo no estaba bien, «Deshacer» lo deja como estaba." },
    { desde: "1.0.78", pagina: "inicio", para: "reunion hojitas", sel: [".sem-np", "[data-a=nopuede]"],
        titulo: "Cambiar con otro hermano", texto: "En «Alguien no puede» también puedes hacer un intercambio: quien no puede esta semana hace la parte de otro hermano otra semana, y el otro hace esta." },
    { desde: "1.0.77", pagina: "inicio", para: "reunion hojitas servicios discursos", sel: ["[data-pl=detalle]", ".sem-cab"],
        titulo: "Modo reunión", texto: "Para el presidente: cada parte en grande, quién la hace y su tiempo. Se pone amarillo al final y rojo si se pasa. Está en «Ver la semana» y en Reunión › «⋯». En el ordenador también va con las flechas y la barra espaciadora." },
    { desde: "1.0.77", pagina: "reunion", antes: parteReunion("semana"), sel: [".anuncios"], despues: cerrarVentanas,
        titulo: "Anuncios", texto: "Escribe aquí los anuncios de la semana, uno por línea. En el Modo reunión el presidente los ve y los va marcando." },
    { desde: "1.0.77", pagina: "hermanos", para: "reunion hojitas", sel: [".h-tarj", "[data-a=nuevo]"],
        titulo: "Parejas y lecciones", texto: "En la ficha, en «Como estudiante»: con quién va mejor de ayudante y con quién nunca (al rellenar se respeta), y las lecciones que ha trabajado como estudiante. Al elegir a mano te digo qué lección le toca." },
    { desde: "1.0.77", pagina: "inicio", para: "reunion hojitas servicios", sel: ["[data-pl=atencion]", ".ag-fila[data-a=avisos]"],
        titulo: "Podrían tener más partes", texto: "En «Avisos para revisar» también te digo quién podría tener más: quien lleva meses solo de ayudante, quien nunca ha leído la Biblia o el siervo que aún no ha tenido Tesoros ni Vida cristiana." },
    { desde: "1.0.76", pagina: "inicio", para: "reunion hojitas", sel: [".sem-np", "[data-a=nopuede]"],
        titulo: "Alguien no puede", texto: "Si alguien avisa de que no puede, toca «Alguien no puede», elige quién es y luego a quién pones. Te recomiendo primero a los que están libres esa semana." },
    { desde: "1.0.76", pagina: "inicio", para: "reunion hojitas servicios", sel: ["[data-pl=atencion]", ".ag-fila[data-a=avisos]"],
        titulo: "Avisos para revisar", texto: "Aquí sale lo que conviene revisar antes de dar la semana por buena: quién repite pronto o tiene dos cosas, y quién lleva más de 3 meses sin parte." },
    { desde: "1.0.76", pagina: "inicio", sel: ["#buscar-btn"],
        titulo: "Buscar", texto: "Toca la lupa (en el ordenador, también Ctrl K) y escribe un nombre: ves sus últimas partes y lo que tiene en las próximas semanas. También puedes buscar un territorio por su número." },
    { desde: "1.0.75", pagina: "inicio", sel: ["#nav .nav-grupo", "#pestanas .nav-n:not(.oculto)", "#pestanas"],
        titulo: "El menú, por grupos", texto: "En el ordenador el menú está a la izquierda: arriba «Esta semana», luego lo que se prepara (las reuniones, Discursos, Servicios, Hojitas, Predicación pública y Territorios), luego la congregación (Hermanos, Grupos, Horas…) y abajo del todo lo personal, «Mis horas». El número rojo dice cuánto falta en cada uno." },
    { desde: "1.0.73", pagina: "territorios", sel: [".tb-resumen", ".titulo-pag"],
        titulo: "Territorios, de un vistazo", texto: "Arriba ves cómo están: entregados, libres, los que llevan mucho y los que hace un año que no se hacen. Toca una casilla y la lista de abajo te enseña solo esos." },
    { desde: "1.0.73", pagina: "territorios", sel: [".tb-campana", ".tb-toca"],
        titulo: "Los mejores para la campaña", texto: "Cuando hay una campaña, te digo qué territorios hacer primero: los libres que llevan más tiempo sin hacerse. Toca uno y se entrega. También te digo a quién preguntar si los puede terminar." },
    { desde: "1.0.73", pagina: "servicios", sel: [".tabla-serv .n.presi", ".sm-quien", ".titulo-pag"],
        titulo: "El presidente del sábado", texto: "La oración de inicio del sábado la hace el presidente: «Rellenar» ya no la pone. Toca «Presidente» y elige: solo salen ancianos y siervos ministeriales. En «Equilibrio» ajustas cuánto preside cada uno." },
    { desde: "1.0.70", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=plano]"], despues: cerrarVentanas,
        titulo: "Plano de la congregación", texto: "En «Plano» ves todos los territorios en el mapa, con su número y de colores: verde los entregados, amarillo los que llevan mucho y rojo los que hace más de un año que no se hacen. Añade el archivo de Google Earth (KML o KMZ) y se pueden imprimir." },
    { desde: "1.0.70", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=plano]"], despues: cerrarVentanas,
        titulo: "Campaña en el plano", texto: "En la campaña de la Conmemoración o de la asamblea, «Plano › Empezar una campaña» pinta de azul cada territorio que se hace y te dice cuánto falta. Al terminarla, sale el resumen." },
    { desde: "1.0.70", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=mapas]"], despues: cerrarVentanas,
        titulo: "Descargar todos los mapas", texto: "En «Mapas › Descargar todas» bajas una carpeta con la imagen de cada territorio, en orden." },
    { desde: "1.0.69", pagina: "mas", para: "todo", sel: [".opcion[data-op=pdf]"],
        titulo: "Plantillas", texto: "El programa, las hojitas, los servicios y el S-13 pueden salir con la plantilla de ejemplo o con la vuestra: subes la que ya usabais (PDF o foto) y tocas dónde va cada dato, o haces una nueva." },
    { desde: "1.0.69", pagina: "mas", para: "reunion", sel: ["#nav [data-pag=eventos]", "#pestanas [data-pag=eventos]"],
        titulo: "Eventos, junto a Equilibrio", texto: "Eventos ahora está después de Hermanos, al lado de Equilibrio." },
    { desde: "1.0.68", pagina: "territorios", sel: ["#nav [data-pag=territorios]", "#pestanas [data-pag=territorios]", ".tit-ico"],
        titulo: "Cada apartado, su color", texto: "En el menú cada apartado tiene su color, y su icono sale pequeño al lado del título. Lo que se usa menos está en «Más opciones»." },
    { desde: "1.0.67", pagina: "inicio", sel: ["[data-pl=yo]", ".ag-fila[data-a=yo]", "#perfil-btn"],
        titulo: "Al crear la cuenta: nombre y apellidos", texto: "Al crear tu cuenta escribes tu nombre y tus apellidos: así Atril sabe qué hermano eres y te dice lo que te toca. Después, para entrar, solo tu correo y tu contraseña." },
    { desde: "1.0.66", pagina: "inicio", sel: ["#perfil-btn"],
        titulo: "Tu perfil", texto: "En el ordenador está abajo a la izquierda; en el móvil, arriba a la derecha. Toca tu círculo para editar tu perfil (quién eres, qué haces y la apariencia), cambiar de cuenta o cerrar sesión." },
    { desde: "1.0.65", pagina: "inicio", sel: ["[data-pl=yo]", ".ag-fila[data-a=yo]", "#perfil-btn"],
        titulo: "Tus partes y tus servicios", texto: "Arriba en Inicio tienes lo que te toca: tus partes de la reunión y tus servicios de las próximas semanas, con el día. Para eso, elige una vez cuál de los hermanos eres; con tu cuenta, te sigue a cualquier dispositivo." },
    { desde: "1.0.64", pagina: "enlinea", sel: [".aceptar", ".cuenta", ".enlinea-estado"],
        titulo: "Tu cuenta: entra con tu correo", texto: "Ahora se entra con correo y contraseña. El responsable acepta a cada uno en «Aceptar por correo» y entra sin escribir ningún código. Si ya estabas dentro, crea tu cuenta en «Crea tu cuenta». «Cerrar sesión» te saca de este dispositivo." },
    { desde: "1.0.61", pagina: "enlinea", para: "responsable", sel: ["[data-a=cambiar]", ".enlinea-estado"],
        titulo: "Cambiar el código", texto: "Si crees que el código de invitación lo tiene quien no debe, el responsable puede cambiarlo aquí. Todo se vuelve a cifrar con el nuevo y el antiguo deja de valer. A los que sigan, les pasas el nuevo: lo escriben una vez y siguen como estaban." },
    { desde: "1.0.60", pagina: "territorios", sel: [".terr-orden", ".terr-filtros"],
        titulo: "Ordenar los territorios", texto: "Ordénalos por los que llevan más tiempo sin hacerse, los grandes o pequeños primero, o los lejanos o cercanos. El tamaño y la distancia los pone la app: el tamaño, por la zona dibujada; la distancia, desde el Salón del Reino (ponlo en Opciones)." },
    { desde: "1.0.60", pagina: "territorios", sel: [".terr-toca", ".terr-filtros"],
        titulo: "Toca entregar", texto: "Arriba salen los libres que llevan más tiempo sin hacerse. Toca uno y se abre «Entregar» con ese territorio. Al entregar también puedes pedir uno pequeño, grande, cerca o lejos." },
    { desde: "1.0.60", pagina: "territorios", sel: [".banda-visita", ".barra"],
        titulo: "Visita del superintendente", texto: "Cuando apuntas la visita en Eventos especiales, aquí te pide apartar dos territorios para él y su esposa. Te propone los que menos se hacen, lejanos y grandes, y los apunta en el S-13." },
    { desde: "1.0.58", pagina: "enlinea", para: "responsable", sel: [".miembros", ".enlinea-estado"],
        titulo: "Permisos: los da el responsable", texto: "Quien entra con el código se queda esperando hasta que el responsable le da permiso. El responsable elige qué puede hacer cada uno (reunión, hojitas, servicios, territorios) con «Permisos», y con «Quitar» lo saca del espacio: si vuelve a entrar, tendrá que esperar otra vez." },
    { desde: "1.0.58", pagina: "territorios", antes: abrirLateral, sel: [".lateral [data-a=mapas]", ".barra"], despues: cerrarVentanas,
        titulo: "Mapas compartidos", texto: "Con En línea, las imágenes de los mapas que añade uno les llegan solas al responsable y a quien lleva los territorios. Los demás no las ven." },
    ...(OPINIONES_LISTO ? [{ desde: "1.0.188", pagina: "mas", sel: ["[data-op=error]"],
            titulo: "Avisar de un error o sugerencia", texto: "Escribe qué ha pasado o qué te gustaría y toca «Enviar». Se manda desde Atril, sin abrir WhatsApp ni otra app. Si quieres respuesta, pon tu nombre o tu correo." }] : []),
    { desde: "1.0.0", pagina: "mas", sel: ["[data-op=libro]"],
        titulo: "Vuelve a verlo cuando quieras", texto: "Este tutorial está siempre aquí." },
];
const cmp = (a, b) => {
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++)
        if ((x[i] || 0) !== (y[i] || 0))
            return (x[i] || 0) - (y[i] || 0);
    return 0;
};
const ultimaVersion = () => GUIA.map((p) => p.desde).sort(cmp).at(-1);
export function marcarVisto() {
    S.datos.cfg.tutorial_visto = ultimaVersion();
    S.guardar("cfg");
}
/** ¿Qué hay que enseñar al abrir? Todo la primera vez; si ya lo vio, solo los pasos nuevos. */
export function pendiente() {
    const visto = S.datos.cfg.tutorial_visto;
    if (!visto)
        return { pasos: GUIA, nuevo: true };
    const nuevos = GUIA.filter((p) => cmp(p.desde, visto) > 0);
    return nuevos.length ? { pasos: nuevos, nuevo: false } : null;
}
// ---------------------------------------------------------------- recorrido señalando la pantalla
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
function visible(e) {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
}
async function buscar(sel) {
    // 1.0.166: en el móvil, el nombre del apartado está en la barra de arriba
    if (esMovil())
        sel = sel.map((s) => (s === ".titulo-pag" ? "#cab-titulo" : s));
    for (let intento = 0; intento < 8; intento++) {
        for (const s of sel) {
            const e = [...document.querySelectorAll(s)].find(visible);
            if (e)
                return e;
        }
        // en el móvil, lo que se usa menos está dentro de «⋯»: se señala ese botón
        for (const s of sel) {
            const oculto = [...document.querySelectorAll(s)].find((x) => x.closest(".en-menu"));
            const mas = oculto && [...document.querySelectorAll(".mas-movil")].find(visible);
            if (mas) { /** @type {HTMLElement} */
                mas.dataset.dentro = "1";
                return mas;
            }
        }
        await esperar(80);
    }
    return null;
}
function recorrido(pasos, { novedades = false } = {}) {
    return new Promise((ok) => {
        let i = 0, objetivo = null, cancelado = false;
        const capa = el(`<div class="guia" role="dialog" aria-modal="true">
      <div class="guia-foco"></div>
      <div class="guia-globo"><div class="guia-flecha"></div>
        ${novedades ? `<div class="tuto-etq">${esc(t("Novedades de esta versión"))}</div>` : ""}
        <div class="guia-num"></div><h3></h3><p></p>
        <div class="guia-botones"><button class="btn enlace peq" data-a="saltar"></button><div style="flex:1"></div>
          <button class="btn peq" data-a="atras"></button><button class="btn acento peq" data-a="sig"></button></div></div></div>`);
        const foco = $(".guia-foco", capa), globo = $(".guia-globo", capa), flecha = $(".guia-flecha", capa);
        const colocar = () => {
            if (!objetivo || !objetivo.isConnected)
                return;
            // con la letra grande, la página va ampliada: las medidas se pasan a la escala de la capa (si no, el globo se salía)
            const z = Number(document.documentElement.style.zoom) || 1, q = objetivo.getBoundingClientRect();
            const r = { left: q.left / z, top: q.top / z, bottom: q.bottom / z, width: q.width / z, height: q.height / z };
            const m = 6;
            Object.assign(foco.style, { left: `${r.left - m}px`, top: `${r.top - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
            const W = window.innerWidth / z, H = window.innerHeight / z;
            const gw = Math.min(360, W - 24);
            globo.style.width = `${gw}px`;
            const gh = globo.offsetHeight;
            const abajo = r.bottom + m + 14, arriba = r.top - m - 14 - gh;
            const ponerAbajo = abajo + gh < H - 8 || arriba < 8;
            let top = ponerAbajo ? abajo : arriba;
            top = Math.max(8, Math.min(top, H - gh - 8));
            let left = r.left + r.width / 2 - gw / 2;
            left = Math.max(12, Math.min(left, W - gw - 12));
            Object.assign(globo.style, { left: `${left}px`, top: `${top}px` });
            const fx = Math.max(18, Math.min(r.left + r.width / 2 - left, gw - 18));
            flecha.className = "guia-flecha " + (ponerAbajo ? "arriba" : "abajo");
            flecha.style.left = `${fx - 8}px`;
        };
        const textos = () => {
            $("[data-a=saltar]", capa).textContent = t("Saltar");
            $("[data-a=atras]", capa).textContent = t("Atrás");
            $("[data-a=sig]", capa).textContent = i === pasos.length - 1 ? (novedades ? t("Entendido") : t("Terminar")) : t("Siguiente");
            $("[data-a=atras]", capa).style.visibility = i === 0 ? "hidden" : "visible";
        };
        let anterior = null;
        const ir = async (n, dir = 1) => {
            if (n < 0)
                return;
            const p = pasos[n];
            // lo que se abrió para el paso anterior se cierra (el siguiente lo vuelve a abrir si lo necesita)
            if (anterior && (anterior.despues || !p || !p.antes)) {
                cerrarVentanas();
                await esperar(60);
            }
            i = n;
            if (i >= pasos.length)
                return fin(true);
            anterior = p;
            if ((location.hash || "#inicio") !== "#" + p.pagina) {
                cerrarVentanas();
                location.hash = "#" + p.pagina;
                await esperar(150);
            }
            if (p.antes) {
                await p.antes();
                await esperar(120);
            }
            const e = await buscar(p.sel);
            if (cancelado)
                return;
            if (!e)
                return ir(i + dir, dir); // aquí no hay nada que señalar (por ejemplo, aún no hay programa)
            objetivo = e;
            e.scrollIntoView({ block: "center", behavior: "instant" });
            await esperar(60);
            $(".guia-num", capa).textContent = `${i + 1} / ${pasos.length}`;
            $("h3", capa).textContent = t(p.titulo);
            $("p", capa).textContent = t(p.texto) + (e.dataset.dentro ? " " + t("(En el móvil está dentro de «⋯».)") : "");
            delete e.dataset.dentro;
            textos();
            capa.classList.add("lista");
            colocar();
            globo.classList.remove("entra");
            void globo.offsetWidth;
            globo.classList.add("entra");
        };
        const fin = (completo) => {
            cancelado = true;
            cerrarVentanas();
            capa.remove();
            window.removeEventListener("resize", colocar);
            window.removeEventListener("scroll", colocar, true);
            document.removeEventListener("keydown", teclas);
            ok(completo);
        };
        const teclas = (e) => {
            if (e.key === "ArrowRight" || e.key === "Enter")
                paso(i + 1, 1);
            else if (e.key === "ArrowLeft")
                paso(i - 1, -1);
            else if (e.key === "Escape")
                fin(false);
        };
        let ocupado = false;
        const paso = async (n, dir) => {
            if (ocupado)
                return;
            ocupado = true;
            try {
                await ir(n, dir);
            }
            finally {
                ocupado = false;
            }
        };
        $("[data-a=sig]", capa).onclick = () => paso(i + 1, 1);
        $("[data-a=atras]", capa).onclick = () => paso(i - 1, -1);
        $("[data-a=saltar]", capa).onclick = () => fin(false);
        // tocar fuera también avanza (como en las apps)
        capa.addEventListener("click", (e) => { if (e.target === capa)
            paso(i + 1, 1); });
        window.addEventListener("resize", colocar);
        window.addEventListener("scroll", colocar, true);
        document.addEventListener("keydown", teclas);
        document.getElementById("capas").appendChild(capa);
        paso(0, 1);
    });
}
// ---------------------------------------------------------------- tutorial completo
async function conEjemplo(fn) {
    const { datosEjemplo } = await import("./ejemplo.js");
    S.entrarEjemplo(datosEjemplo(idiomaActual()));
    const banda = el(`<div class="banda-ejemplo">${esc(t("Ejemplo del tutorial · tus datos no se tocan"))}</div>`);
    document.body.appendChild(banda);
    (await import("../app.js")).refrescar(); // la pantalla de ahora, ya con el ejemplo
    try {
        return await fn();
    }
    finally {
        banda.remove();
        S.salirEjemplo();
        (await import("../app.js")).refrescar();
    }
}
// ---------------------------------------------------------------- por temas: «¿qué quieres saber?»
export const TEMAS = [
    { id: "inicio", titulo: "Lo primero", texto: "La pantalla de Inicio, lo que falta por hacer y cómo se usa la app.", icono: "inicio", color: "#2b4f9e",
        es: (p) => p.pagina === "inicio" || p.pagina === "mas" },
    { id: "hermanos", titulo: "Hermanos", texto: "Añadir hermanos y decir qué puede hacer cada uno.", icono: "hermanos", color: "#7a4cb0",
        es: (p) => p.pagina === "hermanos" || p.pagina === "grupos" },
    { id: "reunion", titulo: "Preparar la reunión", texto: "Añadir la Guía, poner quién hace cada parte, rellenar solo y el PDF.", icono: "reunion", color: "#2c5aa0",
        es: (p) => p.pagina === "reunion" },
    { id: "finde", titulo: "Reunión fin de semana", texto: "Presidente, discurso, canción y estudio de La Atalaya del sábado o el domingo.", icono: "atalaya", color: "#3f6212",
        es: (p) => p.pagina === "finde" || /conductor_atalaya/.test(p.sel.join(" ")) },
    { id: "modo", titulo: "Modo reunión", texto: "Durante la reunión: cada parte en grande, quién la hace y su tiempo.", icono: "modo", color: "#8e3a9d",
        es: (p) => p.pagina === "modo" },
    { id: "hojitas", titulo: "Hojitas y recordatorios", texto: "Sacar las hojitas, mandarlas, marcarlas y recordar a cada uno.", icono: "hojitas", color: "#2c7a4b",
        es: (p) => p.pagina === "hojitas" && !/sustituciones/.test(p.sel.join(" ")) },
    { id: "sustituciones", titulo: "Si alguien no puede", texto: "Buscar a otro hermano o hermana para una parte.", icono: "persona", color: "#a8770f",
        es: (p) => /\/sustituciones$/.test(p.pagina) || (p.pagina === "hojitas" && /sustituciones/.test(p.sel.join(" "))) },
    { id: "servicios", titulo: "Servicios", texto: "Acomodadores, micros, vídeo, sonido, plataforma, oración y lectura de La Atalaya.", icono: "servicios", color: "#b5651d",
        es: (p) => p.pagina === "servicios" },
    { id: "equilibrio", titulo: "Equilibrio", texto: "Decidir cuánto sale cada uno: más siervos en La Atalaya, alguien que haga menos…", icono: "balanza", color: "#2e6b78",
        es: (p) => p.pagina === "equilibrio" || /equi/.test(p.sel.join(" ")) },
    { id: "enlinea", titulo: "En línea", texto: "Trabajar entre varios con los mismos datos: crear el espacio, unirse, invitar.", icono: "nube", color: "#2b4f9e",
        es: (p) => p.pagina === "enlinea" || /data-op=nube/.test(p.sel.join(" ")) },
    { id: "territorios", titulo: "Territorios", texto: "Entregar y recoger territorios, mandar los mapas por WhatsApp y sacar el S-13.", icono: "mapa", color: "#6b4f2a",
        es: (p) => p.pagina === "territorios" },
    { id: "ppoc", titulo: "Predicación pública", texto: "Las salidas con los carritos: turnos, zonas, quién sale y el PDF del mes.", icono: "carrito", color: "#c2410c",
        es: (p) => p.pagina === "ppoc" },
    { id: "mishoras", titulo: "Mis horas", texto: "Tu predicación: precursorado, días fijos, PPAM, PPOC y tu informe.", icono: "horas", color: "#5a4fd6",
        es: (p) => p.pagina === "mishoras" },
    { id: "horas", titulo: "Horas de la congregación", texto: "Los informes de cada mes, los precursores y los totales.", icono: "reloj", color: "#0e7490",
        es: (p) => p.pagina === "horas" },
    { id: "eventos", titulo: "Eventos especiales", texto: "Asambleas, visita del superintendente y Conmemoración.", icono: "estrella", color: "#5b3a99",
        es: (p) => p.pagina === "eventos" },
];
/** Elige qué tema ver (o todo). `pasos`: los que se pueden enseñar (los de lo que ve este perfil). */
export function elegirTema(pasos = GUIA) {
    return new Promise((ok) => {
        const temas = TEMAS.map((x) => ({ ...x, pasos: pasos.filter(x.es) })).filter((x) => x.pasos.length);
        const cuerpo = el(`<div class="temas-tuto"><p class="suave" style="margin-top:0">${esc(t("Elige lo que quieras ver. Cada tema dura un minuto o dos y se hace con un ejemplo: tus datos no se tocan."))}</p></div>`);
        let d;
        const todo = el(`<button class="perfil-op tema-todo"><span class="ini-ico" style="--c:#2b4f9e">${ico("libro")}</span>
      <span class="esp"><b>${esc(t("Todo, de principio a fin"))}</b><span class="suave peq">${esc(t("{n} pasos", { n: pasos.length }))}</span></span>${ico("der")}</button>`);
        todo.onclick = () => d.cerrar(pasos);
        cuerpo.appendChild(todo);
        const bv = el(`<button class="perfil-op tema-bienvenida"><span class="ini-ico" style="--c:#2c7a4b">${ico("inicio")}</span>
      <span class="esp"><b>${esc(t("La bienvenida"))}</b><span class="suave peq">${esc(t("Lo que ve quien entra por primera vez: qué preparas, cómo lo ves y lo básico."))}</span></span>${ico("der")}</button>`);
        bv.onclick = () => d.cerrar("bienvenida");
        cuerpo.appendChild(bv);
        for (const x of temas) {
            const b = el(`<button class="perfil-op"><span class="ini-ico" style="--c:${x.color}">${ico(x.icono)}</span>
        <span class="esp"><b>${esc(t(x.titulo))}</b><span class="suave peq">${esc(t(x.texto))} · ${esc(t("{n} pasos", { n: x.pasos.length }))}</span></span>${ico("der")}</button>`);
            b.onclick = () => d.cerrar(x.pasos);
            cuerpo.appendChild(b);
        }
        d = dialogo({ titulo: t("¿Qué quieres saber?"), cuerpo, alCerrar: (v) => ok(v || null) });
    });
}
/** Desde «Más › Tutorial»: se elige el tema y se enseña. */
export async function porTemas(pasos = GUIA) {
    const elegidos = await elegirTema(pasos);
    if (elegidos === "bienvenida") {
        const ver = await (await import("./bienvenida.js")).bienvenida({ otraVez: true });
        const { misTareas, rehacerCabecera } = await import("../app.js");
        rehacerCabecera();
        if (ver)
            await basico(misTareas());
        return;
    }
    if (!elegidos || !elegidos.length)
        return;
    const volver = location.hash;
    await conEjemplo(() => recorrido(elegidos));
    location.hash = volver || "#inicio";
}
/** Después de una actualización: solo lo nuevo. */
export async function mostrar(pasos) {
    await conEjemplo(() => recorrido(pasos, { novedades: true }));
    marcarVisto();
}
// ---------------------------------------------------------------- 1.0.167 lo básico, para quien empieza (un minuto)
const BASICO = [
    { pagina: "inicio", movil: true, sel: [".ag-dias"],
        titulo: "Todo empieza en la agenda", texto: "Aquí ves cada reunión en su día y lo que falta, en rojo. Toca una línea para completarla." },
    { pagina: "inicio", movil: false, sel: [".sem-reuniones", ".sem-cab"],
        titulo: "Todo empieza en «Esta semana»", texto: "Aquí ves las dos reuniones y lo que falta, en rojo. Toca una línea para completarla." },
    { pagina: "reunion", tarea: "reunion", sel: [".prog-fila[data-sel^=tesoros]", ".prog-semana", ".barra"],
        titulo: "El programa", texto: "Toca una parte y elige quién la hace. Atril pone primero a quien lleva más tiempo sin ninguna, y también puede rellenarlo todo." },
    { pagina: "hojitas", tarea: "hojitas", sel: [".hoj-lista", ".barra"],
        titulo: "Las hojitas", texto: "Salen solas del programa. Desde aquí se las mandas a cada uno y ves cuáles faltan." },
    { pagina: "servicios", tarea: "servicios", sel: [".serv-tabla", ".tabla-serv", ".barra"],
        titulo: "Los servicios", texto: "Acomodadores, micros, vídeo y sonido, repartidos sin que nadie coincida con su parte." },
    { pagina: "territorios", tarea: "territorios", sel: [".barra"],
        titulo: "Los territorios", texto: "Apunta quién se lleva cada uno y cuándo lo devuelve. El S-13 se hace solo." },
    { pagina: "discursos", tarea: "discursos", sel: [".disc-seg", ".barra"],
        titulo: "Los discursos", texto: "Los oradores, sus bosquejos y quién viene cada fin de semana." },
    { pagina: "ppoc", tarea: "ppoc", sel: [".barra"],
        titulo: "Los carritos", texto: "Los turnos del mes, las zonas y quién sale cada día." },
    { pagina: "horas", tarea: "horas", sel: [".barra"],
        titulo: "Las horas", texto: "Quién ha informado cada mes y los totales de la congregación." },
    { pagina: "hermanos", para: "todo", sel: ["[data-a=nuevo]", ".barra"],
        titulo: "Los hermanos", texto: "Añade a cada uno y di qué puede hacer. Con eso, Atril ya sabe a quién proponer." },
    { pagina: "mas", sel: ["[data-op=libro]"],
        titulo: "Si te pierdes", texto: "Aquí está el tutorial completo, por temas. Ya puedes empezar." },
];
/** Lo básico de lo que hace cada uno: como mucho, tres de sus tareas. */
export async function basico(tareas) {
    const suyas = tareas.slice(0, 3);
    await conEjemplo(() => recorrido(BASICO.filter((p) => p.movil === undefined || p.movil === esMovil()).filter((p) => (p.para ? acceso().todo : !p.tarea || suyas.includes(p.tarea)))));
    location.hash = "#inicio";
}
