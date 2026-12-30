// Base de datos (SQLite, incluida en Node). Un solo archivo: fácil de copiar y de mudar.
import { DatabaseSync } from 'node:sqlite';

export function abrirBase(ruta = ':memory:') {
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS personas (
      id TEXT PRIMARY KEY, nombre TEXT NOT NULL, tipo TEXT NOT NULL, zona TEXT NOT NULL, relevo TEXT, puesto TEXT NOT NULL DEFAULT '',
      rol TEXT, rol_pedido TEXT, estado TEXT NOT NULL DEFAULT 'pendiente', cambio TEXT, version_ficha INTEGER NOT NULL DEFAULT 1,
      alta INTEGER NOT NULL, ultimo_uso INTEGER, version TEXT, plataforma TEXT, instalada INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sesiones (
      hash TEXT PRIMARY KEY, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, creada INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS codigos (
      hash TEXT PRIMARY KEY, clase TEXT NOT NULL, persona TEXT REFERENCES personas(id) ON DELETE CASCADE,
      nota TEXT NOT NULL DEFAULT '', creado INTEGER NOT NULL, caduca INTEGER NOT NULL, usado INTEGER
    );
    CREATE TABLE IF NOT EXISTS uso_dias (persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, dia TEXT NOT NULL, PRIMARY KEY (persona, dia));
    CREATE TABLE IF NOT EXISTS uso_secciones (dia TEXT NOT NULL, seccion TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (dia, seccion));
    CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), clave TEXT NOT NULL, secreto TEXT NOT NULL, ultimo_paso INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS admin_sesiones (hash TEXT PRIMARY KEY, caduca INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS solicitudes (
      id TEXT PRIMARY KEY, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, tipo TEXT NOT NULL, fecha TEXT NOT NULL,
      estado TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, creada INTEGER NOT NULL,
      resuelta INTEGER, resuelta_por TEXT REFERENCES personas(id) ON DELETE SET NULL, resuelta_rol TEXT
    );
    CREATE INDEX IF NOT EXISTS solicitudes_persona ON solicitudes (persona, fecha);
    CREATE TABLE IF NOT EXISTS turnos (
      id INTEGER PRIMARY KEY AUTOINCREMENT, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, fecha TEXT NOT NULL,
      turno TEXT NOT NULL, zona TEXT NOT NULL, puesto TEXT NOT NULL DEFAULT '', relevo TEXT NOT NULL, estado TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1, creada INTEGER NOT NULL, por TEXT REFERENCES personas(id) ON DELETE SET NULL, por_rol TEXT
    );
    CREATE INDEX IF NOT EXISTS turnos_persona ON turnos (persona, fecha);
    CREATE TABLE IF NOT EXISTS no_disponible (persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, fecha TEXT NOT NULL, PRIMARY KEY (persona, fecha));
    CREATE TABLE IF NOT EXISTS notas (
      id TEXT PRIMARY KEY, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, relevo TEXT NOT NULL, texto TEXT NOT NULL, creada INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sugerencias (
      id TEXT PRIMARY KEY, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, fecha TEXT NOT NULL, categoria TEXT NOT NULL,
      titulo TEXT NOT NULL, situacion TEXT NOT NULL, propuesta TEXT NOT NULL, fotos TEXT NOT NULL, nfotos INTEGER NOT NULL, estado TEXT NOT NULL, creada INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS avisos (
      endpoint TEXT PRIMARY KEY, persona TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
      origen TEXT NOT NULL, creada INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS calendarios (anio INTEGER PRIMARY KEY, datos TEXT NOT NULL, publicado INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS historial (id INTEGER PRIMARY KEY AUTOINCREMENT, fecha INTEGER NOT NULL, accion TEXT NOT NULL, persona TEXT, detalle TEXT NOT NULL DEFAULT '');
  `);
  return db;
}

/** Varias escrituras que se hacen todas o ninguna */
export function todoONada(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
