// Campos de los datos de nómina (puesto, escalón, categoría de quinquenios, antigüedad y puntos TPP).
// Se usan en el registro, en «Cambiar de puesto o zona» y en Ajustes → Mis datos de nómina.
// Al elegir el puesto de la lista, el escalón y la categoría se rellenan solos (se pueden corregir a mano).
import * as X from './economico.js';
import * as D from './datos.js';
import * as PU from './puestos.js';
import * as NP from './nomina-pdf.js';
import { h, esc, toast, ICO } from './ui.js';

const OTRO = '__otro';
const num = (n) => String(n).replace('.', ',');

/**
 * opciones: { tipo, zona, base, mostrarAnt, mostrarDesde, desde }
 * Devuelve { el, setZona, setTipo, leer }.  leer() → { puestoNombre, entrada | null, irpf | null }
 * sinDatos: aún no hay datos guardados (los de la nómina valen entonces desde que empiezan las tablas)
 */
export function camposEconomicos({ tipo, zona, base = {}, mostrarAnt = true, mostrarDesde = false, desde = '2026-01', puestoTexto = '', sinDatos = false }) {
  const datos = X.datosEconomicos();
  const t = datos.tablas[datos.tablas.length - 1];
  const grupos = [...new Set(t.quinquenios.map((x) => x.grupo))];
  const a0 = new Date().getFullYear();
  const meses = (() => { const out = []; for (let a = 2026; a <= Math.max(...D.ANIOS, a0); a++) for (let m = 0; m < 12; m++) out.push(X.ymDe(a, m)); return out; })();
  const el = h(`<div class="campos-eco">
    <label class="boton pequeno subir">${ICO.subir} Rellenar con mi nómina (PDF)<input type="file" class="solo-lectores" data-c="pdf" accept="application/pdf,.pdf" aria-label="Rellenar con mi nómina en PDF"></label>
    <p class="ayuda" data-c="leida">Se lee en tu móvil, no se envía ni se guarda. O rellénalo a mano.</p>
    <label><span class="etiqueta-mini">Puesto</span><select class="campo" data-c="puesto"></select></label>
    <label data-c="otro-fila" hidden><span class="etiqueta-mini">Nombre de tu puesto</span><input class="campo" data-c="otro" maxlength="60" placeholder="Ej.: primer hornero"></label>
    <div class="dos-campos">
      <label><span class="etiqueta-mini">Escalón</span><select class="campo" data-c="esc"><option value="">—</option>${t.escalones.map((x) => `<option value="${x.escalon}">${x.escalon}</option>`).join('')}</select></label>
      <label><span class="etiqueta-mini">Puntos TPP</span><select class="campo" data-c="tpp"><option value="0">Ninguno / no sé</option>${(t.tpp || []).map((x) => `<option value="${x.puntos}">${num(x.puntos)}</option>`).join('')}</select></label>
    </div>
    <label><span class="etiqueta-mini">Categoría de tus quinquenios</span><select class="campo" data-c="cat"><option value="">Sin antigüedad / no lo sé</option>
      ${grupos.map((g) => `<optgroup label="${esc(g)}">${t.quinquenios.filter((x) => x.grupo === g).map((x) => `<option>${esc(x.categoria)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    ${mostrarAnt ? `<label><span class="etiqueta-mini">Fecha de antigüedad en la empresa</span><input type="date" class="campo" data-c="ant" min="1960-01-01" max="2030-12-31"></label>` : ''}
    ${mostrarDesde ? `<label><span class="etiqueta-mini">Valen desde</span><select class="campo" data-c="desde">${meses.map((ym) => `<option value="${ym}">${esc(X.nombreMes(ym))}</option>`).join('')}</select></label>` : ''}
    <p class="ayuda" data-c="nota"></p>
  </div>`);
  const q = (c) => el.querySelector(`[data-c="${c}"]`);
  let zonaAct = zona, tipoAct = tipo;

  const pintarPuestos = (seleccion) => {
    const lista = PU.puestosDeZona(zonaAct);
    q('puesto').innerHTML = `<option value="">Elige tu puesto…</option>${lista.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}</option>`).join('')}<option value="${OTRO}">Otro puesto (no sale en la lista)</option>`;
    q('puesto').value = seleccion ?? '';
    if (q('puesto').value !== (seleccion ?? '')) q('puesto').value = '';
    q('otro-fila').hidden = q('puesto').value !== OTRO;
  };
  const nota = () => {
    const p = PU.puestoPorId(q('puesto').value);
    const partes = [];
    if (tipoAct === 'eventual') partes.push('Como eventual, tu escalón depende de tu antigüedad en la empresa: ponlo como aparece en tu nómina.');
    else if (p) partes.push(`Según el convenio, tu puesto es de nivel ${p.nivel}${p.revisar ? ' y la categoría de quinquenios es una propuesta: compárala con tu nómina' : ''}.`);
    else partes.push('Se rellenan solos al elegir tu puesto. Si no sale el tuyo, elige «Otro puesto» y ponlos tal como aparecen en tu nómina.');
    q('nota').textContent = partes.join(' ');
  };
  // Se recuerda qué valores se rellenaron solos, para no pisar lo que la persona escribió a mano
  let escAuto = false, catAuto = false;
  const aplicarPuesto = () => {
    const v = q('puesto').value;
    q('otro-fila').hidden = v !== OTRO;
    const p = PU.puestoPorId(v);
    if (p) {
      if (tipoAct !== 'eventual') { q('esc').value = String(p.nivel); escAuto = true; }
      q('cat').value = p.categoria; catAuto = true;
    }
    nota();
  };
  q('puesto').onchange = aplicarPuesto;
  q('esc').addEventListener('change', () => { escAuto = false; });
  q('cat').addEventListener('change', () => { catAuto = false; });

  // Valores iniciales
  const enLista = base.puestoId && PU.puestoPorId(base.puestoId);
  pintarPuestos(enLista ? base.puestoId : (puestoTexto && !base.puestoId ? OTRO : (base.puestoId ? OTRO : '')));
  if (q('puesto').value === OTRO) q('otro').value = puestoTexto || '';
  if (base.escalon) q('esc').value = String(base.escalon);
  escAuto = false; catAuto = false;
  if (base.categoria) q('cat').value = base.categoria;
  if (base.tpp) q('tpp').value = String(base.tpp);
  if (mostrarAnt && base.antiguedad) q('ant').value = base.antiguedad;
  if (mostrarDesde) q('desde').value = meses.includes(desde) ? desde : meses[0];
  nota();

  // Rellenar los campos con una nómina en PDF (nada se guarda hasta que la persona pulse «Guardar»)
  let irpfLeido = null, antLeida = '', ymNomina = '', tppCopiado = null;
  const poner = (c, v) => { const sel = q(c); if (!sel || v === null || v === undefined || v === '') return; const antes = sel.value; sel.value = String(v); if (sel.tagName === 'SELECT' && sel.value !== String(v)) sel.value = antes; };
  q('pdf').onchange = async () => {
    const archivo = q('pdf').files && q('pdf').files[0];
    q('pdf').value = '';
    if (!archivo) return;
    toast('Leyendo la nómina…');
    try {
      const a = NP.analizarTexto(await NP.textoDePDF(archivo));
      if (!a.ym || !a.escalon) { toast('No he podido leer esta nómina. Prueba con el PDF original, no con una foto.'); return; }
      const p = NP.comprobar(a, datos).propuesta;
      // con datos ya guardados, una nómina anterior a las tablas no debe pisar los actuales
      if (mostrarDesde && !sinDatos && a.ym < datos.tablas[0].desde) { toast(`Esa nómina es de ${X.nombreMes(a.ym)}, anterior a las tablas: no cambio tus datos. Súbela en Documentación para guardarla.`); return; }
      poner('esc', p.escalon); poner('cat', p.categoria); poner('ant', p.antiguedad); poner('tpp', p.tpp);
      escAuto = false; catAuto = false;
      ymNomina = a.ym;
      // nómina normal sin plus tóxico: no se arrastran los puntos del puesto anterior (se avisa para revisarlo)
      const sinTpp = !!(a.sueldo && !a.tpp && !a.hayBaja && +q('tpp').value > 0);
      if (sinTpp) q('tpp').value = '0';
      // la paga extra no trae el plus tóxico: valen los puntos que había ese mes, marcados como copiados
      tppCopiado = null;
      if (!a.tpp && !a.sueldo) {
        const previo = X.vigente(X.usuario().params, a.ym);
        if (previo) q('tpp').value = String(previo.tpp);
        if (!X.usuario().params.some((x) => x.desde === a.ym && !x.tppHeredado)) tppCopiado = +q('tpp').value || 0;
      }
      antLeida = p.antiguedad || ''; // aunque el campo no se vea en esta pantalla
      const inicio = datos.tablas[0].desde;
      if (mostrarDesde) poner('desde', sinDatos ? inicio : a.ym); // sin datos previos valen desde que empiezan las tablas, aunque la nómina sea anterior
      irpfLeido = p.irpfPct !== null ? { desde: a.ym, pct: p.irpfPct, origen: 'nomina' } : null;
      q('leida').textContent = `Rellenado con tu nómina de ${X.nombreMes(a.ym)}${irpfLeido ? ` (IRPF ${num(irpfLeido.pct)} %)` : ''}. Revísalo y guarda.${sinTpp ? ' Esta nómina no lleva plus tóxico: he dejado los puntos TPP en «Ninguno».' : ''}`;
    } catch { toast('No he podido abrir ese archivo. Tiene que ser el PDF de tu nómina.'); }
  };

  return {
    el,
    /** Al cambiar de zona se conserva el puesto anterior como texto (si ya no está en la lista), con sus datos */
    setZona(z) {
      const actual = q('puesto').value, previo = PU.puestoPorId(actual);
      const nombre = previo ? previo.nombre : actual === OTRO ? q('otro').value : '';
      zonaAct = z;
      if (previo && previo.zona === z) { pintarPuestos(actual); nota(); return; }
      pintarPuestos(actual ? OTRO : '');
      if (actual) q('otro').value = nombre;
      nota();
    },
    setTipo(tp) {
      tipoAct = tp;
      const p = PU.puestoPorId(q('puesto').value);
      if (tp === 'eventual') { if (escAuto) { q('esc').value = ''; escAuto = false; } }
      else if (p && (escAuto || !q('esc').value)) { q('esc').value = String(p.nivel); escAuto = true; }
      nota();
    },
    /** Lee y comprueba lo escrito. entrada = null si no hay escalón (no se guardan datos de nómina) */
    leer() {
      const v = q('puesto').value, p = PU.puestoPorId(v);
      const puestoNombre = p ? p.nombre : v === OTRO ? q('otro').value.trim() : '';
      const escalon = +q('esc').value || null;
      const entrada = escalon ? {
        desde: mostrarDesde ? q('desde').value : desde,
        escalon, categoria: q('cat').value, antiguedad: mostrarAnt ? q('ant').value : (base.antiguedad || antLeida),
        tpp: +q('tpp').value || 0, puestoId: p ? p.id : '',
        ...(tppCopiado !== null && (+q('tpp').value || 0) === tppCopiado ? { tppHeredado: true } : {}),
      } : null;
      const avisos = [];
      if (entrada && entrada.categoria && !entrada.antiguedad) avisos.push('Pon la fecha de antigüedad para contar los quinquenios.');
      // lo leído de una nómina queda además anotado en su mes: subir después una anterior no lo cambia
      const delMes = entrada && ymNomina && ymNomina > entrada.desde ? { ...entrada, desde: ymNomina } : null;
      return { puestoNombre, entrada, delMes, irpf: irpfLeido, avisos };
    },
  };
}
