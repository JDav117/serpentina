/*
 * meta.js — Logros y colores de serpiente.
 * Lo usan el servidor (decide qué logros ganaste, con datos ya verificados)
 * y el navegador (muestra nombres, descripciones y colores).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SerpMeta = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // g = partida verificada: { score, length, eaten, golds, powers, ms, pauses, mode, maxSpeed }
  // p = jugador (ya con sus totales actualizados): { games, best, ... }
  const ACHIEVEMENTS = [
    { id: 'bocado',      icon: '🍒', name: 'Primer bocado',  desc: 'Come tu primera bolita.',            check: (g) => g.eaten >= 1 },
    { id: 'estrella',    icon: '⭐', name: 'Estrella fugaz', desc: 'Atrapa una estrella dorada.',         check: (g) => g.golds >= 1 },
    { id: 'constelacion',icon: '🌟', name: 'Constelación',   desc: 'Atrapa 5 estrellas en una partida.',  check: (g) => g.golds >= 5 },
    { id: 'cien',        icon: '💯', name: 'Cien',           desc: 'Haz 100 puntos en una partida.',      check: (g) => g.score >= 100 },
    { id: 'mil',         icon: '🏅', name: 'Mil',            desc: 'Haz 1.000 puntos en una partida.',    check: (g) => g.score >= 1000 },
    { id: 'cincomil',    icon: '🏆', name: 'Cinco mil',      desc: 'Haz 5.000 puntos en una partida.',    check: (g) => g.score >= 5000 },
    { id: 'larga',       icon: '📏', name: 'Larguísima',     desc: 'Llega a 50 de largo.',                check: (g) => g.length >= 50 },
    { id: 'kilometrica', icon: '🚂', name: 'Kilométrica',    desc: 'Llega a 150 de largo.',               check: (g) => g.length >= 150 },
    { id: 'turbo',       icon: '⚡', name: 'Turbo',          desc: 'Llega a velocidad 2.0x.',             check: (g) => g.maxSpeed >= 2 },
    { id: 'maraton',     icon: '⏱️', name: 'Maratón',        desc: 'Aguanta 5 minutos en una partida.',   check: (g) => g.ms >= 300000 },
    { id: 'sinpausa',    icon: '🧘', name: 'Sin pausas',     desc: 'Haz 500 puntos sin pausar.',          check: (g) => g.score >= 500 && g.pauses === 0 },
    { id: 'poderoso',    icon: '🧲', name: 'Poderoso',       desc: 'Usa 3 poderes en una partida.',       check: (g) => g.powers >= 3 },
    { id: 'retador',     icon: '📅', name: 'Retador',        desc: 'Juega un reto del día.',              check: (g) => g.mode === 'daily' },
    { id: 'constante',   icon: '🔁', name: 'Constante',      desc: 'Juega 25 partidas.',                  check: (g, p) => p.games >= 25 },
  ];

  // unlock: { best: puntos } o { ach: id de logro }
  const SKINS = [
    { id: 'clasica', name: 'Clásica',  colors: ['#18c96b', '#ffd400', '#ff5fa2', '#2d5bff'], head: '#ffd400', unlock: { best: 0 } },
    { id: 'sandia',  name: 'Sandía',   colors: ['#ff4b6e', '#ff4b6e', '#18c96b', '#0b8f4a'], head: '#ff4b6e', unlock: { best: 300 } },
    { id: 'oceano',  name: 'Océano',   colors: ['#2d5bff', '#38c6f4', '#9fe8ff', '#1a3fb8'], head: '#38c6f4', unlock: { best: 800 } },
    { id: 'fuego',   name: 'Fuego',    colors: ['#ff4b2b', '#ff8a00', '#ffd400', '#ff8a00'], head: '#ffd400', unlock: { best: 1500 } },
    { id: 'oro',     name: 'Oro',      colors: ['#ffd400', '#e0a800', '#ffe866', '#c98d00'], head: '#ffe866', unlock: { ach: 'constelacion' } },
    { id: 'arcoiris',name: 'Arcoíris', colors: ['#ff4b2b', '#ff8a00', '#ffd400', '#18c96b', '#2d5bff', '#8a4bff'], head: '#ffffff', unlock: { best: 3000 } },
    { id: 'noche',   name: 'Noche',    colors: ['#24243e', '#8a4bff', '#24243e', '#ffffff'], head: '#8a4bff', unlock: { best: 5000 } },
  ];

  // Gorros: se compran con recortes ✂️ (shop), algunos piden nivel, y dos solo salen en la temporada.
  const HATS = [
    { id: 'papel',     name: 'Gorro de papel',    price: 50 },
    { id: 'fiesta',    name: 'Gorro de fiesta',   price: 60 },
    { id: 'gorra',     name: 'Gorra',             price: 80 },
    { id: 'boina',     name: 'Boina',             price: 80 },
    { id: 'lana',      name: 'Gorro de lana',     price: 100 },
    { id: 'flor',      name: 'Flor',              price: 100 },
    { id: 'mono',      name: 'Moño',              price: 100 },
    { id: 'chef',      name: 'Gorro de chef',     price: 150 },
    { id: 'vaquero',   name: 'Sombrero vaquero',  price: 150 },
    { id: 'copa',      name: 'Sombrero de copa',  price: 200 },
    { id: 'paja',      name: 'Sombrero de paja',  price: 200 },
    { id: 'vueltiao',  name: 'Sombrero vueltiao', price: 250 },
    { id: 'minero',    name: 'Casco de minero',   price: 250 },
    { id: 'audifonos', name: 'Audífonos',         price: 250 },
    { id: 'helice',    name: 'Gorro con hélice',  price: 300 },
    { id: 'antenas',   name: 'Antenas',           price: 300 },
    { id: 'gato',      name: 'Orejas de gato',    price: 300 },
    { id: 'navidad',   name: 'Gorro navideño',    price: 300 },
    { id: 'vikingo',   name: 'Casco vikingo',     price: 400, level: 10 },
    { id: 'pirata',    name: 'Sombrero pirata',   price: 400, level: 10 },
    { id: 'mago',      name: 'Sombrero de mago',  price: 500, level: 15 },
    { id: 'cuernos',   name: 'Cuernitos',         price: 500, level: 15 },
    { id: 'aureola',   name: 'Aureola',           price: 600, level: 20 },
    { id: 'corona',    name: 'Corona de cartón',  price: 800, level: 25 },
    { id: 'laurel',    name: 'Corona de laurel',    season: true },
    { id: 'estrellas', name: 'Corona de estrellas', season: true },
  ];

  // Nivel: para pasar del nivel n al n+1 hacen falta 100 + 50·(n-1) de experiencia
  const MAX_LEVEL = 100;
  const xpForNext = (level) => 100 + 50 * (level - 1);
  function levelInfo(xp) {
    let level = 1, rest = Math.max(0, Math.floor(xp || 0));
    while (level < MAX_LEVEL && rest >= xpForNext(level)) { rest -= xpForNext(level); level++; }
    return { level, into: rest, need: level < MAX_LEVEL ? xpForNext(level) : 0 };
  }

  function skinUnlocked(skin, best, achievements) {
    if (skin.unlock.ach) return !!(achievements && achievements[skin.unlock.ach]);
    return (best || 0) >= (skin.unlock.best || 0);
  }

  function newAchievements(g, p) {
    const have = p.achievements || {};
    return ACHIEVEMENTS.filter((a) => !have[a.id] && a.check(g, p)).map((a) => a.id);
  }

  return { ACHIEVEMENTS, SKINS, HATS, skinUnlocked, newAchievements, levelInfo, xpForNext, MAX_LEVEL };
});
