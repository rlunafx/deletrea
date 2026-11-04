/* Terma en el Echo Show 5 (navegador Silk): reloj, botones e historial.
 *
 * Igual que el Fire TV y el celular: lee dm_estado (lo publica servicio.py en la
 * laptop) y deja órdenes en dm_ordenes. REST directo a Supabase.
 * Tocar el reloj = actualizar ya. Mantener apretado "Últimos usos" 3 s = cerrar sesión.
 */
(function () {
  'use strict';

  var URL_SB = 'https://vwpovgvlxnuftyrjwpem.supabase.co';
  // La clave anon es pública: lo que protege los datos es la sesión + RLS.
  var ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3cG92Z3Z' +
    'seG51ZnR5cmp3cGVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY0NjM5OTMsImV4cCI6MjEwMjAzOTk' +
    '5M30.Xtu3qaRYMAxNChRn8ddU-uFgKA-4xOqafl8L7NPCXfQ';
  var CADA_MS = 4000, CENTRAL_VIVA = 50, CLAVE_SESION = 'casa_echo_sesion';
  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var TIPOS = { automatico: 'se apagó sola', a_mano: 'apagada a mano', desconocido: 'fin aproximado' };

  var sesion = null, terma = null, timer = null, fin = null, inicio = null, ordenT = null;
  var usosLeidos = 0, prendidaAntes = null;

  function $(id) { return document.getElementById(id); }
  function guardar(c, v) { try { localStorage.setItem(c, JSON.stringify(v)); } catch (e) { /* nada */ } }
  function leer(c) { try { return JSON.parse(localStorage.getItem(c)); } catch (e) { return null; } }
  function borrar(c) { try { localStorage.removeItem(c); } catch (e) { /* nada */ } }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }

  // El lienzo mide 960×480 y se escala a la pantalla (sirve también en otros tamaños).
  function escalar() {
    var s = Math.min(window.innerWidth / 960, window.innerHeight / 480);
    var l = $('lienzo');
    l.style.transform = 'scale(' + s + ')';
    l.style.left = ((window.innerWidth - 960 * s) / 2) + 'px';
    l.style.top = ((window.innerHeight - 480 * s) / 2) + 'px';
  }
  window.addEventListener('resize', escalar);
  escalar();

  // --- horas (Lima, UTC-5) ---------------------------------------------------------
  function lima(t) { return new Date(t - 5 * 3600 * 1000); }
  function hora(t) { var d = lima(t), m = d.getUTCMinutes(); return d.getUTCHours() + ':' + (m < 10 ? '0' : '') + m; }
  function dia(t) { var d = lima(t); return d.getUTCFullYear() * 400 + d.getUTCMonth() * 32 + d.getUTCDate(); }
  function cuando(t) {
    var h = Date.now();
    if (dia(t) === dia(h)) return 'Hoy';
    if (dia(t) === dia(h - 864e5)) return 'Ayer';
    var d = lima(t);
    return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate();
  }
  function mmss(s) {
    s = Math.max(0, Math.floor(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    function dos(n) { return (n < 10 ? '0' : '') + n; }
    return h ? h + ':' + dos(m) + ':' + dos(x) : dos(m) + ':' + dos(x);
  }

  // --- Supabase --------------------------------------------------------------------
  function pedir(ruta, op) {
    op = op || {};
    var h = { apikey: ANON, 'Content-Type': 'application/json' };
    if (op.token) h.Authorization = 'Bearer ' + op.token;
    if (op.prefer) h.Prefer = op.prefer;
    return fetch(URL_SB + ruta, {
      method: op.cuerpo ? 'POST' : 'GET', headers: h,
      body: op.cuerpo ? JSON.stringify(op.cuerpo) : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = {};
        try { j = t ? JSON.parse(t) : {}; } catch (e) { /* vacío */ }
        if (!r.ok) {
          var e = new Error(j.error_description || j.msg || j.message || ('HTTP ' + r.status));
          e.estado = r.status;
          throw e;
        }
        return j;
      });
    });
  }
  function tomarSesion(j) {
    sesion = { access: j.access_token, refresh: j.refresh_token, vence: Date.now() + (j.expires_in - 60) * 1000 };
    guardar(CLAVE_SESION, { refresh: sesion.refresh });
  }
  function token() {
    if (sesion && sesion.access && Date.now() < sesion.vence) return Promise.resolve(sesion.access);
    var g = sesion || leer(CLAVE_SESION);
    if (!g || !g.refresh) return Promise.reject(Object.assign(new Error('sin sesión'), { estado: 401 }));
    return pedir('/auth/v1/token?grant_type=refresh_token', { cuerpo: { refresh_token: g.refresh } })
      .then(function (j) { tomarSesion(j); return sesion.access; });
  }
  function rest(ruta, op) {
    return token().then(function (tk) { op = op || {}; op.token = tk; return pedir('/rest/v1/' + ruta, op); });
  }

  // --- pintar ------------------------------------------------------------------------
  function pintar() {
    var ahora = Date.now(), est = $('estado'), reloj = $('reloj'), apagada = $('apagada'), barra = $('barra-caja');
    var punto = $('central');
    if (!terma) { est.textContent = 'Buscando la laptop…'; return; }
    var d = terma.datos, viva = (ahora - terma.cuando) / 1000 <= CENTRAL_VIVA;
    punto.className = 'punto ' + (viva ? 'bien' : 'mal');
    if (!viva || d.error) {
      reloj.hidden = barra.hidden = apagada.hidden = true;
      est.innerHTML = '<span style="color:var(--rojo)">' +
        (d.error ? 'La laptop no encuentra el enchufe' : 'La laptop no responde desde las ' + hora(terma.cuando)) + '</span>';
      $('detalle').textContent = 'Mientras tanto: "Alexa, prende la terma".';
      return;
    }
    if (d.prendida) {
      var f = d.fin ? Date.parse(d.fin) : null;
      // El enchufe cuenta en saltos de 30 s: solo se corrige si se aleja más que eso.
      if (!(f && fin && Math.abs(f - fin) <= 35000)) fin = f;
      inicio = d.inicio ? Date.parse(d.inicio) : (inicio || ahora);
      reloj.hidden = barra.hidden = false;
      apagada.hidden = true;
      if (fin) {
        var falta = (fin - ahora) / 1000, total = (fin - inicio) / 1000;
        reloj.textContent = mmss(falta);
        $('barra').style.width = (total > 0 ? Math.min(100, 100 * (1 - falta / total)) : 0) + '%';
        est.innerHTML = '<b>Prendida</b> · se apaga a las ' + hora(fin);
      } else {
        reloj.textContent = mmss((ahora - inicio) / 1000);
        $('barra').style.width = '0';
        est.innerHTML = '<b style="color:var(--rojo)">Prendida sin límite</b> · elige un tiempo';
      }
      $('detalle').textContent = (d.watts ? Math.round(d.watts) + ' W' : 'midiendo…') + ' · ' + Math.round(d.voltios) + ' V';
      $('apagar').className = 'activo';
    } else {
      fin = inicio = null;
      reloj.hidden = barra.hidden = true;
      apagada.hidden = false;
      est.textContent = 'Terma';
      $('detalle').textContent = Math.round(d.voltios || 0) + ' V en el enchufe';
      $('apagar').className = '';
    }
    if (ordenT) est.textContent = 'Orden enviada · esperando a la laptop…';
    if (prendidaAntes !== null && prendidaAntes !== !!d.prendida) setTimeout(leerUsos, 20000);
    prendidaAntes = !!d.prendida;
  }

  function leerUsos() {
    usosLeidos = Date.now();
    var d = lima(Date.now());
    var mes = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 5)).toISOString();
    var cols = 'select=inicio,fin,minutos,fin_tipo,wh&order=inicio.desc';
    return Promise.all([
      rest('dm_terma_usos?' + cols + '&limit=4'),
      rest('dm_terma_usos?' + cols + '&limit=300&inicio=gte.' + encodeURIComponent(mes))
    ]).then(function (r) {
      var ult = r[0], delMes = r[1];
      $('usos').innerHTML = ult.length ? ult.map(function (f) {
        var i = Date.parse(f.inicio);
        return '<div class="uso"><div class="l1"><b>' + cuando(i) + '</b> ' + hora(i) + ' → ' +
          (f.fin ? hora(Date.parse(f.fin)) : 'en curso') + '</div>' +
          (f.fin ? '<div class="l2">' + Math.round(f.minutos) + ' min · ' + (TIPOS[f.fin_tipo] || '') + '</div>' : '') + '</div>';
      }).join('') : '<div class="tenue">Todavía no hay usos.</div>';
      var h = delMes.reduce(function (s, f) { return s + (f.minutos || 0); }, 0) / 60;
      var kwh = delMes.reduce(function (s, f) { return s + (f.wh || 0); }, 0) / 1000;
      $('mes').textContent = 'Este mes: ' + delMes.length + ' veces · ' + h.toFixed(1) + ' h · ' + kwh.toFixed(1) + ' kWh';
    }).catch(function () { /* se reintenta */ });
  }

  // --- ciclo -------------------------------------------------------------------------
  function actualizar() {
    clearTimeout(timer);
    timer = setTimeout(actualizar, CADA_MS);
    return rest('dm_estado?clave=eq.terma&select=datos,actualizado_en').then(function (f) {
      terma = f[0] ? { datos: f[0].datos, cuando: Date.parse(f[0].actualizado_en) } : null;
      mostrar('tablero');
      if (!ordenT) return;
      return rest('dm_ordenes?id=eq.' + ordenT.id + '&select=estado,resultado').then(function (o) {
        o = o[0];
        if (!o) return;
        if (o.estado === 'error' || o.estado === 'vencida') { aviso('No se pudo: ' + (o.resultado || o.estado)); ordenT = null; }
        else if (o.estado === 'hecha' && terma && Date.parse(terma.datos.leido_en) > ordenT.t) ordenT = null;
      });
    }).then(function () {
      pintar();
      if (Date.now() - usosLeidos > 60000) leerUsos();
    }).catch(function (e) {
      if (e.estado === 401 || e.estado === 400 || e.estado === 403) { sesion = null; borrar(CLAVE_SESION); pedirEntrada(); return; }
      $('central').className = 'punto mal';
      $('estado').textContent = 'Sin internet';
    });
  }

  function accion(minutos) {
    if (!minutos && !(terma && terma.datos.prendida)) return;
    var id = uuid();
    rest('dm_ordenes', { cuerpo: { id: id, tipo: minutos ? 'terma_prender' : 'terma_apagar', params: minutos ? { minutos: minutos } : {} },
                         prefer: 'return=minimal' }).then(function () {
      ordenT = { id: id, t: Date.now() };
      fin = null;
      pintar();
      setTimeout(actualizar, 2000);
    }).catch(function (e) { aviso('No se pudo: ' + e.message); });
  }

  function mostrar(cual) {
    $('tablero').hidden = cual !== 'tablero';
    $('entrar').hidden = cual !== 'entrar';
  }
  function aviso(t) {
    var a = $('aviso');
    a.textContent = t;
    a.hidden = false;
    clearTimeout(aviso.t);
    aviso.t = setTimeout(function () { a.hidden = true; }, 3500);
  }
  function pedirEntrada(msg) {
    clearTimeout(timer);
    mostrar('entrar');
    $('error-entrar').textContent = msg || '';
  }

  $('form-entrar').addEventListener('submit', function (ev) {
    ev.preventDefault();
    $('error-entrar').textContent = 'Entrando…';
    pedir('/auth/v1/token?grant_type=password', { cuerpo: { email: $('correo').value.trim(), password: $('clave').value } })
      .then(function (j) {
        tomarSesion(j);
        $('clave').value = '';
        $('error-entrar').textContent = '';
        usosLeidos = 0;
        return actualizar();
      }).catch(function (e) {
        $('error-entrar').textContent = e.estado === 400 ? 'Correo o contraseña incorrectos.' : 'Sin conexión: ' + e.message;
      });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.min'), function (b) {
    b.addEventListener('click', function () { accion(+b.getAttribute('data-min')); });
  });
  $('apagar').addEventListener('click', function () { accion(0); });
  $('reloj').addEventListener('click', function () { usosLeidos = 0; actualizar(); });

  // Cerrar sesión: mantener apretado el título "Últimos usos" 3 segundos.
  var apretado = null;
  var tit = document.querySelector('#der .titulo');
  tit.addEventListener('touchstart', function () {
    apretado = setTimeout(function () { sesion = null; borrar(CLAVE_SESION); pedirEntrada('Sesión cerrada.'); }, 3000);
  });
  tit.addEventListener('touchend', function () { clearTimeout(apretado); });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && $('entrar').hidden) actualizar();
  });
  setInterval(function () { if (terma && terma.datos.prendida) pintar(); }, 1000);

  if (leer(CLAVE_SESION)) actualizar();
  else pedirEntrada();
})();
