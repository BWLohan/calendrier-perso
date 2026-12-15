// Fonctions de dates et affichage du calendrier (jour, semaine, mois).
// Les textes viennent de l'utilisateur : on utilise textContent, jamais innerHTML.

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// La semaine commence le lundi.
export function startOfWeek(d) {
  const x = startOfDay(d);
  return addDays(x, -((x.getDay() + 6) % 7));
}

export function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

// Plage de dates à charger pour la vue (fin exclue).
export function rangeFor(view, cursor) {
  // La vue Jour charge le mois entier, pour le mini calendrier.
  if (view === 'week') {
    const s = startOfWeek(cursor);
    return { from: s, to: addDays(s, 7) };
  }
  // Mois : 6 semaines complètes, pour afficher aussi les jours des mois voisins.
  const from = startOfWeek(startOfMonth(cursor));
  return { from, to: addDays(from, 42) };
}

export function shift(view, cursor, dir) {
  if (view === 'day') return addDays(cursor, dir);
  if (view === 'week') return addDays(cursor, 7 * dir);
  return new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
}

export function titleFor(view, cursor) {
  if (view === 'day') {
    return cursor.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  if (view === 'week') {
    const s = startOfWeek(cursor);
    const e = addDays(s, 6);
    const f = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `${f(s)} – ${f(e)} ${e.getFullYear()}`;
  }
  return cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function heure(d) {
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function eventsOn(events, day) {
  return events
    .filter((ev) => sameDay(new Date(ev.start_at), day))
    .sort((a, b) => new Date(a.start_at) - new Date(b.start_at));
}

function eventItem(ev, onDelete) {
  const item = el('li', 'event');
  const start = new Date(ev.start_at);
  const time = ev.end_at ? `${heure(start)} – ${heure(new Date(ev.end_at))}` : heure(start);
  item.append(el('span', 'event-time', time), el('span', 'event-title', ev.title));
  if (ev.note) item.append(el('p', 'event-note', ev.note));
  const del = el('button', 'icon-button', 'Supprimer');
  del.type = 'button';
  del.addEventListener('click', () => onDelete(ev));
  item.append(del);
  return item;
}

function dayColumn(day, events, handlers) {
  const col = el('section', 'day');
  if (sameDay(day, new Date())) col.classList.add('today');
  col.append(el('h2', 'day-head', day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })));

  const list = el('ul', 'events');
  const items = eventsOn(events, day);
  if (items.length === 0) list.append(el('li', 'muted', 'Aucun événement'));
  items.forEach((ev) => list.append(eventItem(ev, handlers.onDelete)));
  col.append(list);

  const add = el('button', 'pill small', '+ Ajouter');
  add.type = 'button';
  add.addEventListener('click', () => handlers.onAdd(day));
  col.append(add);
  return col;
}

function renderMonth(container, cursor, events, handlers) {
  const grid = el('div', 'month');
  JOURS.forEach((j) => grid.append(el('div', 'month-head', j)));

  const first = startOfWeek(startOfMonth(cursor));
  const today = new Date();
  for (let i = 0; i < 42; i++) {
    const day = addDays(first, i);
    const cell = el('button', 'month-cell');
    cell.type = 'button';
    if (day.getMonth() !== cursor.getMonth()) cell.classList.add('other-month');
    if (sameDay(day, today)) cell.classList.add('today');

    cell.append(el('span', 'month-num', String(day.getDate())));
    const items = eventsOn(events, day);
    items.slice(0, 3).forEach((ev) => cell.append(el('span', 'month-event', ev.title)));
    if (items.length > 3) cell.append(el('span', 'month-more', `+${items.length - 3} de plus`));

    cell.addEventListener('click', () => handlers.onSelectDay(day));
    grid.append(cell);
  }
  container.append(grid);
}

// Mini calendrier du mois, en haut de la vue Jour.
function miniCalendar(cursor, events, handlers) {
  const mini = el('section', 'mini');

  const head = el('div', 'mini-head');
  const prev = el('button', 'icon-nav', '‹');
  prev.type = 'button';
  prev.setAttribute('aria-label', 'Mois précédent');
  prev.addEventListener('click', () => handlers.onSelectDay(shift('month', cursor, -1)));
  const next = el('button', 'icon-nav', '›');
  next.type = 'button';
  next.setAttribute('aria-label', 'Mois suivant');
  next.addEventListener('click', () => handlers.onSelectDay(shift('month', cursor, 1)));
  head.append(prev, el('span', 'mini-title', cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })), next);
  mini.append(head);

  const grid = el('div', 'mini-grid');
  JOURS.forEach((j) => grid.append(el('span', 'mini-weekday', j.charAt(0))));

  const first = startOfWeek(startOfMonth(cursor));
  const offset = (startOfMonth(cursor).getDay() + 6) % 7;
  const dim = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const count = Math.ceil((offset + dim) / 7) * 7;
  const today = new Date();

  for (let i = 0; i < count; i++) {
    const day = addDays(first, i);
    const btn = el('button', 'mini-day', String(day.getDate()));
    btn.type = 'button';
    btn.setAttribute('aria-label', day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
    if (day.getMonth() !== cursor.getMonth()) btn.classList.add('other-month');
    if (sameDay(day, today)) btn.classList.add('today');
    if (sameDay(day, cursor)) btn.classList.add('selected');
    if (eventsOn(events, day).length) btn.classList.add('has-events');
    btn.addEventListener('click', () => handlers.onSelectDay(day));
    grid.append(btn);
  }
  mini.append(grid);
  return mini;
}

