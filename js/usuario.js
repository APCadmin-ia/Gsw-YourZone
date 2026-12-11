// Perfil local del usuario y avisos de uso a la hoja de Google
import { URL_REGISTRO, VERSION } from './config.js';

const K = 'gsw.perfil';
const K_PING = 'gsw.ultimoPing';
const K_COLA = 'gsw.cola';

export function perfil() {
  try { return JSON.parse(localStorage.getItem(K)) || null; } catch { return null; }
}

function nuevoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function guardarPerfil({ nombre, relevo }) {
  const previo = perfil();
  const p = { id: previo?.id || nuevoId(), nombre: nombre.trim(), relevo, alta: previo?.alta || new Date().toISOString() };
  localStorage.setItem(K, JSON.stringify(p));
  if (!previo) localStorage.setItem(K_PING, new Date().toISOString().slice(0, 10));
  enviar(previo ? 'actualizar' : 'registro', p);
  return p;
}

function plataforma() {
  const ua = navigator.userAgent;
  const so = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Otro';
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return `${so}${instalada ? ' (instalada)' : ' (navegador)'}`;
}

/** Envía un evento a la hoja. Si no hay conexión, lo guarda y lo reintenta más tarde. */
export function enviar(tipo, p = perfil(), extra = {}) {
  if (!p) return; // sin URL todavía: se guarda en la cola y se envía cuando se configure
  const cuerpo = { tipo, id: p.id, nombre: p.nombre, relevo: p.relevo, plataforma: plataforma(), version: VERSION, fecha: new Date().toISOString(), ...extra };
  const cola = JSON.parse(localStorage.getItem(K_COLA) || '[]');
  cola.push(cuerpo);
  localStorage.setItem(K_COLA, JSON.stringify(cola.slice(-50)));
  vaciarCola();
}

async function vaciarCola() {
  if (!URL_REGISTRO || !navigator.onLine) return;
  const cola = JSON.parse(localStorage.getItem(K_COLA) || '[]');
  if (!cola.length) return;
  try {
    // text/plain evita la comprobación CORS previa que Apps Script no admite
    await fetch(URL_REGISTRO, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cola) });
    localStorage.setItem(K_COLA, '[]');
  } catch { /* se reintenta en el próximo uso */ }
}

/** Marca el uso del día (como mucho una vez al día) */
export function pingDiario() {
  const p = perfil();
  if (!p) return;
  const hoy = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(K_PING) !== hoy) {
    localStorage.setItem(K_PING, hoy);
    enviar('uso', p);
  } else {
    vaciarCola();
  }
}

window.addEventListener('online', vaciarCola);
