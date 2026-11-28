# 🐍 Serpentina: la culebrita de papel

Juego de la culebrita en un mundo enorme (320×320 casillas que "dan la vuelta"),
con estilo de manualidad de papel y ranking online revisado por el servidor.

## Cómo jugar (tu PC)
1. Doble clic en el acceso directo **Serpentina** del Escritorio
   (o en **Documentos → culebrita → `JUGAR.bat`**).
2. Se abre una ventana negra (el servidor) y el juego en el navegador.
3. Para apagarlo, cierra la ventana negra **"Serpentina - servidor"**.

> La primera vez, `JUGAR.bat` prepara Node solo (carpeta `node-portable`)
> y crea el acceso directo. No necesita permisos de administrador.

## Controles
- Flechas, WASD o deslizar el dedo.
- **P** o **Esc**: pausa. **Enter**: jugar / seguir.
- Bolita roja +10. Estrella dorada +50 y creces 3.
- Las cajas de cartón y tu propio cuerpo te eliminan.
- Poderes: 🧲 imán, 🛡️ escudo (rompe una caja), 🐌 lento, ×2 puntos.

## Modos y extras
- **Reto del día**: mismo mapa para todos, 3 intentos, ranking de hoy.
- **Logros**: 14, los otorga el servidor con la partida ya revisada.
- **Colores**: 7 estilos que se desbloquean con récord o logros.

## Pausa (y por qué tiene reglas)
- 3 pausas por partida, de 60 s cada una.
- En pausa el tablero se tapa y al volver hay cuenta 3‑2‑1.
- Así nadie puede pausar para pensar cada movimiento (sería trampa).
- Si cambias de pestaña, el juego se pausa solo.

## Pantallas
- **Inicio**: tu récord, tu país, ranking 🌍 Mundo / 📍 tu país, cómo se juega, sonido.
- **Fin de partida**: puntos, barra contra tu récord, largo, comidas, estrellas,
  tiempo, velocidad máxima, tus puestos, y botones **Jugar otra vez** / **Inicio**.

## Anti-trampas
1. El servidor crea la semilla del mundo.
2. El navegador no envía el puntaje, solo los movimientos.
3. El servidor repite la partida y calcula el puntaje él mismo.
4. Revisa el tiempo real (con margen solo para las pausas permitidas).
5. Cada partida sirve una sola vez; cada nombre es único y tiene clave secreta.
6. Límite de peticiones por IP y tamaño máximo de datos.

**Límite honesto:** un bot que juegue de verdad en tiempo real no se puede
bloquear al 100% con este diseño. Inventar un puntaje sí queda bloqueado.

## Probar
```bash
npm test
```

## Ponerlo en internet (gratis): GitHub + MongoDB Atlas + Render
Render gratis borra sus archivos al reiniciar, por eso en internet los datos
van a **MongoDB Atlas** (gratis, 512 MB). En tu PC se sigue usando `data/db.json`.

1. **GitHub**: crea un repositorio `serpentina` y sube todo lo que hay en la
   carpeta `subir-a-github` (no subas `node-portable` ni `data`).
2. **MongoDB Atlas** (cloud.mongodb.com):
   - Crea un clúster **Free**.
   - Crea un usuario de base de datos con contraseña de solo letras y números.
   - En *Network Access* permite `0.0.0.0/0` (Render no tiene IP fija).
   - Copia la cadena de conexión `mongodb+srv://...` y pon tu contraseña.
3. **Render** (render.com): **New → Blueprint** → elige el repositorio.
   Pega la cadena en `MONGODB_URI` y crea el servicio (plan Free).
4. Abre la dirección `https://serpentina-xxxx.onrender.com` y compártela.

Notas: el servicio gratis se duerme tras 15 min sin visitas y la primera
visita tarda unos segundos en despertarlo. Variables: `MONGODB_URI`,
`MONGODB_DB` (opcional, por defecto `serpentina`), `TRUST_PROXY=1`.

## Estructura
```
server.js              servidor + API + anti-trampas + ranking + reto del día
shared/snake-core.js   lógica del juego y poderes (la usan cliente y servidor)
shared/meta.js         logros y colores de serpiente
render.yaml            configuración para Render
public/                index.html, style.css, client.js, fonts/
data/db.json           jugadores y récords (se crea solo)
tests/test.js          pruebas
JUGAR.bat              lanzador (Node portátil + acceso directo)
serpentina.ico         ícono del acceso directo
```

Fuentes: Bagel Fat One (SIL OFL 1.1) y Permanent Marker (Apache 2.0),
incluidas en `public/fonts` con sus licencias.
