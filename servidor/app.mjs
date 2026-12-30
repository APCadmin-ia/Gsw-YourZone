// Servidor de GSW YourZone: alta con código, aprobación, uso y panel del administrador.
// Los permisos se deciden SIEMPRE aquí; lo que diga el móvil es solo una petición.
import { ZONAS, ZONAS_ADJUNTO, RELEVOS, esTipo, esZona } from '../js/zonas.js';
import { todoONada } from './base.mjs';
import { crearSolicitudes } from './solicitudes.mjs';
import { crearTurnos } from './turnos.mjs';
import { crearMensajes, MAX_SUG } from './mensajes.mjs';
import { crearAvisos } from './avisos.mjs';
import { crearCalendarios } from './calendarios.mjs';
import { exportar, listaCopias } from './copias.mjs';
import * as S from './seguridad.mjs';

const DIA = 864e5;
export const SECCIONES = ['calendario', 'equipo', 'nomina', 'agente', 'documentacion', 'contactos', 'sugerencias', 'ajustes'];
const MAX_CUERPO = 16 * 1024;
const SESION_ADMIN = 2 * 36e5;

class Fallo extends Error { constructor(estado, mensaje) { super(mensaje); this.estado = estado; } }
const fallo = (e, m) => { throw new Fallo(e, m); };

const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const dia = (t) => new Date(t).toISOString().slice(0, 10);

/** Datos de trabajo válidos, o fallo. El mando solo existe a relevos, y el adjunto solo en sus zonas. */
export function ficha(d) {
  const nombre = texto(d?.nombre, 80), tipo = d?.tipo, zona = d?.zona;
  if (nombre.length < 3 || !esTipo(tipo) || !esZona(zona)) fallo(400, 'Faltan datos o no son válidos');
  const relevo = tipo === 'relevos' ? d.relevo : null;
  if (tipo === 'relevos' && !RELEVOS.includes(relevo)) fallo(400, 'Falta el relevo');
  const rol = d.rol ?? null;
  if (rol !== null && !(tipo === 'relevos' && (rol === 'jefe' || (rol === 'adjunto' && ZONAS_ADJUNTO.includes(zona))))) fallo(400, 'Ese puesto de mando no es posible');
  return { nombre, tipo, zona, relevo, rol, puesto: texto(d.puesto, 60) };
}

