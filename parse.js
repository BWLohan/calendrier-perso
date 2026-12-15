// Analyse locale d'une phrase en français : « RDV banque demain de 12h à 13h ».
// Pas d'appel réseau. Renvoie un titre, un jour et des heures, que l'utilisateur confirme.

import { addDays, startOfDay } from './calendar.js';

const MOIS = {
  janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5,
  juillet: 6, août: 7, aout: 7, septembre: 8, octobre: 9, novembre: 10, décembre: 11, decembre: 11,
};
const JOURS = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 };

const MOIS_RE = Object.keys(MOIS).join('|');
const JOURS_RE = Object.keys(JOURS).join('|');

const RE_DATE_LONG = new RegExp(`\\ble\\s+(\\d{1,2})(?:er)?\\s+(${MOIS_RE})(?:\\s+(\\d{4}))?\\b`, 'i');
const RE_DATE_SLASH = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/;
const RE_APRES_DEMAIN = /\bapr[eè]s[- ]demain\b/i;
const RE_DEMAIN = /\bdemain\b/i;
const RE_AUJOURDHUI = /\baujourd['’]hui\b/i;
const RE_JOUR = new RegExp(`\\b(${JOURS_RE})(?:\\s+prochain)?\\b`, 'i');
// « de 12h à 13h », « 12h-13h30 », « 12:00 à 13:00 »
const RE_PLAGE = /(?:\bde\s+)?(\d{1,2})(?:h|:)(\d{2})?\s*(?:à|a|-|jusqu['’]à)\s*(\d{1,2})(?:h|:)(\d{2})?\b/i;
// « à 14h30 », « 12h », « 9:15 »
const RE_HEURE = /(?:à\s+)?\b(\d{1,2})(?:h|:)(\d{2})?\b/i;

function toTime(h, mi) {
  const hh = Number(h);
  const mm = mi ? Number(mi) : 0;
  if (hh > 23 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function explicitDate(day, month, year, today) {
  const d = new Date(year, month, day);
  if (d.getDate() !== day || d.getMonth() !== month) return null; // ex. 31 février
  return d;
}

// Renvoie { title, day, startTime, endTime }.
// day : Date à minuit (aujourd'hui si rien n'est dit).
// startTime / endTime : « HH:MM » ou '' si absent.
export function parseFrench(input, now = new Date()) {
  let text = input.trim().replace(/\s+/g, ' ');
  const today = startOfDay(now);
  let day = null;
  let m;

  if ((m = text.match(RE_DATE_LONG))) {
    const month = MOIS[m[2].toLowerCase()];
    const year = m[3] ? Number(m[3]) : today.getFullYear();
    day = explicitDate(Number(m[1]), month, year, today);
    if (day && !m[3] && day < today) day = explicitDate(Number(m[1]), month, year + 1, today);
    text = text.replace(m[0], ' ');
  } else if ((m = text.match(RE_DATE_SLASH))) {
    const month = Number(m[2]) - 1;
    const year = m[3] ? Number(m[3]) : today.getFullYear();
    day = explicitDate(Number(m[1]), month, year, today);
    if (day && !m[3] && day < today) day = explicitDate(Number(m[1]), month, year + 1, today);
    text = text.replace(m[0], ' ');
  } else if (RE_APRES_DEMAIN.test(text)) {
    day = addDays(today, 2);
    text = text.replace(RE_APRES_DEMAIN, ' ');
  } else if (RE_DEMAIN.test(text)) {
    day = addDays(today, 1);
    text = text.replace(RE_DEMAIN, ' ');
  } else if (RE_AUJOURDHUI.test(text)) {
    day = today;
    text = text.replace(RE_AUJOURDHUI, ' ');
  } else if ((m = text.match(RE_JOUR))) {
    // Prochain jour de ce nom, strictement après aujourd'hui.
    const target = JOURS[m[1].toLowerCase()];
    let diff = (target - today.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    day = addDays(today, diff);
    text = text.replace(m[0], ' ');
  }
  const hasDate = Boolean(day);
  if (!day) day = today;

  let startTime = '';
  let endTime = '';
  if ((m = text.match(RE_PLAGE))) {
    const a = toTime(m[1], m[2]);
    const b = toTime(m[3], m[4]);
    if (a && b) {
      startTime = a;
      endTime = b;
      text = text.replace(m[0], ' ');
    }
  }
  if (!startTime && (m = text.match(RE_HEURE))) {
    const a = toTime(m[1], m[2]);
    if (a) {
      startTime = a;
      text = text.replace(m[0], ' ');
    }
  }

  let title = text.replace(/\s+/g, ' ').replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);

  // understood : la phrase contient une date ou une heure reconnue.
  return { title, day, startTime, endTime, understood: hasDate || Boolean(startTime) };
}
