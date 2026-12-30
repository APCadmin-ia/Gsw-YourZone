// Copias de seguridad de los datos.
// En el servidor se guarda una al día (las 14 últimas). Desde el panel se puede bajar otra, sin las claves.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const NOMBRE = /^gsw-\d{4}-\d{2}-\d{2}\.db$/;
const MAXIMO = 14;
const volcar = (db, destino) => db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);

export const listaCopias = (carpeta) => (existsSync(carpeta) ? readdirSync(carpeta).filter((f) => NOMBRE.test(f)).sort() : []);

/** Copia del día, si todavía no está hecha */
export function copiaDiaria(db, carpeta, ahora = Date.now()) {
  mkdirSync(carpeta, { recursive: true, mode: 0o700 });
  const final = join(carpeta, `gsw-${new Date(ahora).toISOString().slice(0, 10)}.db`);
  if (!existsSync(final)) {
    const a_medias = `${final}.tmp`;
    rmSync(a_medias, { force: true });
    volcar(db, a_medias);
    chmodSync(a_medias, 0o600);
    renameSync(a_medias, final); // o está entera o no está
  }
  for (const f of listaCopias(carpeta).slice(0, -MAXIMO)) rmSync(join(carpeta, f), { force: true });
  return final;
}

/** Los datos para bajar al móvil u ordenador: sin contraseña del panel, códigos ni claves del servidor */
export function exportar(db) {
  const carpeta = mkdtempSync(join(tmpdir(), 'gsw-copia-'));
  const archivo = join(carpeta, 'gsw.db');
  try {
    volcar(db, archivo);
    const copia = new DatabaseSync(archivo);
    // el último VACUUM evita que lo borrado siga escrito dentro del archivo
    copia.exec('PRAGMA journal_mode = DELETE; DELETE FROM admin; DELETE FROM admin_sesiones; DELETE FROM sesiones; DELETE FROM codigos; DELETE FROM ajustes; DELETE FROM avisos; VACUUM;');
    copia.close();
    return readFileSync(archivo);
  } finally { rmSync(carpeta, { recursive: true, force: true }); }
}
