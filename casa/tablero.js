/* Deletrea Casa — el tablero.
 *
 * Sale de SU Cboard: tablero_cboard.js lo genera herramientas/importar_cboard.py
 * a partir de la exportacion, con cada boton donde Cboard lo dibuja.
 * PRINCIPIO N.o 1 (COM-2026-05-27-AAC-Portada-Cboard): los botones de alta
 * frecuencia NO se mueven nunca; la apraxia vuelve motor el aprendizaje. Para
 * cambiar algo, se cambia en Cboard y se vuelve a importar.
 *
 * Aqui solo se agrega lo que su Cboard no tiene: los juegos, para el momento
 * de practica "jugar" (pictogramas ARASAAC en pictos/, CC BY-NC-SA). No
 * aparecen en el tablero.
 */
var TABLEROS = CBOARD.tableros;
var RAIZ = CBOARD.raiz;

TABLEROS.juegos = { nombre: "Jugar", filas: 2, columnas: 3, fijo: false, oculto: true, celdas: [
  { id: "pelota", texto: "pelota", img: "pictos/pelota.png", color: "#ffffff" },
  { id: "columpio", texto: "columpio", img: "pictos/columpio.png", color: "#ffffff" },
  { id: "bicicleta", texto: "bicicleta", img: "pictos/bicicleta.png", color: "#ffffff" },
  { id: "rompecabezas", texto: "rompecabezas", img: "pictos/rompecabezas.png", color: "#ffffff" },
  { id: "tablet", texto: "tablet", img: "pictos/tablet.png", color: "#ffffff" },
  { id: "musica", texto: "música", img: "pictos/musica.png", color: "#ffffff" }
] };

/* Momentos de practica: de donde salen las dos opciones (por TEXTO, tal como
 * esta en su Cboard). Para EMPEZAR el nivel 2 conviene ofrecer cosas cuya 1.a
 * letra ya conoce (C y M segun el sondeo: chicha, cancha, casa, malecon); la R
 * y la U entran despues, a proposito (nota COM-2026-10-10 §3.2). */
var MOMENTOS = [
  { id: "comer", texto: "comer", favoritos: ["pollo saltado", "arroz con pollo", "estofado de pollo", "tallarín de pollo",
    "lomito saltado", "huevo frito", "huevo revuelto", "arroz", "habas", "cancha", "plátano", "galleta", "salmas", "chupete"] },
  { id: "beber", texto: "beber", favoritos: ["agua", "chicha", "limonada", "leche de coco"] },
  { id: "jugar", texto: "jugar", favoritos: ["pelota", "columpio", "bicicleta", "rompecabezas", "tablet", "música"] },
  { id: "salir", texto: "salir", favoritos: ["malecón", "parque de las leyendas", "el olivar", "parque de aguas", "casa",
    "abuelitos", "Real Plaza"] },
  { id: "sentir", texto: "cómo se siente", favoritos: ["contento", "triste", "enojado", "asustado", "ansioso / nervioso",
    "cansado", "aburrido", "tranquilo"] }
];

function _todasLasCeldas() {
  var r = [];
  Object.keys(TABLEROS).forEach(function (k) { TABLEROS[k].celdas.forEach(function (c) { if (c) r.push(c); }); });
  return r;
}
/* Una celda por id (el que puso el importador: el texto sin tildes). */
function celdaPorId(id) {
  return _todasLasCeldas().filter(function (c) { return c.id === id; })[0] || null;
}
/* Una celda por su texto; la primera que no sea carpeta. */
function celdaPorTexto(t) {
  var todas = _todasLasCeldas();
  return todas.filter(function (c) { return c.texto === t && !c.carpeta; })[0] ||
         todas.filter(function (c) { return c.texto === t; })[0] || null;
}
/* Los favoritos de un momento que de verdad estan en el tablero. */
function favoritosDe(momentoId) {
  var m = MOMENTOS.filter(function (x) { return x.id === momentoId; })[0];
  return m ? m.favoritos.map(celdaPorTexto).filter(Boolean) : [];
}
if (typeof module === "object" && module.exports) {
  module.exports = { TABLEROS: TABLEROS, RAIZ: RAIZ, MOMENTOS: MOMENTOS,
                     celdaPorId: celdaPorId, celdaPorTexto: celdaPorTexto, favoritosDe: favoritosDe };
}