export function crearApp({ db, origenes = [], ahora = () => Date.now(), enviar, carpetaCopias = null }) {
  const q = (sql) => db.prepare(sql);
  const anotar = (accion, persona = null, detalle = '') => q('INSERT INTO historial (fecha, accion, persona, detalle) VALUES (?, ?, ?, ?)').run(ahora(), accion, persona, detalle);
  const limiteCodigos = S.limitador(10, 15 * 6e4), limiteAdmin = S.limitador(5, 15 * 6e4), limiteAdminTotal = S.limitador(30, 15 * 6e4);
  const limiteGeneral = S.limitador(300, 6e4);
  const avi = crearAvisos({ db, ahora, fallo, enviar });
  // los avisos se apuntan mientras se atiende y solo salen si todo ha ido bien
  let porAvisar = [];
  const avisar = (personas, titulo, texto) => porAvisar.push([personas, titulo, texto]);
  const cal = crearCalendarios({ db, ahora, fallo, anotar });
  const sol = crearSolicitudes({ db, ahora, fallo, anotar, cal, avisar });
  const tur = crearTurnos({ db, ahora, fallo, anotar, avisar });
  const men = crearMensajes({ db, ahora, fallo, anotar, avisar });

  const persona = (id) => q('SELECT * FROM personas WHERE id = ?').get(id) || fallo(404, 'Esa persona no existe');
  const publica = (p) => ({ id: p.id, estado: p.estado, nombre: p.nombre, tipo: p.tipo, zona: p.zona, relevo: p.relevo, puesto: p.puesto, rol: p.rol, cambioPendiente: !!p.cambio });
  // La llave la crea el móvil y la guarda ANTES de pedir: así no se pierde el acceso si falla la respuesta.
  const exigirLlave = (l) => (typeof l === 'string' && /^[\w-]{43,100}$/.test(l) ? l : fallo(400, 'Formato no válido'));
  const abrirSesion = (id, llave) => q('INSERT OR REPLACE INTO sesiones (hash, persona, creada) VALUES (?, ?, ?)').run(S.huella(llave), id, ahora());
  /** La misma petición repetida: mismo código ya gastado y la misma llave que quedó dada de alta */
  function repetida(codigo, clase, llave) {
    const p = q(`SELECT p.* FROM codigos c JOIN sesiones s ON s.persona = c.persona JOIN personas p ON p.id = c.persona
      WHERE c.hash = ? AND c.clase = ? AND c.usado IS NOT NULL AND s.hash = ?`).get(S.huella(S.normalizarCodigo(codigo)), clase, S.huella(llave));
    return p && p.estado !== 'bloqueada' ? p : null;
  }
  /** Gasta un código de un solo uso. Debe llamarse dentro de todoONada. */
  function gastar(codigo, clase) {
    const h = S.huella(S.normalizarCodigo(codigo));
    const c = q('SELECT * FROM codigos WHERE hash = ? AND clase = ?').get(h, clase);
    if (!c || c.usado || c.caduca < ahora()) fallo(403, 'El código no vale o ha caducado');
    q('UPDATE codigos SET usado = ? WHERE hash = ?').run(ahora(), h);
    return c;
  }
  function nuevoCodigo(clase, { personaId = null, nota = '', dias }) {
    const codigo = S.nuevoCodigo();
    q('INSERT INTO codigos (hash, clase, persona, nota, creado, caduca) VALUES (?, ?, ?, ?, ?, ?)')
      .run(S.huella(S.normalizarCodigo(codigo)), clase, personaId, texto(nota, 60), ahora(), ahora() + dias * DIA);
    return { codigo, caduca: ahora() + dias * DIA };
  }

  // ---------------- Personas
  function alta(cuerpo, ip) {
    if (!limiteCodigos(ip, ahora())) fallo(429, 'Demasiados intentos. Prueba dentro de un rato.');
    const llave = exigirLlave(cuerpo.llave), ya = repetida(cuerpo.codigo, 'invitacion', llave);
    if (ya) return { yo: publica(ya) };
    const f = ficha(cuerpo);
    return todoONada(db, () => {
      const c = gastar(cuerpo.codigo, 'invitacion');
      const id = S.nuevoId();
      q('INSERT INTO personas (id, nombre, tipo, zona, relevo, puesto, rol_pedido, alta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, f.nombre, f.tipo, f.zona, f.relevo, f.puesto, f.rol, ahora());
      q('UPDATE codigos SET persona = ? WHERE hash = ?').run(id, c.hash);
      abrirSesion(id, llave);
      anotar('alta', id);
      return { yo: publica(persona(id)) };
    });
  }
  function recuperar(cuerpo, ip) {
    if (!limiteCodigos(ip, ahora())) fallo(429, 'Demasiados intentos. Prueba dentro de un rato.');
    const llave = exigirLlave(cuerpo.llave), ya = repetida(cuerpo.codigo, 'recuperacion', llave);
    if (ya) return { yo: publica(ya) };
    return todoONada(db, () => {
      const c = gastar(cuerpo.codigo, 'recuperacion');
      const p = persona(c.persona);
      if (p.estado === 'bloqueada') fallo(403, 'Esta cuenta está bloqueada');
      q('DELETE FROM sesiones WHERE persona = ?').run(p.id); // el móvil antiguo deja de valer
      avi.olvidar(p.id);
      anotar('recuperacion', p.id);
      abrirSesion(p.id, llave);
      return { yo: publica(p) };
    });
  }
  /** Cambio de nombre, tipo, zona, relevo o mando. Lo aprueba el administrador; mientras, se pierde el mando. */
  function pedirCambio(p, cuerpo) {
    const f = ficha(cuerpo);
    const igual = f.nombre === p.nombre && f.tipo === p.tipo && f.zona === p.zona && f.relevo === p.relevo && f.rol === (p.estado === 'pendiente' ? p.rol_pedido : p.rol);
    if (p.estado === 'pendiente') {
      q('UPDATE personas SET nombre = ?, tipo = ?, zona = ?, relevo = ?, puesto = ?, rol_pedido = ?, version_ficha = version_ficha + 1 WHERE id = ?').run(f.nombre, f.tipo, f.zona, f.relevo, f.puesto, f.rol, p.id);
    } else if (igual) {
      q('UPDATE personas SET puesto = ?, cambio = NULL, version_ficha = version_ficha + 1 WHERE id = ?').run(f.puesto, p.id);
    } else {
      const pierdeMando = p.rol && (f.rol !== p.rol || f.zona !== p.zona || f.relevo !== p.relevo);
      q('UPDATE personas SET cambio = ?, rol = ?, version_ficha = version_ficha + 1 WHERE id = ?').run(JSON.stringify(f), pierdeMando ? null : p.rol, p.id);
      anotar('pide-cambio', p.id);
    }
    return publica(persona(p.id));
  }
  function uso(p, cuerpo) {
    const hoy = dia(ahora());
    q('UPDATE personas SET ultimo_uso = ?, version = ?, plataforma = ?, instalada = ? WHERE id = ?')
      .run(ahora(), texto(cuerpo.version, 16), texto(cuerpo.plataforma, 16), cuerpo.instalada === true ? 1 : 0, p.id);
    q('INSERT OR IGNORE INTO uso_dias (persona, dia) VALUES (?, ?)').run(p.id, hoy);
    // las secciones se cuentan en total, sin decir de quién son
    for (const s of SECCIONES) {
      const n = Math.min(50, Math.floor(Number(cuerpo.secciones?.[s]) || 0));
      if (n > 0) q('INSERT INTO uso_secciones (dia, seccion, n) VALUES (?, ?, ?) ON CONFLICT (dia, seccion) DO UPDATE SET n = n + excluded.n').run(hoy, s, n);
    }
    return publica(persona(p.id));
  }

  // ---------------- Administrador
  function entrar(cuerpo, ip) {
    if (!limiteAdmin(ip, ahora()) || !limiteAdminTotal('todos', ahora())) fallo(429, 'Demasiados intentos. Espera 15 minutos.');
    const a = q('SELECT * FROM admin WHERE id = 1').get();
    if (!a) fallo(503, 'El administrador aún no está configurado en el servidor');
    const claveBien = S.claveCorrecta(String(cuerpo.clave ?? '').slice(0, 200), a.clave);
    const paso = S.comprobarTotp(a.secreto, cuerpo.codigo, ahora(), a.ultimo_paso);
    if (!claveBien || paso === null) { anotar('admin-fallo'); fallo(403, 'Contraseña o código incorrectos'); }
    q('UPDATE admin SET ultimo_paso = ? WHERE id = 1').run(paso);
    const llave = S.nuevaLlave();
    q('DELETE FROM admin_sesiones WHERE caduca < ?').run(ahora());
    q('INSERT INTO admin_sesiones (hash, caduca) VALUES (?, ?)').run(S.huella(llave), ahora() + SESION_ADMIN);
    anotar('admin-entra');
    return { llave, caduca: ahora() + SESION_ADMIN };
  }
  function resumen() {
    const hace = (d) => dia(ahora() - d * DIA);
    const activos = (d) => q('SELECT COUNT(DISTINCT persona) n FROM uso_dias WHERE dia > ?').get(hace(d)).n;
    return {
      personas: q(`SELECT p.id, p.nombre, p.tipo, p.zona, p.relevo, p.puesto, p.rol, p.rol_pedido AS rolPedido, p.estado, p.cambio, p.version_ficha AS revision, p.alta, p.ultimo_uso AS ultimoUso, p.version, p.plataforma, p.instalada,
        (SELECT COUNT(*) FROM uso_dias u WHERE u.persona = p.id AND u.dia > ?) AS dias30 FROM personas p ORDER BY p.nombre COLLATE NOCASE`).all(hace(30))
        .map((p) => ({ ...p, cambio: p.cambio ? JSON.parse(p.cambio) : null, instalada: !!p.instalada })),
      invitaciones: q("SELECT nota, caduca FROM codigos WHERE clase = 'invitacion' AND usado IS NULL AND caduca > ? ORDER BY creado DESC").all(ahora()),
      activos7: activos(7), activos30: activos(30),
      apuntadas: sol.apuntadas(),
      calendarios: cal.lista(),
      ultimaCopia: carpetaCopias ? listaCopias(carpetaCopias).at(-1)?.slice(4, 14) || null : null,
      sugerencias: men.resumen(),
      totalSugerencias: men.total(),
      secciones: q('SELECT seccion, SUM(n) n FROM uso_secciones WHERE dia > ? GROUP BY seccion ORDER BY n DESC').all(hace(30)),
    };
  }
  function accionPersona(id, accion, cuerpo) {
    return todoONada(db, () => {
      const p = persona(id);
      if ((accion === 'aprobar' || accion === 'rechazar') && cuerpo.revision !== p.version_ficha) fallo(409, 'Sus datos han cambiado. Revísalos otra vez.');
      if (accion === 'aprobar') {
        if (p.cambio) {
          const f = JSON.parse(p.cambio);
          if (f.relevo !== p.relevo || f.tipo !== p.tipo) sol.anularPendientes(id);
          if (p.tipo === 'eventual' && f.tipo !== 'eventual') tur.anularFuturos(id);
          q('UPDATE personas SET nombre = ?, tipo = ?, zona = ?, relevo = ?, puesto = ?, rol = ?, rol_pedido = NULL, cambio = NULL WHERE id = ?').run(f.nombre, f.tipo, f.zona, f.relevo, f.puesto, f.rol, id);
          avisar([id], 'Cambio aprobado', 'Tus datos nuevos ya están aprobados.');
        } else if (p.estado === 'pendiente') {
          q("UPDATE personas SET estado = 'activa', rol = rol_pedido, rol_pedido = NULL WHERE id = ?").run(id);
          avisar([id], 'Alta aprobada', 'Ya puedes usar la app conectada.');
        } else fallo(409, 'No hay nada que aprobar');
      } else if (accion === 'rechazar') {
        if (p.cambio) q('UPDATE personas SET cambio = NULL WHERE id = ?').run(id);
        else if (p.estado === 'pendiente') q('DELETE FROM personas WHERE id = ?').run(id);
        else fallo(409, 'No hay nada que rechazar');
      } else if (accion === 'bloquear') {
        q("UPDATE personas SET estado = 'bloqueada', rol = NULL, cambio = NULL WHERE id = ?").run(id);
        q('DELETE FROM sesiones WHERE persona = ?').run(id);
        q('DELETE FROM codigos WHERE persona = ?').run(id);
        avi.olvidar(id);
      } else if (accion === 'desbloquear') {
        if (p.estado !== 'bloqueada') fallo(409, 'No está bloqueada');
        q("UPDATE personas SET estado = 'activa' WHERE id = ?").run(id); // vuelve sin mando y necesita código de recuperación
      } else if (accion === 'quitar-mando') {
        const cambio = p.cambio ? JSON.stringify({ ...JSON.parse(p.cambio), rol: null }) : null;
        q('UPDATE personas SET rol = NULL, rol_pedido = NULL, cambio = ?, version_ficha = version_ficha + 1 WHERE id = ?').run(cambio, id);
      }
      else if (accion === 'recuperacion') {
        if (p.estado === 'bloqueada') fallo(409, 'Primero hay que desbloquearla');
        q("DELETE FROM codigos WHERE persona = ? AND clase = 'recuperacion'").run(id);
        anotar('codigo-recuperacion', id);
        return nuevoCodigo('recuperacion', { personaId: id, dias: 2 });
      } else if (accion === 'borrar') q('DELETE FROM personas WHERE id = ?').run(id);
      else fallo(404, 'Acción desconocida');
      // tras borrar no se guarda quién era
      anotar(accion, accion === 'borrar' ? null : id);
      return { hecho: true };
    });
  }

  // ---------------- Peticiones
  function quien(llave) {
    const p = llave && q('SELECT p.* FROM sesiones s JOIN personas p ON p.id = s.persona WHERE s.hash = ?').get(S.huella(llave));
    if (!p || p.estado === 'bloqueada') fallo(401, 'Hay que volver a conectar este móvil');
    return p;
  }
  function exigirAdmin(llave) {
    const a = llave && q('SELECT caduca FROM admin_sesiones WHERE hash = ?').get(S.huella(llave));
    if (!a || a.caduca < ahora()) fallo(401, 'La sesión ha caducado');
  }

  function atender(metodo, ruta, llave, cuerpo, ip, origen) {
    if (metodo === 'GET' && ruta === '/v1/salud') return { bien: true };
    if (metodo === 'POST' && ruta === '/v1/alta') return alta(cuerpo, ip);
    if (metodo === 'POST' && ruta === '/v1/recuperar') return recuperar(cuerpo, ip);
    if (metodo === 'GET' && ruta === '/v1/yo') return publica(quien(llave));
    if (metodo === 'POST' && ruta === '/v1/yo/cambios') return pedirCambio(quien(llave), cuerpo);
    if (metodo === 'POST' && ruta === '/v1/uso') return uso(quien(llave), cuerpo);
    if (metodo === 'DELETE' && ruta === '/v1/yo') { const p = quien(llave); q('DELETE FROM personas WHERE id = ?').run(p.id); anotar('se-borra'); return { hecho: true }; }
    if (ruta === '/v1/solicitudes') {
      if (metodo === 'GET') return sol.lista(quien(llave));
      if (metodo === 'POST') return sol.pedir(quien(llave), cuerpo);
    }
    const s = ruta.match(/^\/v1\/solicitudes\/([\w-]{16,40})\/(cancelar|responder)$/);
    if (metodo === 'POST' && s) return s[2] === 'cancelar' ? sol.cancelar(quien(llave), s[1]) : sol.responder(quien(llave), s[1], cuerpo);
    if (ruta === '/v1/turnos') {
      if (metodo === 'GET') return tur.lista(quien(llave));
      if (metodo === 'POST') return tur.asignar(quien(llave), cuerpo);
    }
    if (ruta === '/v1/notas') {
      if (metodo === 'GET') return men.notas(quien(llave));
      if (metodo === 'POST') return men.ponerNota(quien(llave), cuerpo);
    }
    const nb = ruta.match(/^\/v1\/notas\/([\w-]{16,40})\/borrar$/);
    if (metodo === 'POST' && nb) return men.borrarNota(quien(llave), nb[1]);
    if (metodo === 'POST' && ruta === '/v1/sugerencias') return men.sugerencia(quien(llave), cuerpo);
    if (metodo === 'GET' && ruta === '/v1/avisos/clave') { quien(llave); return avi.clave(); }
    if (metodo === 'POST' && ruta === '/v1/avisos') return avi.apuntar(quien(llave), cuerpo, origen);
    if (metodo === 'POST' && ruta === '/v1/avisos/quitar') return avi.quitar(quien(llave), cuerpo);
    if (metodo === 'POST' && ruta === '/v1/avisos/probar') return avi.probar(quien(llave), cuerpo);
    if (metodo === 'POST' && ruta === '/v1/disponibilidad') return tur.disponibilidad(quien(llave), cuerpo);
    const t = ruta.match(/^\/v1\/turnos\/(\d{1,12})\/(quitar|responder)$/);
    if (metodo === 'POST' && t) return t[2] === 'quitar' ? tur.quitar(quien(llave), +t[1]) : tur.responder(quien(llave), +t[1], cuerpo);
    if (metodo === 'POST' && ruta === '/v1/admin/entrar') return entrar(cuerpo, ip);
    if (ruta.startsWith('/v1/admin/')) {
      exigirAdmin(llave);
      if (metodo === 'GET' && ruta === '/v1/admin/resumen') return resumen();
      if (metodo === 'POST' && ruta === '/v1/admin/invitaciones') { anotar('invitacion'); return nuevoCodigo('invitacion', { nota: cuerpo.nota, dias: 14 }); }
      if (metodo === 'POST' && ruta === '/v1/admin/calendarios') return cal.publicar(cuerpo);
      const ca = ruta.match(/^\/v1\/admin\/calendarios\/(\d{4})\/retirar$/);
      if (metodo === 'POST' && ca) return cal.retirar(ca[1]);
      if (metodo === 'POST' && ruta === '/v1/admin/salir') { q('DELETE FROM admin_sesiones WHERE hash = ?').run(S.huella(llave)); return { hecho: true }; }
      const sg = ruta.match(/^\/v1\/admin\/sugerencias\/([\w-]{16,40})$/);
      if (sg) return metodo === 'GET' ? men.fotos(sg[1]) : men.marcar(sg[1], cuerpo);
      const m = ruta.match(/^\/v1\/admin\/personas\/([\w-]{1,40})\/([a-z-]{1,20})$/);
      if (metodo === 'POST' && m) return accionPersona(m[1], m[2], cuerpo);
    }
    return fallo(404, 'No existe');
  }

  /** Borra lo que ya no hace falta guardar */
  function limpiar() {
    sol.limpiar();
    tur.limpiar();
    men.limpiar();
    q('DELETE FROM codigos WHERE caduca < ?').run(ahora() - 7 * DIA);
    q('DELETE FROM uso_dias WHERE dia < ?').run(dia(ahora() - 90 * DIA));
    q('DELETE FROM uso_secciones WHERE dia < ?').run(dia(ahora() - 90 * DIA));
    q('DELETE FROM historial WHERE fecha < ?').run(ahora() - 365 * DIA);
  }

  async function manejar(req, res) {
    const origen = req.headers.origin;
    const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    // la app servida por este mismo servidor (instalación de prueba) siempre puede hablar con él
    // `Sec-Fetch-Site` lo pone el navegador y una web ajena no puede falsearlo; vale aunque el túnel cambie el Host
    const permitido = !!origen && (origenes.includes(origen) || origen === `https://${req.headers.host}` || req.headers['sec-fetch-site'] === 'same-origin');
    if (permitido) cab['Access-Control-Allow-Origin'] = origen;
    const responder = (estado, datos) => { res.writeHead(estado, cab); res.end(datos === undefined ? '' : JSON.stringify(datos)); };
    try {
      if (origen && !permitido) return responder(403, { error: 'Origen no permitido' });
      if (req.method === 'OPTIONS') {
        Object.assign(cab, { 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600' });
        return responder(204);
      }
      // La dirección real solo se cree si la pone el túnel, que entra desde la propia máquina
      const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');
      const ip = (local && req.headers['cf-connecting-ip']) || req.socket.remoteAddress || '?';
      if (!limiteGeneral(ip, ahora())) fallo(429, 'Demasiadas peticiones');
      let cuerpo = {};
      if (req.method === 'POST') {
        if (!String(req.headers['content-type']).startsWith('application/json')) fallo(415, 'Formato no válido');
        // solo las sugerencias llevan fotos, y el tamaño grande se admite únicamente a quien ya está dentro
        let max = MAX_CUERPO;
        if (req.url === '/v1/sugerencias') { quien(/^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1]); max = MAX_SUG; }
        const trozos = [];
        let tam = 0;
        for await (const t of req) { tam += t.length; if (tam > max) fallo(413, 'Demasiado grande'); trozos.push(t); }
        try { cuerpo = JSON.parse(Buffer.concat(trozos).toString('utf8') || '{}'); } catch { fallo(400, 'Formato no válido'); }
        if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) fallo(400, 'Formato no válido');
      }
      const llave = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1];
      const ruta = new URL(req.url, 'http://x').pathname;
      // la copia para bajar es un archivo, no una respuesta normal
      if (req.method === 'GET' && ruta === '/v1/admin/copia') {
        exigirAdmin(llave);
        const archivo = exportar(db);
        anotar('copia-descargada');
        res.writeHead(200, { ...cab, 'Content-Type': 'application/octet-stream' });
        return res.end(archivo);
      }
      // quién firma los avisos: la propia dirección del servidor
      const https = /^https:\/\/[a-z0-9.-]+$/i;
      const firmante = [origen, `https://${req.headers.host}`, 'https://apcadmin-ia.github.io'].find((o) => https.test(o || ''));
      porAvisar = [];
      const resultado = atender(req.method, ruta, llave, cuerpo, ip, firmante);
      for (const a of porAvisar.splice(0)) avi.mandar(...a).catch((e) => console.warn(e.message));
      return responder(200, await resultado);
    } catch (e) {
      if (e instanceof Fallo) return responder(e.estado, { error: e.message });
      console.error(e);
      return responder(500, { error: 'Error del servidor' });
    }
  }
  return { manejar, limpiar, calendarios: cal };
}
