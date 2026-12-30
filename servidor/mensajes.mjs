// Notas entre mandos y sugerencias de mejora (estas llegan al panel del administrador).
import { todoONada } from './base.mjs';

const DIA = 864e5;
export const MAX_NOTA = 300;
export const MAX_SUG = 2.5 * 1024 * 1024; // tamaño máximo de una sugerencia con sus fotos
const CATEGORIAS = ['Seguridad', 'Sostenibilidad', 'Calidad', 'Coste', 'Entrega', 'Moral', 'Otros'];
const ESTADOS = ['revision', 'aprobada', 'rechazada'];
const fotoValida = (f) => typeof f === 'string' && f.length <= 700000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(f);
const corto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const largo = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

export function crearMensajes({ db, ahora, fallo, anotar, avisar }) {
  const q = (sql) => db.prepare(sql);
  const exigirActiva = (p) => { if (p.estado !== 'activa') fallo(403, 'Tu alta aún no está aprobada'); };
  const exigirMando = (p) => { exigirActiva(p); if (!p.rol) fallo(403, 'Solo los mandos pueden hacer esto'); };
  const exigirId = (id) => (typeof id === 'string' && /^[\w-]{16,40}$/.test(id) ? id : fallo(400, 'Formato no válido'));

  // ---------- Notas: las ven todos los mandos del relevo ----------
  function notas(p) {
    exigirMando(p);
    return {
      notas: q(`SELECT n.id, n.texto, n.creada, n.persona, a.nombre AS autor, a.rol, a.zona, n.relevo FROM notas n JOIN personas a ON a.id = n.persona
        WHERE n.relevo = ? AND a.estado = 'activa' ORDER BY n.creada DESC LIMIT 100`).all(p.relevo)
        .map(({ persona, ...n }) => ({ ...n, rol: n.rol || 'adjunto', mia: persona === p.id })),
    };
  }
  function ponerNota(p, c) {
    exigirMando(p);
    const id = exigirId(c.id), texto = largo(c.texto, MAX_NOTA) || fallo(400, 'La nota está vacía');
    const ya = q('SELECT persona FROM notas WHERE id = ?').get(id);
    if (ya) return ya.persona === p.id ? { hecho: true } : fallo(409, 'Esa nota ya existe');
    if (q('SELECT COUNT(*) n FROM notas WHERE persona = ? AND creada > ?').get(p.id, ahora() - DIA).n >= 50) fallo(429, 'Demasiadas notas hoy');
    q('INSERT INTO notas (id, persona, relevo, texto, creada) VALUES (?, ?, ?, ?, ?)').run(id, p.id, p.relevo, texto, ahora());
    avisar(q("SELECT id FROM personas WHERE estado = 'activa' AND rol IS NOT NULL AND relevo = ? AND id != ?").all(p.relevo, p.id).map((x) => x.id), 'Nota del equipo', `${p.nombre}: ${texto.slice(0, 120)}`);
    return { hecho: true };
  }
  function borrarNota(p, id) {
    exigirMando(p);
    q('DELETE FROM notas WHERE id = ? AND persona = ?').run(id, p.id);
    return { hecho: true };
  }

  // ---------- Sugerencias: mismo formato de respuesta que ya entiende la app ----------
  function sugerencia(p, c) {
    if (c.tipo === 'estado_sugerencias') {
      const ids = (Array.isArray(c.consultas) ? c.consultas : []).slice(0, 100).map((x) => String(x?.id));
      return { ok: true, estados: ids.map((id) => q('SELECT id, estado FROM sugerencias WHERE id = ? AND persona = ?').get(id, p.id)).filter(Boolean) };
    }
    exigirActiva(p);
    const id = exigirId(c.id);
    const s = {
      categoria: CATEGORIAS.includes(c.categoria) ? c.categoria : '', titulo: corto(c.titulo, 100),
      situacion: largo(c.situacion, 2000), propuesta: largo(c.propuesta, 2000),
      fotos: Array.isArray(c.fotos) ? c.fotos : [],
    };
    if (!s.categoria || !s.titulo || !s.situacion || !s.propuesta || s.fotos.length > 3 || !s.fotos.every(fotoValida)) return { ok: false, definitivo: true, error: 'Faltan datos o alguna foto no vale' };
    const fecha = corto(c.fecha, 40);
    return todoONada(db, () => {
      const ya = q('SELECT persona, fecha, estado FROM sugerencias WHERE id = ?').get(id);
      if (ya) {
        if (ya.persona === p.id && ya.fecha === fecha) return { ok: true, id, estado: ya.estado };
        return { ok: false, definitivo: true, conflicto: true, error: 'Ya había llegado una versión anterior' };
      }
      // el tope total no se arregla esperando: se contesta como rechazo para que la app lo diga
      if (q('SELECT COUNT(*) n FROM sugerencias WHERE persona = ?').get(p.id).n >= 100) return { ok: false, definitivo: true, error: 'Has llegado al máximo de sugerencias' };
      if (q('SELECT COUNT(*) n FROM sugerencias WHERE persona = ? AND creada > ?').get(p.id, ahora() - DIA).n >= 10) fallo(429, 'Has enviado muchas sugerencias: prueba otro día');
      q(`INSERT INTO sugerencias (id, persona, fecha, categoria, titulo, situacion, propuesta, fotos, nfotos, estado, creada) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'revision', ?)`)
        .run(id, p.id, fecha, s.categoria, s.titulo, s.situacion, s.propuesta, JSON.stringify(s.fotos), s.fotos.length, ahora());
      anotar('sugerencia', p.id);
      return { ok: true, id, estado: 'revision' };
    });
  }

  // ---------- Panel ----------
  const resumen = () => q(`SELECT s.id, s.categoria, s.titulo, s.situacion, s.propuesta, s.nfotos, s.estado, s.creada, a.nombre, a.zona, a.relevo
    FROM sugerencias s JOIN personas a ON a.id = s.persona ORDER BY s.estado = 'revision' DESC, CASE WHEN s.estado = 'revision' THEN s.creada END, s.creada DESC LIMIT 100`).all();
  const total = () => q('SELECT COUNT(*) n FROM sugerencias').get().n;
  const fotos = (id) => ({ fotos: JSON.parse(q('SELECT fotos FROM sugerencias WHERE id = ?').get(id)?.fotos || '[]') });
  function marcar(id, c) {
    if (!ESTADOS.includes(c.estado)) fallo(400, 'Formato no válido');
    const s = q('SELECT persona, titulo, estado FROM sugerencias WHERE id = ?').get(id) || fallo(404, 'Esa sugerencia no existe');
    q('UPDATE sugerencias SET estado = ? WHERE id = ?').run(c.estado, id);
    if (c.estado !== s.estado && c.estado !== 'revision') avisar([s.persona], `Sugerencia ${c.estado}`, s.titulo);
    return { hecho: true };
  }

  const limpiar = () => q('DELETE FROM notas WHERE creada < ?').run(ahora() - 90 * DIA);

  return { notas, ponerNota, borrarNota, sugerencia, resumen, total, fotos, marcar, limpiar };
}
