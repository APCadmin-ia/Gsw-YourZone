// Lo ejecuta el propietario EN EL SERVIDOR, una vez (o para cambiar la contraseña). La contraseña no sale de allí.
//   node servidor/configurar-admin.mjs
import { createInterface } from 'node:readline';
import { abrirBase, todoONada } from './base.mjs';
import { cifrarClave, nuevoSecreto } from './seguridad.mjs';

function preguntar(t) {
  return new Promise((ok) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(t, (r) => { rl.close(); process.stdout.write('\n'); ok(r); });
    rl._writeToOutput = (s) => { if (s.includes(t)) process.stdout.write(t); }; // no se ve lo que se escribe
  });
}
const clave = await preguntar('Elige una contraseña de administrador (mínimo 12 letras o números): ');
if (clave.length < 12 || clave.length > 200) { console.error('Tiene que tener entre 12 y 200 caracteres. No se ha cambiado nada.'); process.exit(1); }
if (clave !== await preguntar('Escríbela otra vez: ')) { console.error('No coinciden. No se ha cambiado nada.'); process.exit(1); }
const db = abrirBase(process.env.GSW_BASE || 'gsw.db');
const secreto = nuevoSecreto();
todoONada(db, () => {
  db.prepare('INSERT OR REPLACE INTO admin (id, clave, secreto, ultimo_paso) VALUES (1, ?, ?, 0)').run(cifrarClave(clave), secreto);
  db.exec('DELETE FROM admin_sesiones');
});
console.log('\nHecho. En la aplicación «Google Authenticator» (o «Microsoft Authenticator») de tu móvil elige');
console.log('«Introducir clave de configuración» y escribe:\n');
console.log('  Cuenta: GSW YourZone');
console.log(`  Clave:  ${secreto.match(/.{4}/g).join(' ')}\n`);
console.log('No la guardes en ningún chat.');
