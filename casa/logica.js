/* Deletrea Casa — la logica que no depende de la pantalla.
 *
 * Va aparte para poder probarla con Node (pruebas_casa.js), igual que
 * pruebas_sondeo.py prueba la de la tablet. Todo lo que decide DONDE va algo
 * en la pantalla esta aqui, porque la posicion es justo lo que el sondeo
 * mostro que pesa: cuando duda, Alonso va a la izquierda (x4), al centro (x2)
 * y algo hacia abajo (x1.5). Ver COM-2026-10-10-Deletrea-Casa §2.
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.Logica = fabrica();
})(this, function () {
  "use strict";

  // ---------------------------------------------------------- el teclado
  // El mismo QWERTY de Deletrea: la fila de abajo es BORRAR + 7 letras +
  // ESPACIO doble, asi las tres filas miden 10 y el centro es x = 5.0.
  var FILAS = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ñ"],
    ["BORRAR", "Z", "X", "C", "V", "B", "N", "M", "ESPACIO"]
  ];
  var CENTRO_X = 5.0;
  var BORDE = ["Q", "A", "Z", "P", "Ñ"];
  var TOQUE_RAPIDO_MS = 1200;    // 19 de 20 toques mas rapidos fueron a la izquierda

  function filaTecla(letra) {
    for (var r = 0; r < 3; r++) if (FILAS[r].indexOf(letra) >= 0) return r;
    return null;
  }

  /* x en unidades de tecla, igual que x_tecla() de main.py. */
  function xTecla(letra) {
    var r = filaTecla(letra);
    if (r === null) return null;
    var c = FILAS[r].indexOf(letra);
    return c + 0.5;   // en la de abajo BORRAR ocupa la columna 0: Z queda en 1.5
  }

  function centralidad(letra) { return Math.abs(xTecla(letra) - CENTRO_X); }

  /* Cuanto mas atrae la mano `otra` que `letra` por su sola posicion:
   * [teclas mas cerca del centro, filas mas abajo]. Igual que main.py. */
  function atraccion(letra, otra) {
    return [centralidad(letra) - centralidad(otra), filaTecla(otra) - filaTecla(letra)];
  }

  var LETRAS = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");

  /* "plátano" -> "PLATANO"; la Ñ se queda. Solo letras del teclado. */
  function normalizar(texto) {
    var s = String(texto || "").toUpperCase().replace(/Ñ/g, "\u0001");
    s = s.normalize ? s.normalize("NFD").replace(/[̀-ͯ]/g, "") : s;
    s = s.replace(/\u0001/g, "Ñ");
    return s.split("").filter(function (c) { return LETRAS.indexOf(c) >= 0; }).join("");
  }

  /* Lo que se le pide deletrear segun el nivel (2: 1.a letra, 3: dos, 4: todo). */
  function objetivo(texto, nivel) {
    var n = normalizar(texto);
    if (nivel <= 1) return "";
    if (nivel === 2) return n.slice(0, 1);
    if (nivel === 3) return n.slice(0, 2);
    return n;
  }

  function zonaTecla(letra) {
    var x = xTecla(letra), r = filaTecla(letra);
    if (x === null) return null;
    return { x: x, fila: r, lado: x < CENTRO_X ? "izq" : "der",
             centro: Math.round(centralidad(letra) * 10) / 10 };
  }

  // ----------------------------------------------------- secuencia de toques
  // El mismo formato de fmt_secuencia() de main.py: 'X!340|E.900|R=1500'.
  var SEC = { ok: "=", dentro: ".", fuera: "!" };
  function fmtSecuencia(toques) {
    return toques.map(function (t) {
      var nombre = (t.letra === " " || t.letra === "ESPACIO") ? "_" : t.letra;
      return nombre + SEC[t.clase] + Math.round(t.ms);
    }).join("|");
  }

  // --------------------------------------------- lados de las dos opciones
  /* Clave de una pareja, sin importar el orden. */
  function clavePareja(a, b) { return [a, b].sort().join("+"); }

  /* Decide si la opcion `a` va a la izquierda. Por pareja, se reparte mitad y
   * mitad: cuenta cuantas veces cada una fue a la izquierda y pone a la que
   * menos. En empate, al azar. `estado` es {clave: {opcion: veces_izq}}. */
  function aIzquierda(estado, a, b, azar) {
    azar = azar || Math.random;
    var k = clavePareja(a, b);
    var e = estado[k] || {};
    var na = e[a] || 0, nb = e[b] || 0;
    var izq = na < nb ? true : (nb < na ? false : azar() < 0.5);
    e[izq ? a : b] = (e[izq ? a : b] || 0) + 1;
    estado[k] = e;
    return izq;
  }

  /* Consistencia en el nivel 1. Por cada pareja que aparecio con los lados
   * invertidos, compara elecciones consecutivas: ¿repitio el OBJETO o el LADO?
   * Solo cuentan los pares de momentos en que los lados cambiaron (si no
   * cambiaron, objeto y lado son lo mismo y no dicen nada). */
  function consistencia(momentos) {
    var porPareja = {};
    momentos.forEach(function (m) {
      if (m.eligio !== "a" && m.eligio !== "b") return;
      var k = clavePareja(m.opcion_a, m.opcion_b);
      (porPareja[k] = porPareja[k] || []).push(m);
    });
    var n = 0, mismoObjeto = 0, mismoLado = 0;
    Object.keys(porPareja).forEach(function (k) {
      var lista = porPareja[k];
      for (var i = 1; i < lista.length; i++) {
        var p = lista[i - 1], m = lista[i];
        var objP = p.eligio === "a" ? p.opcion_a : p.opcion_b;
        var objM = m.eligio === "a" ? m.opcion_a : m.opcion_b;
        var izqP = ladoDe(p, objP), izqM = ladoDe(m, objM);
        if (ladoDe(p, objP) === ladoDe(m, objP)) continue;   // no se invirtieron
        n += 1;
        if (objP === objM) mismoObjeto += 1;
        if (izqP === izqM) mismoLado += 1;
      }
    });
    return { n: n, mismo_objeto: mismoObjeto, mismo_lado: mismoLado };
  }
  function ladoDe(m, obj) {
    var aEsIzq = m.pos_a === "izq";
    return obj === m.opcion_a ? aEsIzq : !aEsIzq;
  }

  // ------------------------------------------------------------- Wilson
  function wilson(k, n, z) {
    z = z || 1.96;
    if (!n) return [0, 1];
    var p = k / n, den = 1 + z * z / n;
    var c = (p + z * z / (2 * n)) / den;
    var m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den;
    return [Math.max(0, c - m), Math.min(1, c + m)];
  }

  // --------------------------------------------------- sugerencia de nivel
  var AYUDA_LIMPIA = ["ninguna", "espera"];   // "Lo retuve" no le dice la respuesta

  /* La app sugiere, papa decide. Regla sostenida, como la de las etapas:
   * los ultimos 3 dias con momentos, en tablet (no celular), sin ayuda.
   *   nivel 1: exito = eligio una de las dos (u "otra cosa");
   *   nivel 2+: exito = la 1.a letra al primer toque.
   * Subir: >= 10 momentos, Wilson bajo > 50 % y el control sin alarma.
   * Bajar: los 2 ultimos dias bajo 50 % y sin cansancio (1-2). */
  function sugerirNivel(momentos, nivel) {
    var ms = momentos.filter(function (m) {
      return m.tipo_momento !== "juego_letra" && m.nivel === nivel &&
             (m.dispositivo === "tablet" || m.dispositivo === "ipad");   // ni celular ni PC (15/12)
    });
    var dias = []; ms.forEach(function (m) { if (dias.indexOf(m.fecha) < 0) dias.push(m.fecha); });
    dias.sort();
    var ult = dias.slice(-3);
    var vent = ms.filter(function (m) { return ult.indexOf(m.fecha) >= 0 && AYUDA_LIMPIA.indexOf(m.ayuda) >= 0; });
    var exito = function (m) {
      if (nivel <= 1) return m.eligio === "a" || m.eligio === "b" || m.eligio === "otra";
      return !!m.primer_ok;
    };
    var k = vent.filter(exito).length, n = vent.length;
    var w = wilson(k, n);
    var res = { nivel: nivel, n: n, k: k, wilson: w, dias: ult, sugerencia: "seguir", motivo: "" };

    // control de posicion
    var alarma = "";
    if (nivel <= 1) {
      var eleg = vent.filter(function (m) { return m.eligio === "a" || m.eligio === "b"; });
      var izq = eleg.filter(function (m) { return m.lado_elegido === "izq"; }).length;
      if (eleg.length >= 8 && (izq / eleg.length > 0.75 || izq / eleg.length < 0.25))
        alarma = "elige el mismo lado " + Math.round(100 * Math.max(izq, eleg.length - izq) / eleg.length) + " % de las veces";
      var c = consistencia(vent);
      if (!alarma && c.n >= 4 && c.mismo_objeto / c.n < 0.6)
        alarma = "con los lados invertidos repite el objeto solo " + c.mismo_objeto + " de " + c.n;
    } else {
      var li = vent.filter(function (m) { return m.zona_x !== null && m.zona_x < CENTRO_X; });
      var ld = vent.filter(function (m) { return m.zona_x !== null && m.zona_x >= CENTRO_X; });
      if (li.length >= 4 && ld.length >= 4) {
        var pi = li.filter(exito).length / li.length, pd = ld.filter(exito).length / ld.length;
        if (pi - pd > 0.3) alarma = "acierta mucho más las letras de la izquierda (" +
          Math.round(100 * pi) + " % contra " + Math.round(100 * pd) + " %)";
      }
    }
    res.alarma = alarma;

    if (ult.length >= 3 && n >= 10 && w[0] > 0.5 && !alarma && nivel < 4) {
      res.sugerencia = "subir";
      res.motivo = k + " de " + n + " en los últimos 3 días (seguro por encima del azar)";
      return res;
    }
    var dos = dias.slice(-2);
    if (dos.length === 2 && nivel > 1) {
      var malos = dos.every(function (d) {
        var dd = ms.filter(function (m) { return m.fecha === d; });
        var ok = dd.filter(exito).length;
        var cans = dd.map(function (m) { return m.cansancio || 0; });
        var cansado = cans.length && cans.reduce(function (a, b) { return a + b; }, 0) / cans.length >= 3;
        return dd.length >= 2 && ok / dd.length < 0.5 && !cansado;
      });
      if (malos) { res.sugerencia = "bajar"; res.motivo = "los 2 últimos días bajo 50 % sin estar cansado"; return res; }
    }
    if (alarma) res.motivo = "Ojo: " + alarma + ". Todavía no subir.";
    else if (n < 10) res.motivo = "Faltan momentos: " + n + " de 10 en tablet y sin ayuda.";
    else res.motivo = k + " de " + n + ": todavía no es seguro.";
    return res;
  }

  // -------------------------------------------------------- juego de letra
  // Las confusiones salen de los sondeos (24/09-10/10): a que tecla se fue.
  var CONFUSIONES = {
    R: ["S", "M", "N"], U: ["L", "G"], E: ["S", "W"], S: ["E", "A"],
    N: ["M", "T"], T: ["E", "X"], F: ["S", "H"], O: ["J", "G"],
    M: ["N", "H"], C: ["S", "W"]
  };

  function candidatas(letra, filtro) {
    return LETRAS.filter(function (c) {
      return c !== letra && BORDE.indexOf(c) < 0 && xTecla(c) !== null && filtro(c);
    });
  }

  /* La distractora del intento i del juego, segun el paso:
   *  1 lejana y SIN ventaja de posicion: a la derecha, no mas central, no mas abajo
   *  2 una de sus confusiones (rotando)
   *  3 la correcta en su posicion "mala": la distractora a la izquierda o mas central
   * Devuelve la letra. `azar` para poder probar. */
  function distractoraJuego(letra, paso, i, azar) {
    azar = azar || Math.random;
    var x = xTecla(letra), lista;
    var elegir = function (l) { return l.length ? l[Math.floor(azar() * l.length)] : null; };
    if (paso === 2 && CONFUSIONES[letra]) {
      var conf = CONFUSIONES[letra];
      return conf[i % conf.length];
    }
    if (paso === 3) {
      lista = candidatas(letra, function (c) {
        var a = atraccion(letra, c);
        return xTecla(c) < x && Math.abs(xTecla(c) - x) >= 2 && a[0] >= 0;
      });
      if (!lista.length) lista = candidatas(letra, function (c) {
        var a = atraccion(letra, c); return Math.abs(xTecla(c) - x) >= 2 && (a[0] > 0 || a[1] > 0);
      });
      return elegir(lista) || distractoraJuego(letra, 1, i, azar);
    }
    lista = candidatas(letra, function (c) {
      var a = atraccion(letra, c);
      return xTecla(c) > x && xTecla(c) - x >= 2 && a[0] <= 0 && a[1] <= 0;
    });
    if (!lista.length) lista = candidatas(letra, function (c) {
      var a = atraccion(letra, c); return Math.abs(xTecla(c) - x) >= 2 && a[0] <= 0 && a[1] <= 0;
    });
    if (!lista.length) lista = candidatas(letra, function (c) { return Math.abs(xTecla(c) - x) >= 2; });
    return elegir(lista);
  }

  // ------------------------------------------------- sonido de cada letra
  // Para probar si la R le cuesta por el NOMBRE ("erre" ~ "ese", "eme", "ene").
  // Es aproximado: la voz del sistema no pronuncia fonemas sueltos. Las que
  // no se pueden sostener (p, t, k...) se dicen con una vocal corta.
  var SONIDO = {
    A: "a", B: "ba", C: "ca", D: "da", E: "e", F: "fff", G: "ga", H: "hache", I: "i",
    J: "jjj", K: "ka", L: "lll", M: "mmm", N: "nnn", "Ñ": "ña", O: "o", P: "pa",
    Q: "cu", R: "rrr", S: "sss", T: "ta", U: "u", V: "va", W: "doble u", X: "equis",
    Y: "ye", Z: "zzz"
  };
  var NOMBRE = {
    A: "a", B: "be", C: "ce", D: "de", E: "e", F: "efe", G: "ge", H: "hache", I: "i",
    J: "jota", K: "ka", L: "ele", M: "eme", N: "ene", "Ñ": "eñe", O: "o", P: "pe",
    Q: "cu", R: "erre", S: "ese", T: "te", U: "u", V: "uve", W: "doble u", X: "equis",
    Y: "ye", Z: "zeta"
  };
  function decirLetra(letra, modo) {
    return (modo === "sonido" ? SONIDO : NOMBRE)[letra] || letra.toLowerCase();
  }

  // ------------------------------------------------------------ equipo
  function detectarDispositivo(ua, ancho, alto, puntosTactiles) {
    ua = ua || "";
    var corto = Math.min(ancho, alto);
    // 15/12: una PC es su propio equipo (mouse: otro mapa motor). Se decide por el
    // sistema, no por el tactil: Chrome en Windows puede anunciar puntos tactiles.
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && puntosTactiles > 1)) return "ipad";
    if (!/Android|iPhone|Mobile/.test(ua) && /Windows NT|Macintosh|CrOS|X11/.test(ua)) return "pc";
    if (corto < 600) return "celular";
    return "tablet";
  }

  // --------------------------------------------------------------- cola
  /* La cola sin conexion, igual que la de seguimiento/index.html: en orden,
   * se detiene en el primer fallo, y un registro que falla MAX veces se
   * aparta para no trabar todo lo de atras. `guardar(lista)` persiste.
   * Los ids los pone el equipo (UUID): reenviar no duplica (upsert). */
  var MAX_INTENTOS = 6;
  function Cola(inicial, guardar) {
    this.items = inicial || [];
    this.fallidos = [];
    this.guardar = guardar || function () {};
    this.enviando = false;
  }
  Cola.prototype.poner = function (tabla, fila) {
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (it.t === tabla && it.f.id === fila.id) { it.f = fila; this.guardar(this.items); return; }
    }
    this.items.push({ t: tabla, f: fila });
    this.guardar(this.items);
  };
  /* enviar(tabla, fila) -> Promise que rechaza si falla. */
  Cola.prototype.vaciar = function (enviar) {
    var self = this;
    if (self.enviando || !self.items.length) return Promise.resolve(0);
    self.enviando = true;
    var subidos = 0;
    function uno() {
      if (!self.items.length) return Promise.resolve();
      var it = self.items[0];
      return enviar(it.t, it.f).then(function () {
        self.items.shift(); subidos += 1; self.guardar(self.items); return uno();
      }, function (err) {
        it.intentos = (it.intentos || 0) + 1;
        if (it.intentos >= MAX_INTENTOS) {
          self.fallidos.push({ it: it, error: String(err && err.message || err) });
          self.items.shift(); self.guardar(self.items); return uno();
        }
        self.guardar(self.items);
      });
    }
    return uno().then(function () { self.enviando = false; return subidos; },
                      function () { self.enviando = false; return subidos; });
  };

  function uuid(azar) {
    if (!azar && typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    azar = azar || Math.random;
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = azar() * 16 | 0, v = c === "x" ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  return {
    FILAS: FILAS, CENTRO_X: CENTRO_X, BORDE: BORDE, LETRAS: LETRAS, TOQUE_RAPIDO_MS: TOQUE_RAPIDO_MS,
    filaTecla: filaTecla, xTecla: xTecla, centralidad: centralidad, atraccion: atraccion,
    normalizar: normalizar, objetivo: objetivo, zonaTecla: zonaTecla,
    fmtSecuencia: fmtSecuencia, clavePareja: clavePareja, aIzquierda: aIzquierda,
    consistencia: consistencia, wilson: wilson, sugerirNivel: sugerirNivel,
    CONFUSIONES: CONFUSIONES, distractoraJuego: distractoraJuego,
    decirLetra: decirLetra, detectarDispositivo: detectarDispositivo,
    Cola: Cola, uuid: uuid, MAX_INTENTOS: MAX_INTENTOS
  };
});
