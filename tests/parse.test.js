// Lancer avec : node tests/parse.test.js
import assert from 'node:assert/strict';
import { parseFrench } from '../parse.js';

// Mardi 15 décembre 2026, 10h00.
const now = new Date(2026, 11, 15, 10, 0);
const ymd = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

let r = parseFrench('RDV banque demain de 12h à 13h', now);
assert.equal(r.title, 'RDV banque');
assert.equal(ymd(r.day), '2026-12-16');
assert.equal(r.startTime, '12:00');
assert.equal(r.endTime, '13:00');

r = parseFrench('dentiste lundi à 14h30', now);
assert.equal(r.title, 'Dentiste');
assert.equal(ymd(r.day), '2026-12-21'); // lundi suivant
assert.equal(r.startTime, '14:30');
assert.equal(r.endTime, '');

r = parseFrench('Anniversaire le 25 décembre', now);
assert.equal(r.title, 'Anniversaire');
assert.equal(ymd(r.day), '2026-12-25');
assert.equal(r.startTime, '');

r = parseFrench("Appeler maman aujourd'hui", now);
assert.equal(r.title, 'Appeler maman');
assert.equal(ymd(r.day), '2026-12-15');

r = parseFrench('Courses 12h-13h30 après-demain', now);
assert.equal(r.title, 'Courses');
assert.equal(ymd(r.day), '2026-12-17');
assert.equal(r.startTime, '12:00');
assert.equal(r.endTime, '13:30');

r = parseFrench('Réunion 9:15 à 10:00 le 3/1', now);
assert.equal(ymd(r.day), '2027-1-3'); // date passée : année suivante
assert.equal(r.startTime, '09:15');
assert.equal(r.endTime, '10:00');

r = parseFrench('Note sans date', now);
assert.equal(r.title, 'Note sans date');
assert.equal(ymd(r.day), '2026-12-15');

console.log('Tous les tests passent.');
