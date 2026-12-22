// Lista cerrada de puestos por zona (data/puestos.json). Cada puesto lleva su nivel salarial (= escalón) y la categoría
// de quinquenios que le corresponde según la clasificación profesional del convenio (disposición novena).
let LISTA = [];
export async function cargarPuestos(cargador = () => fetch('data/puestos.json').then((r) => { if (!r.ok) throw new Error('No se pudo cargar la lista de puestos'); return r.json(); })) {
  const d = await cargador();
  if (!d || d.formato !== 'puestos' || !Array.isArray(d.puestos)) throw new Error('Lista de puestos incorrecta');
  LISTA = d.puestos;
  return d;
}
export const todosPuestos = () => LISTA;
export const puestosDeZona = (zona) => LISTA.filter((p) => p.zona === zona);
export const puestoPorId = (id) => LISTA.find((p) => p.id === id) || null;

/** Comprueba la lista contra las tablas económicas: ids únicos, niveles y categorías que existen */
export function validarPuestos(d, economico, zonas) {
  const e = [], ids = new Set();
  const t = economico.tablas[economico.tablas.length - 1];
  for (const p of d.puestos || []) {
    if (!p.id || ids.has(p.id)) e.push(`id repetido o vacío: ${p.id}`);
    ids.add(p.id);
    if (!zonas.includes(p.zona)) e.push(`${p.nombre}: zona desconocida (${p.zona})`);
    if (!t.escalones.some((x) => x.escalon === p.nivel)) e.push(`${p.nombre}: el nivel ${p.nivel} no está en la tabla salarial`);
    if (!t.quinquenios.some((x) => x.categoria === p.categoria)) e.push(`${p.nombre}: la categoría «${p.categoria}» no está en la tabla de quinquenios`);
  }
  return e;
}
