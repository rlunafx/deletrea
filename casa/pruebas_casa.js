/* Pruebas de la logica de Deletrea Casa:  node pruebas_casa.js
 *
 * Como pruebas_sondeo.py: lo que importa de verdad es la seccion 3. Un nino
 * que elige por POSICION (siempre la izquierda, siempre el centro) tiene que
 * sacar el azar, y uno que elige por el OBJETO tiene que salir consistente.
 * Si no, la app mediria la costumbre de la mano y no lo que quiere decir.
 */
"use strict";
var L = require("./logica.js");
// tablero_cboard.js define `var CBOARD` global, como en el navegador
require("vm").runInThisContext(require("fs").readFileSync(require("path").join(__dirname, "tablero_cboard.js"), "utf8"));
var T = require("./tablero.js");

var ok = 0, fallas = [];
function check(cond, etiqueta) {
  if (cond) ok += 1; else { fallas.push(etiqueta); console.log("   FALLA: " + etiqueta); }
}
function azarSemilla(s) {     // reproducible
  return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

// ------------------------------------------------------------- 1. teclado
console.log("1. geometria del teclado (la misma de Deletrea)");
check(L.xTecla("Q") === 0.5 && L.xTecla("P") === 9.5, "Q en 0.5 y P en 9.5");
check(L.xTecla("Z") === 1.5 && L.xTecla("M") === 7.5, "fila de abajo corrida por BORRAR: Z 1.5, M 7.5 (como x_tecla)");
check(L.filaTecla("R") === 0 && L.filaTecla("S") === 1 && L.filaTecla("C") === 2, "filas 0/1/2");
var a = L.atraccion("R", "S");
check(a[0] === -2 && a[1] === 1, "S frente a R: 2 teclas mas al borde, pero una fila mas abajo: " + a);
check(L.atraccion("E", "T")[0] > 0, "T es mas central que E");
check(L.normalizar("Plátano") === "PLATANO" && L.normalizar("niño") === "NIÑO", "normaliza tildes y deja la Ñ");
check(L.objetivo("pollo", 2) === "P" && L.objetivo("pollo", 3) === "PO" && L.objetivo("mi cuarto", 4) === "MICUARTO",
      "objetivo por nivel");
check(L.objetivo("pollo", 1) === "", "nivel 1 no pide letras");
check(L.fmtSecuencia([{ letra: "X", clase: "fuera", ms: 340 }, { letra: "E", clase: "dentro", ms: 900 },
                      { letra: "R", clase: "ok", ms: 1500.4 }, { letra: " ", clase: "ok", ms: 10 }]) === "X!340|E.900|R=1500|_=10",
      "secuencia con el mismo formato que fmt_secuencia de main.py");

// ------------------------------------------------------------- 2. lados
console.log("2. el lado de las dos opciones se reparte mitad y mitad por pareja");
var estado = {}, az = azarSemilla(7), cuenta = { pollo: 0, huevo: 0 };
for (var i = 0; i < 40; i++) {
  var ord = i % 2 ? ["pollo", "huevo"] : ["huevo", "pollo"];      // el adulto las elige en cualquier orden
  var izq = L.aIzquierda(estado, ord[0], ord[1], az);
  cuenta[izq ? ord[0] : ord[1]] += 1;
  check(Math.abs(cuenta.pollo - cuenta.huevo) <= 1, "en cualquier momento la diferencia es <= 1 (i=" + i + ")");
}
check(cuenta.pollo === 20 && cuenta.huevo === 20, "40 momentos: 20 y 20 a la izquierda");
check(L.clavePareja("b", "a") === L.clavePareja("a", "b"), "la pareja no depende del orden");

// ------------------------------------------------- 3. respondedores por posicion
console.log("3. el que elige por posicion saca el azar; el que elige por objeto sale consistente");
function simularMomentos(politica, n, semilla) {
  var est = {}, az = azarSemilla(semilla), res = [];
  var parejas = [["pollo", "arroz"], ["agua", "jugo"], ["pelota", "columpio"]];
  for (var i = 0; i < n; i++) {
    var p = parejas[i % parejas.length];
    var izq = L.aIzquierda(est, p[0], p[1], az);
    var m = { fecha: "2026-10-1" + (i % 3), nivel: 1, dispositivo: "tablet", ayuda: "ninguna",
              opcion_a: p[0], opcion_b: p[1], pos_a: izq ? "izq" : "der" };
    var enIzq = izq ? p[0] : p[1];
    var elegido = politica(p, enIzq, az);
    m.eligio = elegido === p[0] ? "a" : "b";
    m.lado_elegido = elegido === enIzq ? "izq" : "der";
    res.push(m);
  }
  return res;
}
var siempreIzq = function (p, enIzq) { return enIzq; };
var prefiere = function (p) { return p[0]; };      // siempre quiere el primero de cada pareja (pollo, agua, pelota)
var mIzq = simularMomentos(siempreIzq, 60, 3);
var mObj = simularMomentos(prefiere, 60, 3);
var objA = function (ms) { return ms.filter(function (m) { return m.eligio === "a"; }).length / ms.length; };
check(Math.abs(objA(mIzq) - 0.5) <= 0.05, "el que va a la izquierda elige cada objeto ~50 %: " + objA(mIzq).toFixed(2));
check(objA(mObj) === 1, "el que quiere un objeto lo elige siempre, este donde este");
var cIzq = L.consistencia(mIzq), cObj = L.consistencia(mObj);
check(cIzq.n > 10 && cIzq.mismo_objeto === 0 && cIzq.mismo_lado === cIzq.n,
      "con lados invertidos, el de la izquierda repite el LADO y nunca el objeto: " + JSON.stringify(cIzq));
check(cObj.n > 10 && cObj.mismo_objeto === cObj.n && cObj.mismo_lado === 0,
      "el de los objetos repite el OBJETO y nunca el lado: " + JSON.stringify(cObj));
var sIzq = L.sugerirNivel(mIzq, 1), sObj = L.sugerirNivel(mObj, 1);
check(sIzq.sugerencia !== "subir" && /lado/.test(sIzq.alarma), "al de la izquierda NO se le sugiere subir: " + sIzq.alarma);
check(sObj.sugerencia === "subir", "al consistente se le sugiere subir: " + sObj.motivo);

// ------------------------------------------------------------- 4. Wilson y nivel
console.log("4. Wilson y la sugerencia de nivel");
var w = L.wilson(13, 20);
check(Math.abs(w[0] - 0.433) < 0.01 && Math.abs(w[1] - 0.819) < 0.01, "13/20 -> 43-82 % (igual que el sondeo) " + w);
var w6 = L.wilson(5, 6);
check(w6[0] < 0.5, "5 de 6 (83 %) todavia puede ser azar: bajo " + w6[0].toFixed(2));
function momentosN2(dias, porDia, okPorDia, extra) {
  var r = [];
  dias.forEach(function (d, k) {
    for (var i = 0; i < porDia; i++) r.push(Object.assign({ fecha: d, nivel: 2, dispositivo: "tablet", ayuda: "ninguna",
      eligio: "a", primer_ok: i < okPorDia[k], zona_x: i % 2 ? 2.5 : 7.5, cansancio: 1 }, extra || {}));
  });
  return r;
}
var bien = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 5, [5, 4, 5]);
check(L.sugerirNivel(bien, 2).sugerencia === "subir", "14/15 en 3 dias -> subir");
var pocos = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 2, [2, 2, 2]);
check(L.sugerirNivel(pocos, 2).sugerencia === "seguir", "6/6 no alcanza: faltan momentos");
var cel = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 5, [5, 5, 5], { dispositivo: "celular" });
check(L.sugerirNivel(cel, 2).n === 0, "el celular no cuenta para el nivel (otro mapa motor)");
// 15/12: la PC es su propio equipo y tampoco cuenta para el nivel
var pc = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 5, [5, 5, 5], { dispositivo: "pc" });
check(L.sugerirNivel(pc, 2).n === 0, "la PC no cuenta para el nivel (mouse: otro mapa motor)");
var UA_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
var UA_AND = "Mozilla/5.0 (Linux; Android 14; 24018RPACG) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
var UA_IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
check(L.detectarDispositivo(UA_WIN, 1920, 1080, 0) === "pc", "Windows sin pantalla tactil = pc");
check(L.detectarDispositivo(UA_WIN, 1920, 1080, 10) === "pc", "Windows con pantalla tactil tambien = pc");
check(L.detectarDispositivo("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0", 1440, 900, 0) === "pc", "Mac sin tactil = pc");
check(L.detectarDispositivo(UA_AND, 1504, 1000, 10) === "tablet", "la Xiaomi sigue siendo tablet");
check(L.detectarDispositivo(UA_IPAD, 1180, 820, 5) === "ipad", "el iPad (se presenta como Mac tactil) sigue siendo ipad");
check(L.detectarDispositivo(UA_AND + " Mobile", 393, 873, 5) === "celular", "el celular sigue siendo celular");
var ayudado = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 5, [5, 5, 5], { ayuda: "senalo" });
check(L.sugerirNivel(ayudado, 2).sugerencia !== "subir", "con 'señalé' no cuenta");
var retenido = momentosN2(["2026-10-11", "2026-10-12", "2026-10-13"], 5, [5, 5, 5], { ayuda: "espera" });
check(L.sugerirNivel(retenido, 2).sugerencia === "subir", "'Lo retuve' (espera) si cuenta, como en el sondeo");
// letras de la izquierda bien y de la derecha mal: alarma
var sesgo = [];
["2026-10-11", "2026-10-12", "2026-10-13"].forEach(function (d) {
  for (var i = 0; i < 6; i++) sesgo.push({ fecha: d, nivel: 2, dispositivo: "tablet", ayuda: "ninguna",
    zona_x: i % 2 ? 2.5 : 7.5, primer_ok: i % 2 === 1 || i === 0, cansancio: 1 });
});
var ss = L.sugerirNivel(sesgo, 2);
check(ss.sugerencia !== "subir" && /izquierda/.test(ss.alarma), "acierta solo a la izquierda -> no subir: " + ss.alarma);
var mal = momentosN2(["2026-10-11", "2026-10-12"], 4, [1, 1]);
check(L.sugerirNivel(mal, 2).sugerencia === "bajar", "2 dias bajo 50 % sin cansancio -> sugerir bajar");
var malCansado = momentosN2(["2026-10-11", "2026-10-12"], 4, [1, 1], { cansancio: 4 });
check(L.sugerirNivel(malCansado, 2).sugerencia !== "bajar", "si estaba cansado no se sugiere bajar");

