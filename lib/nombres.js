/*
 * nombres.js — Filtro de nombres groseros u ofensivos (jugadores y clanes).
 *
 * Se normaliza el nombre (minúsculas, sin tildes, números que parecen letras: 4→a, 3→e, 1→i, 0→o...)
 * y se buscan palabras de dos listas:
 *  - FUERTES: se bloquean aunque estén pegadas a otras letras ("ElPendejo99").
 *  - PALABRAS: solo si son una palabra entera, para no bloquear nombres sanos
 *    ("culo" bloquea "Culo_Rojo" pero no "Calculo").
 */
'use strict';

const FUERTES = [
  'hijueputa', 'hijodeputa', 'hpta', 'malparid', 'gonorrea', 'pendej', 'maricon', 'mierda', 'vergon',
  'carechimba', 'gueva', 'huevon', 'weon', 'culiao', 'culero', 'chingad', 'cabron', 'putas',
  'prostitut', 'violad', 'pedofil', 'zoofil', 'porno', 'xvideo', 'pornhub', 'masturb', 'orgasm', 'follad',
  'hitler', 'kkk', 'terroris',
  'fuck', 'motherf', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut', 'asshole', 'dickhead',
];
const PALABRAS = [
  'puta', 'puto', 'putita', 'putito', 'culo', 'pene', 'polla', 'pija', 'cono', 'zorra', 'perra', 'marica', 'joder',
  'jodete', 'verga', 'violar', 'nazi', 'sexo', 'teta', 'tetas', 'semen', 'anal', 'mamada', 'mamaguevo', 'idiota',
  'imbecil', 'estupido', 'estupida', 'retrasado', 'mongolo', 'sudaca',
  'fuck', 'shit', 'dick', 'cock', 'pussy', 'fag', 'rape', 'rapist', 'sex', 'porn', 'tits', 'cum', 'dildo', 'retard', 'cunt',
];
// Nombres que confunden a otros jugadores
const RESERVADOS = ['admin', 'administrador', 'administracion', 'moderador', 'soporte', 'sistema', 'serpentina',
  'oficial', 'staff', 'root', 'anthropic', 'claude'];

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i' };

// minúsculas, sin tildes, números que parecen letras → letras, solo a-z
const base = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[01345789@$!]/g, (c) => LEET[c] || c).replace(/[^a-z]/g, '');
const colapsar = (s) => s.replace(/(.)\1+/g, '$1');       // "puuuta" → "puta"

// Divide "ElPutoAmo_99" en ["el", "puto", "amo"]
function palabrasDe(nombre) {
  return String(nombre)
    .replace(/([a-záéíóúñü])([A-ZÁÉÍÓÚÑÜ])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .flatMap((w) => [base(w), base(w.replace(/\d+$/, ''))])   // "sexo1" → "sexoi" y "sexo"
    .filter(Boolean);
}
const tiene = (lista, w) => lista.includes(w) || lista.some((x) => colapsar(x) === x && x === colapsar(w));

// Devuelve null si el nombre está bien, o un texto con el motivo
function revisarNombre(nombre) {
  const junto = base(nombre);
  const palabras = palabrasDe(nombre);
  if (RESERVADOS.includes(junto) || palabras.some((w) => RESERVADOS.includes(w))) {
    return 'Ese nombre está reservado. Elige otro.';
  }
  return revisarTexto(nombre) && 'Ese nombre no está permitido. Elige uno sin groserías ni ofensas.';
}
// Para textos libres (descripción de clan): solo groserías, sin la lista de reservados
function revisarTexto(texto) {
  const junto = base(texto);
  const palabras = palabrasDe(texto);
  const fuerte = FUERTES.some((f) => junto.includes(f) || colapsar(junto).includes(colapsar(f)));
  if (fuerte || palabras.some((w) => tiene(PALABRAS, w))) {
    return 'Ese texto tiene palabras no permitidas.';
  }
  return null;
}

module.exports = { revisarNombre, revisarTexto };
