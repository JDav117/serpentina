/*
 * Crea los datos para entrar al panel de administración.
 * Uso:  node tools/crear-admin.js            → crea contraseña y secreto nuevos
 *       node tools/crear-admin.js SECRETO     → muestra el código de 6 dígitos de ahora (para comparar con tu celular)
 * No guarda nada en archivos: copia lo que muestra a Render y a Google Authenticator.
 */
'use strict';
const crypto = require('crypto');
const { base32Encode, base32Decode, totpAt } = require('../lib/admin.js');

const nowCode = (secret) => totpAt(base32Decode(secret), Math.floor(Date.now() / 30000));

if (process.argv[2]) {
  console.log('\nCódigo de ahora: ' + nowCode(process.argv[2]) + '  (cambia cada 30 segundos)\n');
  process.exit(0);
}

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
let pass = '';
for (let i = 0; i < 20; i++) pass += ABC[crypto.randomInt(ABC.length)];
pass = pass.match(/.{5}/g).join('-');
const secret = base32Encode(crypto.randomBytes(20));

console.log(`
==============================================================
  PANEL DE ADMINISTRACIÓN DE SERPENTINA — datos nuevos
==============================================================

  1) ADMIN_PASSWORD     ${pass}
  2) ADMIN_TOTP_SECRET  ${secret}

  Paso A - Render (dashboard.render.com → serpentina → Environment):
     agrega las dos variables de arriba y guarda (Save changes).

  Paso B - Google Authenticator en tu celular:
     +  →  "Ingresar una clave de configuración"
     Cuenta: Serpentina admin
     Clave:  ${secret.match(/.{4}/g).join(' ')}
     Tipo:   Basada en el tiempo

  Paso C - Comprueba: ahora tu celular debe mostrar  ${nowCode(secret)}
     (si ya cambió, espera al siguiente: cambia cada 30 s)

  Paso D - Entra a https://serpentina.onrender.com/admin

  Guarda la contraseña en un lugar seguro. NO la subas a GitHub
  ni la pongas en el código. Si la pierdes, crea datos nuevos.
==============================================================
`);