// ------------------------------------------------------------- 5. juego de letra
console.log("5. juego de letra: los tres pasos");
var az5 = azarSemilla(11);
["R", "U", "E", "S", "N", "T", "F", "O", "M", "C"].forEach(function (Lt) {
  for (var i = 0; i < 12; i++) {
    var d1 = L.distractoraJuego(Lt, 1, i, az5);
    check(d1 && d1 !== Lt && Math.abs(L.xTecla(d1) - L.xTecla(Lt)) >= 2, Lt + " paso 1: lejana (" + d1 + ")");
    var at = L.atraccion(Lt, d1);
    check(at[0] <= 0 && at[1] <= 0, Lt + " paso 1: la otra no atrae mas por posicion (" + d1 + " " + at + ")");
    check(L.BORDE.indexOf(d1) < 0, Lt + " paso 1: nunca del borde (" + d1 + ")");
    var d3 = L.distractoraJuego(Lt, 3, i, az5);
    var at3 = L.atraccion(Lt, d3);
    check(d3 && (L.xTecla(d3) < L.xTecla(Lt) || at3[0] > 0 || at3[1] > 0), Lt + " paso 3: la otra SI atrae (" + d3 + " " + at3 + ")");
  }
});
check(L.distractoraJuego("R", 2, 0) === "S" && L.distractoraJuego("R", 2, 1) === "M" && L.distractoraJuego("R", 2, 3) === "S",
      "R paso 2: rota S, M, N");
