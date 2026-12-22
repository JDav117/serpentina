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
- **⏱️ Contrarreloj**: 2 minutos; cada estrella dorada suma 3 segundos. Ranking propio.

## En el mapa
- **Combos**: si comes seguido (antes de 25 pasos) sube el combo hasta x5: cada bocado da hasta +25 puntos.
- **Portales**: 40 pares de remolinos; entras por uno y sales por el otro del mismo color.

## Extras
- **🏆 Ranking**: elige el modo (Competitivo, Libre, 📆 Semana o Reto de hoy) y ves
  🌍 Mundo y la bandera de tu país lado a lado (Top 50), y tu puesto aunque estés fuera del Top.
  Toca un nombre para ver su perfil.
- **📆 Semana**: tu mejor partida competitiva de la semana. Se reinicia cada lunes.
- **👥 Amigos**: agrega por nombre, acepta solicitudes y mira el ranking entre amigos.
- **⚔️ Retar a un amigo**: los dos juegan el mismo mapa una sola vez (reglas de competitivo).
  Gana quien haga más puntos. El reto vence en 48 horas.
- **🛡️ Clanes**: hasta 50 miembros, con nombre, emblema y descripción. Pueden ser abiertos,
  con solicitud o cerrados, y pedir un récord mínimo. Líder, colíderes y miembros.
  Los puntos del clan son la suma de la mejor partida semanal de cada miembro.
  No hay chat.
- **📤 Compartir** tu puntaje al terminar una partida.
- **⭐ Nivel y experiencia**: cada partida da experiencia según los puntos (revisados por el servidor).
  Subir de nivel da recortes.
- **✂️ Recortes**: la moneda del juego. Se ganan jugando, con misiones, al subir de nivel y en la temporada.
- **📋 Misiones diarias**: 3 al día (fácil, media y difícil). Cumplir las 3 da un premio extra.
  Cambian a medianoche (hora de Colombia).
- **🎩 Tienda**: 26 gorros dibujados a mano en el juego (24 se compran; algunos piden nivel)
  y los colores de serpiente.
- **🏅 Temporada mensual**: los puntos de temporada son la experiencia del mes. 6 premios
  (2 gorros exclusivos), ranking del mes y medallas en tu perfil (🥇🥈🥉🏅) por temporadas pasadas.
- **📊 Estadísticas**: partidas por modo, puntos totales, bocados, poderes, tiempo jugado y más.
- **▶ Repeticiones**: el servidor guarda los movimientos de cada récord; en el ranking tocas ▶ y lo ves (x1, x2, x4).
- **⚙️ Ajustes**: sonido, música (generada en el momento, sin archivos), vibración, flechas en pantalla e idioma.
- **🌎 Español / English**: se elige en Ajustes (la primera vez se detecta por el idioma del equipo).
- **Tutorial**: 6 pasos animados la primera vez que juegas (y en "Cómo se juega").
- **📲 Instalar como app**: en el celular o en Chrome se puede instalar (pantalla completa, con ícono).
- **42 gorros y 21 colores** (14 colores nuevos se compran con recortes).
- **Filtro de nombres**: no deja usar groserías (ni escritas con números) en jugadores ni clanes.
- **👤 Mi cuenta**: tus récords, partidas jugadas, tu código secreto y **Borrar mi cuenta**.
- **Privacidad y créditos**: en `/privacidad` (enlace al final del inicio).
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

## Panel de administración (solo para ti)
Está en `https://serpentina.onrender.com/admin`. Para entrar hacen falta **dos cosas**:
la contraseña y el código de 6 dígitos de Google Authenticator.

1. En tu PC abre **`CREAR-ADMIN.bat`**: te da una contraseña y un secreto nuevos.
2. En Render → servicio **serpentina** → **Environment**, agrega:
   - `ADMIN_PASSWORD` = la contraseña
   - `ADMIN_TOTP_SECRET` = el secreto
3. En Google Authenticator: **+ → Ingresar una clave de configuración** y escribe el secreto.
4. Entra a `/admin` con la contraseña y el código del celular.

Qué puedes hacer: ver estadísticas (jugadores, partidas por día, por modo y por país),
buscar jugadores, cambiarles el nombre, darles o quitarles recortes, poner sus récords en 0, cerrar sus sesiones,
borrar cuentas, renombrar o disolver clanes, y ver el registro de todo lo que pasó en el panel.

Seguridad: la contraseña y el secreto viven solo en Render (no en GitHub). La sesión se cierra
sola tras 20 min sin uso (máximo 8 h). Con 5 intentos fallidos el panel se bloquea 15 min.
Botón **Cerrar en todos lados** por si entraste desde un equipo ajeno.

## Base de datos (colecciones)
| Colección | Qué guarda |
|---|---|
| `jugadores` | nombre, país, claves de equipos, código cifrado, récords por modo, logros |
| `partidas` | cada partida revisada (modo, puntos, largo, fecha) |
| `retos` | intentos y mejor puntaje de cada jugador en el reto de cada día |
| `meta` | secreto del servidor y migraciones |
| `semanas` | mejor puntaje competitivo de cada jugador por semana |
| `amigos` | amistades y solicitudes |
| `desafios` | retos entre amigos (mapa, puntajes, vencimiento) |
| `clanes` | clanes (nombre, emblema, tipo, récord mínimo, miembros) |
| `solicitudes` | pedidos para entrar a un clan |
| `auditoria` | registro del panel de administración (se guarda 6 meses) |
| `misiones` | las 3 misiones de cada jugador por día |
| `temporadas` | puntos de cada jugador en cada temporada (mes) |
| `repeticiones` | movimientos de cada récord, para verlo otra vez |

Los rankings y estadísticas usan `aggregate` (`$match`, `$group`, `$sort`, `$limit`,
`$project`, `$facet`, `$lookup`) con índices.

## Mantener despierto el servidor
Render gratis se duerme tras 15 min sin visitas. La tarea `.github/workflows/despertar.yml`
lo visita cada 10 minutos (GitHub a veces la atrasa unos minutos).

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
lib/admin.js           panel de administración (contraseña + Google Authenticator)
lib/social.js          semana, perfil, amigos y retos
lib/clanes.js          clanes
lib/nombres.js         filtro de groserías
lib/progreso.js        experiencia, recortes, misiones, tienda, temporada y estadísticas
public/social.js       pantallas de amigos, retos y perfil
public/clan.js         pantallas de clanes
public/hats.js         los 26 gorros dibujados en canvas
public/progreso.js     pantallas de tienda, misiones, temporada y estadísticas
public/tutorial.js     tutorial animado
public/music.js        música generada con WebAudio
public/i18n.js         traducción al inglés
public/sw.js, manifest.webmanifest, icons/   instalar como app
tools/icons-sprite.svg los íconos propios del juego (van dentro de index.html)
public/admin.html/.js  panel de administración
public/privacidad.html privacidad y créditos
tools/crear-admin.js   crea la contraseña y el secreto del panel (CREAR-ADMIN.bat)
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

Fuentes: Bagel Fat One (SIL OFL 1.1), Permanent Marker (Apache 2.0) y banderas
Twemoji (CC BY 4.0), incluidas en `public/fonts` con sus licencias.