function timelineItem(ev, onDelete) {
  const li = el('li', 'tl-item');
  const start = new Date(ev.start_at);
  li.append(el('span', 'tl-time', heure(start)));

  const card = el('div', 'tl-card');
  card.append(el('span', 'event-title', ev.title));
  if (ev.end_at) card.append(el('span', 'event-time', `${heure(start)} – ${heure(new Date(ev.end_at))}`));
  if (ev.note) card.append(el('p', 'event-note', ev.note));
  const del = el('button', 'icon-button', 'Supprimer');
  del.type = 'button';
  del.addEventListener('click', () => onDelete(ev));
  card.append(del);

  li.append(card);
  return li;
}

// Clé de date « YYYY-MM-DD » (format de la base).
export function dateKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Zone de note du jour : sauvegardée quand on quitte le champ.
function dayNoteBox(day, initial, onSave) {
  const box = el('div', 'day-note');
  const label = el('label', 'muted', 'Note du jour');
  const ta = el('textarea', 'day-note-text');
  ta.id = 'day-note-input';
  ta.rows = 3;
  ta.value = initial || '';
  label.htmlFor = ta.id;
  ta.addEventListener('change', () => onSave(day, ta.value));
  box.append(label, ta);
  return box;
}

// Liste verticale des événements du jour, avec l'heure à gauche.
function timeline(cursor, events, handlers, notes) {
  const wrap = el('section', 'agenda-day');
  wrap.append(el('h2', 'agenda-title', cursor.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })));

  const list = el('ol', 'timeline');
  const items = eventsOn(events, cursor);
  if (items.length === 0) list.append(el('li', 'muted', 'Aucun événement ce jour'));
  items.forEach((ev) => list.append(timelineItem(ev, handlers.onDelete)));
  wrap.append(list);
  wrap.append(dayNoteBox(cursor, notes[dateKey(cursor)], handlers.onSaveNote));

  const add = el('button', 'pill primary small', '+ Ajouter');
  add.type = 'button';
  add.addEventListener('click', () => handlers.onAdd(cursor));
  wrap.append(add);
  return wrap;
}

export function renderCalendar(container, view, cursor, events, handlers, notes = {}) {
  container.replaceChildren();

  if (view === 'month') {
    renderMonth(container, cursor, events, handlers);
    return;
  }
  if (view === 'day') {
    const agenda = el('div', 'agenda');
    agenda.append(miniCalendar(cursor, events, handlers), timeline(startOfDay(cursor), events, handlers, notes));
    container.append(agenda);
    return;
  }

  const week = el('div', 'week');
  const monday = startOfWeek(cursor);
  for (let i = 0; i < 7; i++) {
    week.append(dayColumn(addDays(monday, i), events, handlers));
  }
  container.append(week);
}
