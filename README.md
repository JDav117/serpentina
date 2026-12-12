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

## Modos
- **🏆 Competitivo**: pausas que se ganan jugando. Es el ranking principal.
- **🎈 Libre**: pausas sin límite (cada una hasta 1 hora), para jugar por ratos.
  Tiene su propio ranking y no cambia tu récord competitivo.
- **📅 Reto del día**: mismo mapa para todos, 3 intentos, ranking de hoy.

## Extras
- **🏆 Ranking**: elige el modo y ves 🌍 Mundo y 📍 tu país lado a lado (Top 50),
  y tu puesto aunque estés fuera del Top.
- **👤 Mi cuenta**: tus récords, partidas jugadas y tu código secreto.
- **Logros**: 14, los otorga el servidor con la partida ya revisada.
- **Colores**: 7 estilos que se desbloquean con récord o logros.

## Código secreto (entrar desde otro equipo)
- Al registrarte el juego te muestra un código como `K7QM-3XRP`. Anótalo.
- En otro celular o PC: **"¿Ya tienes cuenta? Entra con tu código"** → nombre + código.
- Si lo pierdes, en **Mi cuenta → Crear código nuevo** (el anterior deja de servir).
- El servidor guarda el código cifrado; 5 intentos fallidos bloquean 15 minutos.

## Pausa en Competitivo y Reto (y por qué tiene reglas)
- Empiezas con **3 pausas** y ganas **1 más cada 3 minutos** de juego (máximo 10).
- Cada pausa dura máximo 60 s; el tablero se tapa y al volver hay cuenta 3‑2‑1.
- El servidor revisa que cada pausa ya estuviera ganada en ese momento.
- Si cambias de pestaña, el juego se pausa solo.

## Pantallas
- **Inicio**: tu país, tus récords, los 3 modos, Ranking, Logros, Colores, Mi cuenta.
- **Fin de partida**: puntos, barra contra tu récord, largo, comidas, estrellas,
  tiempo, velocidad máxima, tus puestos, y botones **Jugar otra vez** / **Inicio**.

## Anti-trampas
1. El servidor crea la semilla del mundo.
2. El navegador no envía el puntaje, solo los movimientos.
3. El servidor repite la partida y calcula el puntaje él mismo.
   - Cambiar el puntaje en memoria (Cheat Engine, celular rooteado) no sirve: se ignora.
   - Volverse invencible o atravesar cajas no sirve: en la repetición real ya habías chocado.
4. Revisa el tiempo real: acelerar o poner cámara lenta (speed hack) se rechaza
   (margen de 15 % más el tiempo de las pausas permitidas).
5. Cada partida sirve una sola vez; cada nombre es único y tiene clave secreta.
6. El país se detecta solo y queda fijo al registrarte.
7. Límite de peticiones por IP y tamaño máximo de datos.

**Límite honesto:** un juego web no puede ver qué apps tiene el celular o la PC.
No hace falta para el puntaje, pero un bot que juegue de verdad en tiempo real
no se puede bloquear al 100 %.

## Probar
```bash
npm test
```
En GitHub, cada vez que subes cambios se corren solas (pestaña **Actions**):
una vez con `db.json` y otra con un MongoDB real.

## Base de datos (colecciones)
| Colección | Qué guarda |
|---|---|
| `jugadores` | nombre, país, claves de equipos, código cifrado, récords por modo, logros |
| `partidas` | cada partida revisada (modo, puntos, largo, fecha) |
| `retos` | intentos y mejor puntaje de cada jugador en el reto de cada día |
| `meta` | secreto del servidor y migraciones |

Los rankings usan `aggregate` (`$match`, `$sort`, `$limit`, `$project`) con índices.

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
lib/store.js           base de datos: db.json en tu PC o MongoDB en internet
shared/snake-core.js   lógica del juego y poderes (la usan cliente y servidor)
shared/meta.js         logros y colores de serpiente
render.yaml            configuración para Render
public/                index.html, style.css, client.js, fonts/
data/db.json           jugadores y récords (se crea solo)
tests/test.js          pruebas
.github/workflows/     pruebas automáticas en GitHub
JUGAR.bat              lanzador (Node portátil + acceso directo)
serpentina.ico         ícono del acceso directo
```

Fuentes: Bagel Fat One (SIL OFL 1.1) y Permanent Marker (Apache 2.0),
incluidas en `public/fonts` con sus licencias.
