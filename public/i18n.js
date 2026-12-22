/* SERPENTINA — idioma (español / English).
 * El juego está escrito en español. Si eliges English, este archivo traduce los textos de la página
 * cuando aparecen o cambian (también los mensajes que llegan del servidor), sin tocar el resto del código.
 * Textos fijos: EXACT. Textos con números o nombres: PATTERNS (expresiones regulares). */
(() => {
  'use strict';
  let lang = 'es';
  try { lang = (JSON.parse(localStorage.getItem('serpentina_settings') || '{}').lang) || ''; } catch {}
  if (!lang) lang = /^es\b/i.test(navigator.language || 'es') ? 'es' : 'en';
  const EN = lang === 'en';

  const EXACT = {
    // ---- portada, registro, cuenta ----
    'Serpentina: la culebrita de papel': 'Serpentina: the paper snake', 'la culebrita de papel': 'the paper snake',
    '¿Cómo te llamas?': "What's your name?", 'Tu nombre de jugador': 'Your player name', 'Entrar': 'Enter', 'Hola,': 'Hi,',
    '¿Ya tienes cuenta? Entra con tu código': 'Already have an account? Enter with your code', 'Entrar con tu código': 'Enter with your code',
    'Tu código, por ejemplo K7QM-4XPT': 'Your code, for example K7QM-4XPT', 'Nombre': 'Name', 'Volver': 'Back', 'Volver al inicio': 'Back to home',
    'Tu código secreto': 'Your secret code', 'Código para entrar desde otro equipo': 'Code to sign in from another device',
    'Con tu nombre y este código entras desde otro celular o PC. Anótalo o tómale una foto: solo se muestra esta vez.':
      'With your name and this code you can sign in from another phone or PC. Write it down or take a photo: it is only shown this once.',
    '📋 Copiar': '📋 Copy', 'Ya lo guardé': "I've saved it", 'Código copiado': 'Code copied', 'No se pudo copiar: anótalo a mano': "Couldn't copy: write it down",
    '✓ Nombre libre': '✓ Name available', '✗ Ese nombre ya lo tiene otro jugador': '✗ That name is taken',
    'Usa de 3 a 16 letras, números, espacios, _ o -': 'Use 3 to 16 letters, numbers, spaces, _ or -',
    'Mi cuenta': 'My account', 'Nombre de jugador': 'Player name', 'País': 'Country', 'Partidas jugadas': 'Games played',
    'Crear código': 'Create code', 'Crear código nuevo': 'Create new code', 'Cerrar sesión aquí': 'Sign out here',
    '¿Seguro? Toca otra vez': 'Sure? Tap again', 'Sin código no podrás volver. ¿Seguro?': "Without a code you can't come back. Sure?",
    'Aún no tienes código. Créalo para poder entrar desde otro celular o PC.': "You don't have a code yet. Create one to sign in from another phone or PC.",
    'Ya tienes un código. Si lo perdiste, crea uno nuevo: el anterior dejará de servir.': 'You already have a code. If you lost it, create a new one: the old one will stop working.',
    'Borrar mi cuenta': 'Delete my account', 'Borrar todo': 'Delete everything', 'Escribe tu nombre para confirmar': 'Type your name to confirm',
    'Se borran tu nombre, récords, logros, amigos y retos. No se puede deshacer.': 'Your name, records, achievements, friends and challenges are deleted. This cannot be undone.',
    'Tu cuenta y tus datos se borraron.': 'Your account and data were deleted.', 'Sesión cerrada en este equipo': 'Signed out on this device',
    'Tu sesión en este equipo se cerró. Entra con tu código.': 'Your session on this device ended. Sign in with your code.',
    '📊 Mis estadísticas': '📊 My stats', 'Mis estadísticas': 'My stats', 'Privacidad y créditos': 'Privacy and credits',
    // ---- inicio ----
    'Competitivo': 'Competitive', 'Libre': 'Free play', 'Contrarreloj': 'Time attack', 'Reto del día': 'Daily challenge',
    'Pausas que se ganan jugando. Ranking principal.': 'Pauses are earned by playing. Main ranking.',
    'Pausas sin límite, para pasar el rato.': 'Unlimited pauses, just for fun.', '2 minutos. Cada estrella suma 3 segundos.': '2 minutes. Each star adds 3 seconds.',
    'El mismo mapa para todos, 3 intentos al día': 'Same map for everyone, 3 tries a day',
    'Misiones de hoy': "Today's missions", 'Ranking': 'Ranking', 'Amigos': 'Friends', 'Clan': 'Clan', 'Logros': 'Achievements',
    'Tienda': 'Shop', 'Cómo se juega': 'How to play', 'Ajustes': 'Settings', 'Nivel': 'Level', 'Nivel y estadísticas': 'Level and stats',
    'Activar o silenciar sonido': 'Toggle sound', 'Pausar (P o Esc)': 'Pause (P or Esc)', '🏅 Temporada': '🏅 Season', '🌍 Mundo': '🌍 World',
    // ---- juego ----
    'puntos': 'points', 'largo': 'length', 'velocidad': 'speed', 'tiempo': 'time', 'comidas': 'eaten', 'estrellas': 'stars', 'vel. máx': 'top speed',
    'COMBO': 'COMBO', '¡Ya!': 'Go!', '🧲 Imán': '🧲 Magnet', '🛡️ Escudo listo': '🛡️ Shield ready', '🐌 Lento': '🐌 Slow', '×2 Puntos': '×2 Points',
    '¡Imán!': 'Magnet!', '¡Escudo!': 'Shield!', '¡Más lento!': 'Slower!', '¡Puntos x2!': 'Points x2!', '¡CRACK!': 'CRACK!', '¡Zuum!': 'Zoom!',
    '¡PUM!': 'BOOM!', '¡ZAS!': 'WHAM!', '¡CRASH!': 'CRASH!', '¡PAF!': 'SPLAT!', '¡TIEMPO!': "TIME'S UP!",
    'Mapa del mundo': 'World map', 'Tablero de juego': 'Game board', 'Flechas': 'Arrows', 'Arriba': 'Up', 'Abajo': 'Down', 'Izquierda': 'Left', 'Derecha': 'Right',
    'Pausa': 'Paused', 'Seguir jugando': 'Keep playing', 'Terminar partida': 'End game', 'Ir al inicio': 'Go home',
    'El tablero se tapa en pausa para que nadie planee jugadas.': 'The board is covered while paused so nobody can plan moves.',
    'Pausa libre: vuelve cuando quieras, tienes hasta 1 hora.': 'Free pause: come back whenever you want, up to 1 hour.',
    'No te quedan pausas por ahora.': 'No pauses left for now.', ' Ganas una más cada 3 minutos.': ' You earn one more every 3 minutes.',
    'Ya usaste todas tus pausas': "You've used all your pauses", 'Sin pausas por ahora: ganas una cada 3 minutos': 'No pauses for now: you earn one every 3 minutes',
    '⏸ ¡Ganaste una pausa extra!': '⏸ You earned an extra pause!',
    '¡Chocaste!': 'You crashed!', 'Partida terminada': 'Game over', 'Se acabó la pausa': 'Pause ran out', 'Saliste del juego': 'You left the game',
    '¡Se acabó el tiempo!': "Time's up!", '¡Nuevo récord!': 'New record!', '¡Mejor de hoy!': "Today's best!", 'Jugar otra vez': 'Play again',
    'Inicio': 'Home', 'Ver ranking': 'See ranking', '📤 Compartir': '📤 Share', 'Jugar competitivo': 'Play competitive',
    'Revisando tu partida en el servidor…': 'Checking your game on the server…', '✓ Puntaje revisado y guardado': '✓ Score checked and saved',
    'Come algo para aparecer en el ranking.': 'Eat something to get on the ranking.', 'Tu primer puntaje en el reto de hoy.': "Your first score in today's challenge.",
    '¡Logro nuevo!': 'New achievement!', '¡Color nuevo desbloqueado!': 'New color unlocked!', '¡Colores nuevos desbloqueados!': 'New colors unlocked!',
    'Copiado. Pégalo donde quieras.': 'Copied. Paste it anywhere.', 'No se pudo compartir.': "Couldn't share.",
    'No alcanzaste a moverte': "You didn't get to move", '¡Ganaste!': 'You won!', 'Perdiste': 'You lost', 'Empate': 'Tie', 'Reto enviado': 'Challenge sent',
    'Reto a un amigo': 'Friend challenge', 'Reto': 'Challenge', 'Repetición': 'Replay', 'Salir': 'Exit', 'Fin de la repetición': 'End of replay', 'Ver otra vez': 'Watch again',
    // ---- ranking ----
    'Semana': 'Week', 'Reto de hoy': 'Today', '📍 Mi país': '📍 My country', 'Cargando…': 'Loading…',
    'Nadie ha jugado este modo todavía. El primer puesto es tuyo.': 'Nobody has played this mode yet. First place is yours.',
    'Nadie ha jugado el reto de hoy. El primer puesto es tuyo.': "Nobody has played today's challenge. First place is yours.",
    'Nadie ha jugado competitivo esta semana. El primer puesto es tuyo.': 'Nobody has played competitive this week. First place is yours.',
    'Aún no tienes puntaje en este modo.': "You don't have a score in this mode yet.", 'Aún no tienes puntaje en el reto de hoy.': "You don't have a score in today's challenge yet.",
    'Aún no juegas competitivo esta semana.': "You haven't played competitive this week.", 'No detectamos tu país: cuentas solo en el mundo.': "We couldn't detect your country: you only count worldwide.",
    'Sin país detectado.': 'No country detected.', 'Sin conexión con el servidor.': 'No connection to the server.', 'No hay conexión con el servidor': 'No connection to the server',
    'El reto cambia cada día a medianoche (hora de Colombia).': 'The challenge changes every day at midnight (Colombia time).',
    // ---- logros ----
    'Primer bocado': 'First bite', 'Come tu primera bolita.': 'Eat your first dot.', 'Estrella fugaz': 'Shooting star', 'Atrapa una estrella dorada.': 'Catch a golden star.',
    'Constelación': 'Constellation', 'Atrapa 5 estrellas en una partida.': 'Catch 5 stars in one game.', 'Cien': 'Hundred', 'Haz 100 puntos en una partida.': 'Score 100 points in one game.',
    'Mil': 'Thousand', 'Haz 1.000 puntos en una partida.': 'Score 1,000 points in one game.', 'Cinco mil': 'Five thousand', 'Haz 5.000 puntos en una partida.': 'Score 5,000 points in one game.',
    'Larguísima': 'So long', 'Llega a 50 de largo.': 'Reach length 50.', 'Kilométrica': 'Mile long', 'Llega a 150 de largo.': 'Reach length 150.',
    'Turbo': 'Turbo', 'Llega a velocidad 2.0x.': 'Reach speed 2.0x.', 'Maratón': 'Marathon', 'Aguanta 5 minutos en una partida.': 'Last 5 minutes in one game.',
    'Sin pausas': 'No pauses', 'Haz 500 puntos sin pausar.': 'Score 500 points without pausing.', 'Poderoso': 'Powerful', 'Usa 3 poderes en una partida.': 'Use 3 powers in one game.',
    'Retador': 'Challenger', 'Juega un reto del día.': 'Play a daily challenge.', 'Constante': 'Steady', 'Juega 25 partidas.': 'Play 25 games.',
    'En racha': 'On a roll', 'Llega a combo x5.': 'Reach combo x5.', 'Portalero': 'Portal hopper', 'Cruza 5 portales en una partida.': 'Go through 5 portals in one game.',
    'Contra el reloj': 'Beat the clock', 'Aguanta todo el contrarreloj sin chocar.': 'Survive the whole time attack without crashing.',
    'Velocista': 'Sprinter', 'Haz 1.500 puntos en contrarreloj.': 'Score 1,500 points in time attack.', 'Veterano': 'Veteran', 'Juega 100 partidas.': 'Play 100 games.',
    'Todavía no tienes logros. Juega una partida para ganar el primero.': 'No achievements yet. Play a game to earn the first one.',
    'Contrarreloj / Reto del día': 'Time attack / Daily challenge', 'Retos a amigos': 'Friend challenges',
    'Récord contrarreloj': 'Time attack record', 'Combo máximo': 'Best combo', 'Portales cruzados': 'Portals crossed',
    'Ver la temporada': 'See the season',
    // ---- colores y gorros ----
    'Colores': 'Colors', 'Gorros': 'Hats', 'Sube tu récord o gana logros para desbloquear más.': 'Raise your record or earn achievements to unlock more.',
    '✓ En uso': '✓ In use', 'Usar': 'Use', 'Clásica': 'Classic', 'Sandía': 'Watermelon', 'Océano': 'Ocean', 'Fuego': 'Fire', 'Oro': 'Gold', 'Arcoíris': 'Rainbow', 'Noche': 'Night',
    'Mango': 'Mango', 'Chicle': 'Bubblegum', 'Lima': 'Lime', 'Café': 'Coffee', 'Caribe': 'Caribbean', 'Atardecer': 'Sunset', 'Pastel': 'Pastel', 'Uva': 'Grape',
    'Panal': 'Honeycomb', 'Hielo': 'Ice', 'Selva': 'Jungle', 'Tricolor': 'Tricolor', 'Lava': 'Lava', 'Galaxia': 'Galaxy',
    'Ganas recortes jugando, cumpliendo misiones, subiendo de nivel y en la temporada.': 'You earn scraps by playing, completing missions, leveling up and in the season.',
    'Sin gorro': 'No hat', 'Quitar': 'Remove', '✓ Así estás': "✓ That's you", '✓ Puesto': '✓ Wearing', 'Ponérmelo': 'Wear it', '🏅 Solo en la temporada': '🏅 Season only',
    'Gorro de papel': 'Paper hat', 'Gorro de fiesta': 'Party hat', 'Gorra': 'Cap', 'Boina': 'Beret', 'Gorro de lana': 'Beanie', 'Flor': 'Flower', 'Moño': 'Bow',
    'Gorro de chef': 'Chef hat', 'Sombrero vaquero': 'Cowboy hat', 'Sombrero de copa': 'Top hat', 'Sombrero de paja': 'Straw hat', 'Sombrero vueltiao': 'Vueltiao hat',
    'Casco de minero': 'Miner helmet', 'Audífonos': 'Headphones', 'Gorro con hélice': 'Propeller beanie', 'Antenas': 'Antennae', 'Orejas de gato': 'Cat ears',
    'Gorro navideño': 'Christmas hat', 'Casco vikingo': 'Viking helmet', 'Sombrero pirata': 'Pirate hat', 'Sombrero de mago': 'Wizard hat', 'Cuernitos': 'Little horns',
    'Aureola': 'Halo', 'Corona de cartón': 'Cardboard crown', 'Corona de laurel': 'Laurel crown', 'Corona de estrellas': 'Star crown', 'Arepa': 'Arepa',
    'Gorro de pescador': 'Bucket hat', 'Corona de flores': 'Flower crown', 'Gorro de rana': 'Frog hat', 'Cactus en maceta': 'Potted cactus', 'Sombrero de safari': 'Safari hat',
    'Gorro con pluma': 'Feather cap', 'Gorra de capitán': "Captain's cap", 'Casco de bombero': 'Firefighter helmet', 'Pollito': 'Chick', 'Casco de moto': 'Motorcycle helmet',
    'Birrete': 'Graduation cap', 'Nubecita': 'Little cloud', 'Tiara': 'Tiara', 'Cuerno de unicornio': 'Unicorn horn', 'Casco de astronauta': 'Astronaut helmet',
    'Este gorro solo se gana en la temporada.': 'This hat can only be earned in the season.', 'Ya tienes ese gorro.': 'You already have that hat.',
    'Todavía no tienes ese gorro.': "You don't have that hat yet.", 'Ese gorro no existe.': "That hat doesn't exist.", 'Ya tienes ese color.': 'You already have that color.',
    'Todavía no tienes ese color.': "You don't have that color yet.", 'Ese color no está a la venta.': "That color isn't for sale.", 'Ese color no existe.': "That color doesn't exist.",
    'No se pudo comprar. Revisa tus recortes.': "Couldn't buy it. Check your scraps.",
    // ---- misiones, temporada, estadísticas ----
    'Fácil': 'Easy', 'Media': 'Medium', 'Difícil': 'Hard', '✅ ¡Cumplida!': '✅ Done!', 'Juega el reto del día': 'Play the daily challenge',
    'Cruza un portal': 'Go through a portal', 'Juega un contrarreloj': 'Play a time attack', '🏅 Ver la temporada': '🏅 See the season',
    'tus puntos': 'your points', 'Ranking de la temporada': 'Season ranking', 'Temporadas anteriores': 'Past seasons',
    'Nadie tiene puntos este mes todavía.': 'Nobody has points this month yet.', 'Juega para entrar al ranking de la temporada.': 'Play to enter the season ranking.',
    'Nivel máximo': 'Max level', 'Récord competitivo': 'Competitive record', 'Récord libre': 'Free play record', 'Puntos en total': 'Total points',
    'Promedio por partida': 'Average per game', 'Serpiente más larga': 'Longest snake', 'Bocados comidos': 'Dots eaten', 'Bocados dorados': 'Golden stars',
    'Poderes usados': 'Powers used', 'Tiempo jugado': 'Time played', 'Misiones cumplidas': 'Missions done', 'Recortes ganados': 'Scraps earned',
    'Retos ganados / perdidos': 'Challenges won / lost', 'Competitivo / Libre': 'Competitive / Free play', 'Reto del día / Retos a amigos': 'Daily / Friend challenges',
    'Juega una partida para empezar a contar.': 'Play a game to start counting.', 'Mejor de la semana': 'Best this week', 'Puesto mundial': 'World rank',
    'Juega desde': 'Playing since', 'Todavía ninguno.': 'None yet.', 'Este eres tú.': "That's you.",
    // ---- amigos y retos ----
    'Agregar': 'Add', 'Nombre de tu amigo': "Your friend's name", '➕ Agregar amigo': '➕ Add friend', 'Solicitud enviada': 'Request sent', 'Cancelar': 'Cancel',
    'Aceptar amistad': 'Accept', 'Aceptar': 'Accept', 'Rechazar': 'Decline', 'No': 'No', '⚔️ Retar': '⚔️ Challenge', 'Quitar amigo': 'Remove friend', '¿Seguro?': 'Sure?',
    '¿Listo? Tienes 1 intento': 'Ready? You get 1 try', '¿Listo? 1 intento': 'Ready? 1 try', '¿Ya?': 'Now?', 'Amigo quitado': 'Friend removed',
    '¡Ahora son amigos!': "You're friends now!", 'Solicitud rechazada': 'Request declined', '👥 Amigos': '👥 Friends', '⚔️ Retos': '⚔️ Challenges', '📨 Solicitudes': '📨 Requests',
    'Aún no tienes amigos aquí. Escribe el nombre de un amigo arriba y toca Agregar.': "No friends here yet. Type a friend's name above and tap Add.",
    'Ranking entre amigos (récord competitivo). Toca ⚔️ para retar: los dos juegan el mismo mapa una vez.': 'Friends ranking (competitive record). Tap ⚔️ to challenge: you both play the same map once.',
    'No tienes retos. Ve a la pestaña Amigos y toca ⚔️ junto a un amigo.': 'No challenges. Go to the Friends tab and tap ⚔️ next to a friend.',
    'No tienes solicitudes pendientes.': 'No pending requests.', 'Te quieren agregar': 'Want to add you', 'Enviadas por ti': 'Sent by you',
    'Aún no juegas tu reto': "You haven't played your challenge", 'Empezaste pero no terminaste': "You started but didn't finish", 'Venció sin jugarse': 'Expired unplayed',
    'Jugar reto': 'Play challenge', 'Solo puedes retar a tus amigos.': 'You can only challenge your friends.', 'Ese reto no existe.': "That challenge doesn't exist.",
    'Ese reto ya venció.': 'That challenge expired.', 'Ya jugaste este reto. Solo hay un intento.': 'You already played this challenge. There is only one try.',
    'No hay ningún jugador con ese nombre.': 'There is no player with that name.', 'No puedes agregarte a ti mismo.': "You can't add yourself.",
    'Esa solicitud ya no existe.': 'That request no longer exists.', 'Ese jugador no existe.': "That player doesn't exist.", 'tu amigo': 'your friend',
    // ---- clanes ----
    'Clanes': 'Clans', 'Mi clan': 'My clan', 'Crear clan': 'Create clan', '➕ Crear clan': '➕ Create clan', '🏆 Ranking de clanes': '🏆 Clan ranking',
    'Ranking de clanes': 'Clan ranking', 'Buscar': 'Search', 'Buscar clan por nombre': 'Search clan by name', 'Clanes sugeridos': 'Suggested clans',
    'Todavía no hay clanes. ¡Crea el primero!': 'No clans yet. Create the first one!', 'No hay clanes con ese nombre.': 'No clans with that name.',
    'En un clan juegan hasta 50 personas. Los puntos del clan son la suma de la mejor partida competitiva de la semana de cada miembro. Cada lunes empieza una semana nueva.':
      "Up to 50 people play in a clan. Clan points are the sum of each member's best competitive game of the week. A new week starts every Monday.",
    '🚪 Abierto': '🚪 Open', '✋ Con solicitud': '✋ By request', '🔒 Cerrado': '🔒 Closed', 'Líder': 'Leader', 'Colíder': 'Co-leader', ' Líder': ' Leader', ' Colíder': ' Co-leader',
    'Miembro': 'Member', '👑 Líder': '👑 Leader', '⭐ Colíder': '⭐ Co-leader', 'Miembros (puntos de esta semana)': "Members (this week's points)",
    '👤 Ver perfil': '👤 View profile', '⭐ Hacer colíder': '⭐ Make co-leader', 'Quitar colíder': 'Remove co-leader', '👑 Pasar liderazgo': '👑 Pass leadership',
    '¿Seguro? Dejas de ser líder': "Sure? You'll stop being leader", 'Expulsar': 'Kick', '✏️ Editar clan': '✏️ Edit clan', 'Editar clan': 'Edit clan',
    '🚪 Salir del clan': '🚪 Leave clan', 'Otro miembro será líder. ¿Seguro?': 'Another member will become leader. Sure?', 'El clan se borrará. ¿Seguro?': 'The clan will be deleted. Sure?',
    'Saliste del clan': 'You left the clan', '✋ Pedir entrar': '✋ Ask to join', '🚪 Unirme': '🚪 Join', 'Cancelar solicitud': 'Cancel request',
    'Solicitud enviada. El líder la revisará.': 'Request sent. The leader will review it.', 'Ya estás en un clan. Sal primero para entrar a otro.': "You're already in a clan. Leave it first to join another.",
    'Este clan está cerrado.': 'This clan is closed.', 'Este clan está lleno.': 'This clan is full.', 'Nombre del clan': 'Clan name', 'Ej: Los Cuyes de Mocoa': 'E.g.: The Mighty Guinea Pigs',
    'Forma': 'Shape', 'Color': 'Color', 'Dibujo': 'Symbol', 'Descripción (opcional)': 'Description (optional)', 'Ej: Jugamos todas las noches': 'E.g.: We play every night',
    '¿Quién puede entrar?': 'Who can join?', 'Récord competitivo mínimo para entrar': 'Minimum competitive record to join', 'Cualquiera': 'Anyone',
    'Guardar cambios': 'Save changes', '¡Clan creado! Eres el líder.': "Clan created! You're the leader.", '🏆 Sin puesto aún': '🏆 Not ranked yet',
    'Tu clan aún no tiene puntos esta semana.': "Your clan has no points this week yet.", 'Ningún clan tiene puntos esta semana todavía.': 'No clan has points this week yet.',
    'pts semana': 'pts week', 'Círculo': 'Circle', 'Escudo': 'Shield', 'Hexágono': 'Hexagon', 'Rombo': 'Diamond',
    'Ya existe un clan con ese nombre.': 'A clan with that name already exists.', 'Ese clan ya no existe.': "That clan doesn't exist anymore.",
    'Ya estás en un clan.': "You're already in a clan.", 'Ya estás en un clan. Sal primero para crear otro.': "You're already in a clan. Leave it first to create another.",
    'El clan está lleno (50 miembros).': 'The clan is full (50 members).', 'Ese jugador ya está en otro clan.': 'That player is already in another clan.',
    'No estás en ningún clan.': "You're not in a clan.", 'Solo el líder y los colíderes aceptan solicitudes.': 'Only the leader and co-leaders accept requests.',
    'Ese jugador no está en tu clan.': "That player isn't in your clan.", 'No puedes expulsar a ese jugador.': "You can't kick that player.",
    'Solo el líder cambia los cargos.': 'Only the leader changes roles.', 'Solo el líder edita el clan.': 'Only the leader edits the clan.',
    'Escribe al menos 2 letras.': 'Type at least 2 letters.', 'La descripción tiene palabras no permitidas.': 'The description has words that are not allowed.',
    'Nombre del clan: 3 a 20 letras, números, espacio, _ o -': 'Clan name: 3 to 20 letters, numbers, space, _ or -',
    // ---- ajustes y tutorial ----
    'Efectos de sonido': 'Sound effects', 'Música': 'Music', 'Vibración': 'Vibration', 'Flechas en pantalla': 'On-screen arrows', 'Idioma': 'Language',
    'Tu navegador no permite vibración (en iPhone no está disponible).': "Your browser doesn't support vibration (not available on iPhone).",
    'Instalar como app': 'Install as an app', 'Juega desde tu pantalla de inicio, a pantalla completa.': 'Play from your home screen, in full screen.',
    'Instalar': 'Install', 'En iPhone: toca Compartir y luego "Agregar a pantalla de inicio".': 'On iPhone: tap Share and then "Add to Home Screen".',
    'Ver el tutorial': 'Watch the tutorial', 'Siguiente': 'Next', 'Saltar': 'Skip', '¡A jugar!': "Let's play!",
    'Muévete': 'Move', 'Come y crece': 'Eat and grow', 'Poderes': 'Powers', 'Cuidado': 'Watch out', 'Portales': 'Portals', 'Modos y pausas': 'Modes and pauses',
    'Usa las flechas o WASD. En el celular desliza el dedo o usa las flechas en pantalla. Si llegas a un borde, sales por el otro lado.':
      'Use the arrow keys or WASD. On a phone, swipe or use the on-screen arrows. If you reach an edge, you come out the other side.',
    'Bolita roja: +10. Estrella dorada: +50 y creces 3. Si comes seguido haces COMBO: cada bocado da más puntos (hasta +25).':
      'Red dot: +10. Golden star: +50 and you grow 3. Eat quickly in a row for a COMBO: each bite gives more points (up to +25).',
    'Imán: atrae la comida. Escudo: rompe una caja. Lento: te frena un rato. ×2: puntos dobles.': 'Magnet: pulls food in. Shield: breaks one box. Slow: slows you down for a while. ×2: double points.',
    'Las cajas de cartón y tu propio cuerpo te eliminan. Gira a tiempo.': 'Cardboard boxes and your own body knock you out. Turn in time.',
    'Entra por un remolino y sales por el otro del mismo color, en la misma dirección.': 'Go into a swirl and you come out of the other one with the same color, in the same direction.',
    'Competitivo: pausas que se ganan jugando. Libre: pausas sin límite. Contrarreloj: 2 minutos, cada estrella suma 3 s. Reto del día: el mismo mapa para todos. P o Esc pausa.':
      'Competitive: pauses are earned by playing. Free play: unlimited pauses. Time attack: 2 minutes, each star adds 3 s. Daily challenge: the same map for everyone. P or Esc pauses.',
    // ---- errores del servidor ----
    'Error del servidor': 'Server error', 'Demasiadas peticiones': 'Too many requests', 'Vas muy rápido. Espera un momento.': "You're going too fast. Wait a moment.",
    'Partida no válida': 'Invalid game', 'Partida no válida (pausas)': 'Invalid game (pauses)', 'Partida no válida (tiempo)': 'Invalid game (time)',
    'Sesión inválida o expirada': 'Invalid or expired session', 'Movimientos inválidos': 'Invalid moves', 'Pausas inválidas': 'Invalid pauses', 'Datos inválidos': 'Invalid data',
    'Nombre: 3 a 16 letras, números, espacio, _ o -': 'Name: 3 to 16 letters, numbers, space, _ or -', 'Ese nombre ya lo tiene otro jugador. Elige otro.': 'That name is taken. Choose another.',
    'Ese nombre está reservado. Elige otro.': 'That name is reserved. Choose another.', 'Ese nombre no está permitido. Elige uno sin groserías ni ofensas.': "That name isn't allowed. Choose one without swear words or insults.",
    'Ese texto tiene palabras no permitidas.': 'That text has words that are not allowed.', 'El nombre o el código no coinciden.': "The name or the code don't match.",
    'Demasiados intentos. Espera 15 minutos.': 'Too many attempts. Wait 15 minutes.', 'Demasiados intentos con ese nombre. Espera 15 minutos.': 'Too many attempts with that name. Wait 15 minutes.',
    'Demasiados registros, espera un rato': 'Too many sign-ups, wait a while', 'Escribe tu nombre exacto para confirmar.': 'Type your exact name to confirm.',
    'Ya usaste tus 3 intentos del reto de hoy. Vuelve mañana.': "You've used your 3 tries for today's challenge. Come back tomorrow.",
    'No hay repetición guardada de ese récord.': 'There is no saved replay of that record.', 'No encontrado': 'Not found',
    // ---- privacidad ----
    'Qué guarda el juego': 'What the game stores', 'Qué NO guarda': 'What it does NOT store', 'En tu navegador': 'In your browser', 'Borrar tus datos': 'Deleting your data',
    'Dónde se guardan': 'Where it is stored', 'Créditos': 'Credits', 'Volver al juego': 'Back to the game', 'el mundo': 'the world',
    'Tu nombre de jugador y tu país (se detecta por la zona horaria de tu equipo, sin GPS).': "Your player name and your country (detected from your device's time zone, no GPS).",
    'Tus partidas: puntos, largo, modo y fecha. Tus récords y logros.': 'Your games: points, length, mode and date. Your records and achievements.',
    'Tus amigos, retos y tu clan, si los usas.': 'Your friends, challenges and clan, if you use them.',
    'Una huella de la clave de tu equipo y de tu código secreto. Con la huella no se puede saber la clave.': "A fingerprint (hash) of your device key and your secret code. The key can't be recovered from it.",
    'No pide correo, teléfono ni contraseña. No usa tu ubicación ni tus contactos.': "It doesn't ask for email, phone or password. It doesn't use your location or contacts.",
    'No hay publicidad ni rastreadores.': 'There are no ads or trackers.',
    'Tu dirección IP solo se usa unos minutos, en memoria, para frenar abusos (por ejemplo, muchos intentos seguidos). No se guarda.': 'Your IP address is only used for a few minutes, in memory, to stop abuse (for example, many attempts in a row). It is not stored.',
    'Se guardan tu clave de jugador, el color de tu serpiente y si el sonido está apagado. Si borras los datos del navegador, entras de nuevo con tu nombre y tu código secreto.': 'Your player key, your snake color and whether sound is off are stored. If you clear your browser data, sign in again with your name and secret code.',
    'En los servidores de Render y MongoDB Atlas.': 'On Render and MongoDB Atlas servers.',
    'Privacidad y créditos · Serpentina': 'Privacy and credits · Serpentina',
  };

  const N = '([\\d.,]+)';
  const PATTERNS = [
    [new RegExp(`^Te quedan ${N} pausas?\\.(.*)$`), (m) => `${m[1]} pause${m[1] === '1' ? '' : 's'} left.${m[2] ? tr(m[2]) : ''}`],
    [new RegExp(`^Mismo mapa para todos\\. Te quedan ${N} intentos?\\.$`), (m) => `Same map for everyone. ${m[1]} ${m[1] === '1' ? 'try' : 'tries'} left.`],
    [/^Ya jugaste el de hoy\. Nuevo reto en (.+)\.$/, (m) => `You played today's. New challenge in ${time(m[1])}.`],
    [new RegExp(`^Otro intento \\(${N}\\)$`), (m) => `Another try (${m[1]})`],
    [/^Vas a jugar por (.+) \(se detecta solo\)\.$/, (m) => `You'll play for ${m[1]} (detected automatically).`],
    [new RegExp(`^Superaste tu récord (.+) de ${N} puntos\\.$`), (m) => `You beat your ${modeName(m[1])} record of ${m[2]} points.`],
    [new RegExp(`^Te faltaron ${N} puntos para tu récord (.+) \\(${N}\\)\\.$`), (m) => `${m[1]} points short of your ${modeName(m[2])} record (${m[3]}).`],
    [/^Tu primer récord en modo (.+)\.$/, (m) => `Your first ${modeName(m[1])} record.`],
    [new RegExp(`^(\\S+ )?Puesto ${N} de ${N}( hoy)? en el mundo$`), (m) => `${m[1] || ''}#${m[2]} of ${m[3]} in the world${m[4] ? ' today' : ''}`],
    [new RegExp(`^(\\S+ )?Puesto ${N} de ${N}( hoy)? en (.+)$`), (m) => `${m[1] || ''}#${m[2]} of ${m[3]} in ${m[5]}${m[4] ? ' today' : ''}`],
    [new RegExp(`^Tú: puesto ${N} de ${N} \\(${N} pts\\)$`), (m) => `You: #${m[1]} of ${m[2]} (${m[3]} pts)`],
    [new RegExp(`^📆 Tu mejor de la semana: ${N}$`), (m) => `📆 Your best this week: ${m[1]}`],
    [/^Cuenta tu mejor partida competitiva de la semana\. Se reinicia el lunes \(en (.+)\)\.$/, (m) => `Your best competitive game of the week counts. Resets on Monday (in ${time(m[1])}).`],
    [/^Nadie de (.+) todavía\. ¡Sé el primero!$/, (m) => `Nobody from ${m[1]} yet. Be the first!`],
    [/^(.*) Ganado el (.+)\.$/, (m) => `${tr(m[1])} Earned on ${m[2]}.`],
    [new RegExp(`^Llevas ${N} de ${N}\\.$`), (m) => `You have ${m[1]} of ${m[2]}.`],
    [new RegExp(`^¡${N} logros nuevos!$`), (m) => `${m[1]} new achievements!`],
    [/^🔒 Gana el logro (.+)$/, (m) => `🔒 Earn the achievement ${tr(m[1])}`],
    [new RegExp(`^🔒 Llega a ${N} puntos$`), (m) => `🔒 Reach ${m[1]} points`],
    [new RegExp(`^🔒 Nivel ${N} · ✂️ ${N}$`), (m) => `🔒 Level ${m[1]} · ✂️ ${m[2]}`],
    [new RegExp(`^Necesitas nivel ${N} para comprarlo\\.$`), (m) => `You need level ${m[1]} to buy it.`],
    [new RegExp(`^Te faltan ${N} recortes\\.?$`), (m) => `You need ${m[1]} more scraps.`],
    [new RegExp(`^Te faltan ${N} recortes para (.+)\\.$`), (m) => `You need ${m[1]} more scraps for ${tr(m[2])}.`],
    [/^¡Compraste el color (.+)!$/, (m) => `You bought the color ${tr(m[1])}!`],
    [/^¡Compraste (.+)!$/, (m) => `You bought ${tr(m[1])}!`],
    [new RegExp(`^Tienes ${N} ✂️ recortes · Nivel ${N}$`), (m) => `You have ${m[1]} ✂️ scraps · Level ${m[2]}`],
    [new RegExp(`^\\+${N} XP · \\+${N} ✂️ · Nivel ${N}$`), (m) => `+${m[1]} XP · +${m[2]} ✂️ · Level ${m[3]}`],
    [new RegExp(`^· Nivel ${N}$`), (m) => `· Level ${m[1]}`],
    [/^Tú: puesto$/, () => 'You: rank'],
    [new RegExp(`^de ${N} \\(${N} pts\\)$`), (m) => `of ${m[1]} (${m[2]} pts)`],
    [new RegExp(`^⭐ ¡Subiste a nivel ${N}! \\+${N} ✂️$`), (m) => `⭐ You reached level ${m[1]}! +${m[2]} ✂️`],
    [/^✅ Misión: (.+) \(\+(\d+) ✂️\)$/, (m) => `✅ Mission: ${tr(m[1])} (+${m[2]} ✂️)`],
    [/^🎉 ¡Cumpliste las 3 misiones! \+(\d+) ✂️$/, (m) => `🎉 You completed all 3 missions! +${m[1]} ✂️`],
    [/^🏅 Temporada ([\d.,]+) pts: \+(\d+) ✂️(?: y el gorro (.+))?$/, (m) => `🏅 Season ${m[1]} pts: +${m[2]} ✂️${m[3] ? ' and the ' + tr(m[3]) : ''}`],
    [/^Cambian cada día a medianoche \(hora de Colombia\)\. Nuevas en (.+)\.$/, (m) => `They change every day at midnight (Colombia time). New ones in ${time(m[1])}.`],
    [/^Cumple las 3 y ganas (\d+) ✂️ extra\.$/, (m) => `Complete all 3 and earn ${m[1]} ✂️ extra.`],
    [/^🎉 ¡Cumpliste las 3! Ya ganaste el premio extra de (\d+) ✂️\.$/, (m) => `🎉 You completed all 3! You already got the ${m[1]} ✂️ bonus.`],
    [/^\+(\d+) ✂️ · \+(\d+) XP$/, (m) => `+${m[1]} ✂️ · +${m[2]} XP`],
    [new RegExp(`^Juega ${N} partidas$`), (m) => `Play ${m[1]} games`], [new RegExp(`^Come ${N} bocados$`), (m) => `Eat ${m[1]} dots`],
    [new RegExp(`^Come ${N} bocados dorados$`), (m) => `Eat ${m[1]} golden stars`], [new RegExp(`^Usa ${N} poderes$`), (m) => `Use ${m[1]} powers`],
    [new RegExp(`^Juega ${N} partidas competitivas$`), (m) => `Play ${m[1]} competitive games`], [new RegExp(`^Suma ${N} puntos hoy$`), (m) => `Score ${m[1]} points today`],
    [new RegExp(`^Haz ${N} puntos en una partida$`), (m) => `Score ${m[1]} points in one game`], [new RegExp(`^Llega a largo ${N} en una partida$`), (m) => `Reach length ${m[1]} in one game`],
    [new RegExp(`^Aguanta ${N} segundos en una partida$`), (m) => `Last ${m[1]} seconds in one game`], [new RegExp(`^Llega a combo x${N}$`), (m) => `Reach combo x${m[1]}`],
    [new RegExp(`^Cruza ${N} portales$`), (m) => `Go through ${m[1]} portals`], [new RegExp(`^Juega ${N} contrarrelojes$`), (m) => `Play ${m[1]} time attacks`],
    [/^Temporada de (\w+) (\d{4})$/, (m) => `${MONTH[m[1]] || m[1]} ${m[2]} season`],
    [/^Los puntos de temporada son la experiencia que ganas este mes\. Termina en (.+)\.$/, (m) => `Season points are the XP you earn this month. Ends in ${time(m[1])}.`],
    [new RegExp(`^Te faltan ${N} para el siguiente premio$`), (m) => `${m[1]} to go for the next reward`],
    [/^(\S+) Temporada de (\w+) (\d{4}): puesto ([\d.,]+) de ([\d.,]+) \(([\d.,]+) pts\)$/, (m) => `${m[1]} ${MONTH[m[2]] || m[2]} ${m[3]} season: #${m[4]} of ${m[5]} (${m[6]} pts)`],
    [new RegExp(`^${N} / ${N} XP para el nivel ${N}$`), (m) => `${m[1]} / ${m[2]} XP to level ${m[3]}`],
    [new RegExp(`^Nivel ${N}$`), (m) => `Level ${m[1]}`],
    [/^Los detalles se cuentan desde el (.+)\.$/, (m) => `Details are counted since ${m[1]}.`],
    [new RegExp(`^${N} de ${N}$`), (m) => `${m[1]} of ${m[2]}`],
    [/^Reto a (.+): ¡a jugar!$/, (m) => `Challenge vs ${m[1]}: let's go!`], [/^Reto a (.+)$/, (m) => `Challenge vs ${m[1]}`],
    [/^Esperando a (.+)$/, (m) => `Waiting for ${m[1]}`], [/^(.+) te retó\. ¿Lo superas\?$/, (m) => `${m[1]} challenged you. Can you beat them?`],
    [/^Vence en (.+)\. Un solo intento\.$/, (m) => `Expires in ${time(m[1])}. Only one try.`],
    [/^Tú (.+) · (.+) (.+)$/, (m) => `You ${m[1]} · ${m[2]} ${m[3]}`],
    [/^Listo\. Ahora le toca a (.+)\. Te avisamos el resultado en 👥 Amigos\.$/, (m) => `Done. Now it's ${m[1]}'s turn. You'll see the result in 👥 Friends.`],
    [/^¡Le ganaste a (.+)! ([\d.,]+) contra ([\d.,]+)\.$/, (m) => `You beat ${m[1]}! ${m[2]} to ${m[3]}.`],
    [/^(.+) te ganó: ([\d.,]+) contra tus ([\d.,]+)\.$/, (m) => `${m[1]} beat you: ${m[2]} to your ${m[3]}.`],
    [/^¡Empate con (.+)! Los dos hicieron ([\d.,]+)\.$/, (m) => `Tie with ${m[1]}! You both scored ${m[2]}.`],
    [/^vs (.+)$/, (m) => `vs ${m[1]}`], [new RegExp(`^semana ${N}$`), (m) => `week ${m[1]}`], [new RegExp(`^récord ${N}$`), (m) => `record ${m[1]}`],
    [/^Solicitud enviada a (.+)$/, (m) => `Request sent to ${m[1]}`], [/^¡(.+) y tú ya son amigos!$/, (m) => `You and ${m[1]} are now friends!`],
    [/^Ya tienes un reto abierto con (.+)\. Termínalo primero\.$/, (m) => `You already have an open challenge with ${m[1]}. Finish it first.`],
    [/^Ya tienes (\d+) retos abiertos\. Espera a que terminen\.$/, (m) => `You already have ${m[1]} open challenges. Wait for them to finish.`],
    [/^Llegaste al máximo de (\d+) amigos y solicitudes\.$/, (m) => `You reached the maximum of ${m[1]} friends and requests.`],
    [/^(.+) entró al clan$/, (m) => `${m[1]} joined the clan`], [/^(.+) salió del clan$/, (m) => `${m[1]} left the clan`],
    [/^(.+) ahora es colíder$/, (m) => `${m[1]} is now co-leader`], [/^(.+) es el nuevo líder$/, (m) => `${m[1]} is the new leader`],
    [/^¡Entraste a (.+)!$/, (m) => `You joined ${m[1]}!`], [/^✋ Quieren entrar \((\d+)\)$/, (m) => `✋ Want to join (${m[1]})`],
    [new RegExp(`^⭐ ${N} pts esta semana$`), (m) => `⭐ ${m[1]} pts this week`], [new RegExp(`^🏆 Puesto ${N} de ${N}$`), (m) => `🏆 #${m[1]} of ${m[2]}`],
    [new RegExp(`^Necesitas un récord competitivo de ${N} para entrar\\.$`), (m) => `You need a competitive record of ${m[1]} to join.`],
    [/^Puedes tener máximo (\d+) solicitudes esperando\. Cancela alguna\.$/, (m) => `You can have at most ${m[1]} pending requests. Cancel one.`],
    [new RegExp(`^Tu clan: puesto ${N} de ${N} \\(${N} pts\\)$`), (m) => `Your clan: #${m[1]} of ${m[2]} (${m[3]} pts)`],
    [/^Suma de la mejor partida competitiva de la semana de cada miembro\. Se reinicia el lunes \(en (.+)\)\.$/, (m) => `Sum of each member's best competitive game of the week. Resets on Monday (in ${time(m[1])}).`],
    [/^(.+) · (🚪 Abierto|✋ Con solicitud|🔒 Cerrado)(.*)$/, (m) => `${m[1]} · ${EXACT[m[2]] ? (EN ? tr(m[2]) : m[2]) : m[2]}${m[3].replace(' · récord mínimo ', ' · min. record ').replace(' · mín. ', ' · min. ')}`],
    [/^¡Hola de nuevo, (.+)!$/, (m) => `Welcome back, ${m[1]}!`],
    [/^✗ (.+)\. Este puntaje no se guardó\.$/, (m) => `✗ ${tr(m[1])}. This score was not saved.`],
    [/^🐍 Hice ([\d.,]+) puntos (.+) en Serpentina(.*)\. ¿Me superas\?$/, (m) => `🐍 I scored ${m[1]} points ${SHARE[m[2]] || m[2]} in Serpentina${m[3].replace(/ \(puesto (.+) del mundo\)/, ' (#$1 in the world)')}. Can you beat me?`],
    [/^Panel bloqueado por intentos fallidos\. Espera (\d+) min\.$/, (m) => `Panel locked after failed attempts. Wait ${m[1]} min.`],
  ];
  const MONTH = { enero: 'January', febrero: 'February', marzo: 'March', abril: 'April', mayo: 'May', junio: 'June', julio: 'July',
    agosto: 'August', septiembre: 'September', octubre: 'October', noviembre: 'November', diciembre: 'December' };
  const SHARE = { 'en modo competitivo': 'in competitive mode', 'en modo libre': 'in free play', 'en el reto de hoy': "in today's challenge", 'en un reto': 'in a challenge' };
  const modeName = (s) => ({ competitivo: 'competitive', libre: 'free play', 'del reto de hoy': "today's challenge", 'de contrarreloj': 'time attack', 'del reto': 'challenge' }[s] || s);
  const time = (s) => s.replace(/ min\b/g, ' min').replace(/(\d+) d (\d+) h/, '$1 d $2 h');

  function tr(s) {
    if (!EN || !s) return s;
    if (Object.prototype.hasOwnProperty.call(EXACT, s)) return EXACT[s];
    const lead = s.match(/^\s+/), trail = s.match(/\s+$/);
    const core = s.trim();
    if (core !== s && Object.prototype.hasOwnProperty.call(EXACT, core)) return (lead ? lead[0] : '') + EXACT[core] + (trail ? trail[0] : '');
    for (const [re, f] of PATTERNS) { const m = core.match(re); if (m) return (lead ? lead[0] : '') + f(m) + (trail ? trail[0] : ''); }
    // "🔁 Constante", "✅ ¡Cumplida!"...: emoji + texto conocido
    const e = core.match(/^([^\p{L}\p{N}\s]+) (.+)$/u);
    if (e && Object.prototype.hasOwnProperty.call(EXACT, e[2])) return (lead ? lead[0] : '') + e[1] + ' ' + EXACT[e[2]] + (trail ? trail[0] : '');
    return s;
  }

  // ---------- traducir la página ----------
  const ATTRS = ['placeholder', 'aria-label', 'title'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS']);
  function doText(n) {
    const p = n.parentNode;
    if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('svg'))) return;
    const t = tr(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
  function doEl(el) {
    for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
    doEl(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doEl(n); }
  }
  if (EN) {
    document.documentElement.lang = 'en';
    document.title = tr(document.title);
    walk(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  window.SerpI18n = { lang, t: tr, locale: EN ? 'en-US' : 'es-CO' };
})();
