// Lectura y escritura en el almacenamiento del móvil (localStorage) con un valor por defecto.
export const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
export const escribir = (k, v) => localStorage.setItem(k, JSON.stringify(v));