check(L.distractoraJuego("U", 2, 0) === "L", "U paso 2 empieza por L");
check(L.decirLetra("R", "nombre") === "erre" && L.decirLetra("R", "sonido") === "rrr", "R: 'erre' o 'rrr'");

// ------------------------------------------------------------- 6. cola
console.log("6. cola sin conexion");
var guardado = null;
var cola = new L.Cola([], function (x) { guardado = JSON.parse(JSON.stringify(x)); });
cola.poner("deletrea_momento", { id: "1", v: 1 });
cola.poner("deletrea_momento", { id: "2", v: 1 });
cola.poner("deletrea_momento", { id: "1", v: 2 });
check(cola.items.length === 2 && cola.items[0].f.v === 2, "el mismo id no se duplica en la cola (se actualiza)");
check(guardado && guardado.length === 2, "se persiste en cada cambio");
var subidos = [];
var falla = true;
var enviar = function (t, f) {
  if (f.id === "2" && falla) return Promise.reject(new Error("sin red"));
  subidos.push(f.id); return Promise.resolve();
};
cola.vaciar(enviar).then(function (n) {
  check(n === 1 && subidos.join() === "1" && cola.items.length === 1, "se detiene en el primer fallo, en orden");
  falla = false;
  return cola.vaciar(enviar);
}).then(function (n) {
  check(n === 1 && cola.items.length === 0 && subidos.join() === "1,2", "al volver la red, sube lo que faltaba");
  var c2 = new L.Cola([], null);
  c2.poner("t", { id: "malo" }); c2.poner("t", { id: "bueno" });
  var env2 = function (t, f) { return f.id === "malo" ? Promise.reject(new Error("400 invalido")) : Promise.resolve(); };
  var p = Promise.resolve();
  for (var k = 0; k < L.MAX_INTENTOS; k++) p = p.then(function () { return c2.vaciar(env2); });
  return p.then(function () { return c2; });
}).then(function (c2) {
  check(c2.items.length === 0 && c2.fallidos.length === 1, "un registro que falla siempre se aparta y no traba lo de atras");

  // ----------------------------------------------------------- 7. tablero
  console.log("7. el tablero es SU Cboard, con cada boton donde Cboard lo dibuja");
  var fs = require("fs"), path = require("path");
  var port = T.TABLEROS[T.RAIZ];
  check(port.nombre === "Universal Core 11x7" && port.filas === 4 && port.columnas === 6, "portada: Universal Core 11x7, 4 x 6");
  // lo que Alonso ve hoy (sortGrid de Cboard: order + huecos en orden de lectura)
  var esperada = ["yo", "quiero", "necesito", "dame", "si", "no",
                  "tu", "comer", "beber", "baño", "ayuda", "ya terminé",
                  "descansar", "salir", "jugar", "dormir", "No entendí", "más",
                  "Alimentos", "Lugares", "Homeschool", "Me duele", "¿Cómo me siento?", "ABC"];
  var real = port.celdas.map(function (c) { return c ? c.texto : null; });
  check(JSON.stringify(real) === JSON.stringify(esperada), "portada en el lugar exacto: " + real.join(","));
  check(port.celdas[23].teclado === true, "el ABC va en el unico hueco libre, sin mover nada");
  ["Alimentos", "Lugares", "Homeschool", "Me duele", "¿Cómo me siento?"].forEach(function (n) {
    var c = port.celdas.filter(function (x) { return x && x.texto === n; })[0];
    check(c && c.carpeta && T.TABLEROS[c.carpeta], n + " abre su carpeta");
  });
  var lug = T.TABLEROS[port.celdas[19].carpeta];
  var inicio = lug.celdas.filter(function (c) { return c && c.carpeta === T.RAIZ; })[0];
  check(!!inicio, "Lugares tiene su boton de volver a la portada (como en Cboard)");
  // todas las imagenes estan en el equipo y en la cache sin internet
  var sw = fs.readFileSync(path.join(__dirname, "sw.js"), "utf8");
  var faltan = [], sinCache = [];
  Object.keys(T.TABLEROS).forEach(function (k) {
    T.TABLEROS[k].celdas.forEach(function (c) {
      if (!c || !c.img) return;
      if (!fs.existsSync(path.join(__dirname, c.img))) faltan.push(c.img);
      if (sw.indexOf('"' + c.img + '"') < 0) sinCache.push(c.img);
    });
  });
  check(!faltan.length, "todas las imagenes estan en pictos/: faltan " + faltan.slice(0, 3));
  check(!sinCache.length, "todas entran en la cache sin internet: faltan " + sinCache.slice(0, 3));
  check(sw.indexOf('"tablero_cboard.js"') >= 0, "el tablero importado tambien va en la cache");
  T.MOMENTOS.forEach(function (m) {
    var f = T.favoritosDe(m.id);
    check(f.length === m.favoritos.length, "momento " + m.id + ": todos sus favoritos existen (" + f.length + "/" + m.favoritos.length + ")");
  });
  var ids = {};
  Object.keys(T.TABLEROS).forEach(function (k) { T.TABLEROS[k].celdas.forEach(function (c) { if (c) ids[c.id] = (ids[c.id] || 0) + 1; }); });
  check(Object.keys(ids).every(function (k) { return ids[k] === 1; }), "los ids de las celdas no se repiten");

  console.log("");
  console.log(fallas.length ? "FALLARON " + fallas.length + " de " + (ok + fallas.length) : (ok + "/" + ok + " comprobaciones OK"));
  process.exit(fallas.length ? 1 : 0);
});
