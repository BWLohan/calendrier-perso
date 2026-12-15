import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { rangeFor, shift, titleFor, renderCalendar, startOfDay, sameDay } from './calendar.js';
import { parseFrench } from './parse.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const loginMessage = document.getElementById('login-message');
const userEmail = document.getElementById('user-email');
const signOutButton = document.getElementById('sign-out');
const statusEl = document.getElementById('status');
const titleEl = document.getElementById('period-title');
const calendarEl = document.getElementById('calendar');
const viewButtons = document.querySelectorAll('[data-view]');
const eventPanel = document.getElementById('event-panel');
const eventForm = document.getElementById('event-form');
const evTitle = document.getElementById('ev-title');
const evDate = document.getElementById('ev-date');
const evStart = document.getElementById('ev-start');
const evEnd = document.getElementById('ev-end');
const evNote = document.getElementById('ev-note');
const eventMessage = document.getElementById('event-message');

// Sur téléphone, on commence par la vue Jour (mini calendrier + liste).
const isPhone = window.matchMedia('(max-width: 819px)').matches;
const state = { view: isPhone ? 'day' : 'week', cursor: startOfDay(new Date()), events: [] };

function showLogin(message = '') {
  loginView.hidden = false;
  appView.hidden = true;
  loginMessage.textContent = message;
}

function showApp(session) {
  loginView.hidden = true;
  appView.hidden = false;
  userEmail.textContent = session.user.email;
  loadEvents();
}

function setStatus(message) {
  statusEl.textContent = message;
}

function toDateInput(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function openForm(day, startTime = '09:00') {
  evDate.value = toDateInput(day);
  evStart.value = startTime;
  eventMessage.textContent = '';
  eventPanel.hidden = false;
  evTitle.focus();
}

function closeForm() {
  eventForm.reset();
  eventMessage.textContent = '';
  eventPanel.hidden = true;
}

async function loadEvents() {
  const { from, to } = rangeFor(state.view, state.cursor);
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .gte('start_at', from.toISOString())
    .lt('start_at', to.toISOString())
    .order('start_at', { ascending: true });

  if (error) {
    setStatus(`Erreur de chargement : ${error.message}`);
    return;
  }
  setStatus('');
  state.events = data;
  render();
}

function render() {
  titleEl.textContent = titleFor(state.view, state.cursor);
  viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  renderCalendar(calendarEl, state.view, state.cursor, state.events, handlers);
}

function goTo(day, view = state.view) {
  state.cursor = day;
  state.view = view;
  loadEvents();
}

const handlers = {
  onAdd: (day) => openForm(day),
  onSelectDay: (day) => goTo(day, 'day'),
  onDelete: async (ev) => {
    if (!confirm(`Supprimer « ${ev.title} » ?`)) return;
    const { error } = await supabase.from('events').delete().eq('id', ev.id);
    if (error) {
      setStatus(`Erreur de suppression : ${error.message}`);
      return;
    }
    loadEvents();
  },
};

document.getElementById('prev').addEventListener('click', () => goTo(shift(state.view, state.cursor, -1)));
document.getElementById('next').addEventListener('click', () => goTo(shift(state.view, state.cursor, 1)));
document.getElementById('today').addEventListener('click', () => goTo(startOfDay(new Date())));
viewButtons.forEach((b) => b.addEventListener('click', () => goTo(state.cursor, b.dataset.view)));
document.getElementById('new-event').addEventListener('click', () => openForm(state.cursor));
document.getElementById('cancel-event').addEventListener('click', closeForm);

const nlForm = document.getElementById('nl-form');
const nlInput = document.getElementById('nl-input');

// Pré-remplit le formulaire avec ce que la phrase contient : l'utilisateur vérifie, puis enregistre.
nlForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = nlInput.value.trim();
  if (!text) return;
  const parsed = parseFrench(text);
  openForm(parsed.day, parsed.startTime || '09:00');
  evTitle.value = parsed.title;
  evEnd.value = parsed.endTime;
  eventMessage.textContent = parsed.startTime
    ? 'Vérifie l\'événement, puis enregistre.'
    : 'Aucune heure trouvée : 09:00 par défaut. Modifie-la si besoin.';
  nlInput.value = '';
});

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!evTitle.value.trim() || !evDate.value || !evStart.value) return;

  const start = new Date(`${evDate.value}T${evStart.value}`);
  const end = evEnd.value ? new Date(`${evDate.value}T${evEnd.value}`) : null;
  if (end && end <= start) {
    eventMessage.textContent = 'La fin doit être après le début.';
    return;
  }

  const { error } = await supabase.from('events').insert({
    title: evTitle.value.trim(),
    start_at: start.toISOString(),
    end_at: end ? end.toISOString() : null,
    note: evNote.value.trim() || null,
  });
  if (error) {
    eventMessage.textContent = `Erreur : ${error.message}`;
    return;
  }

  const savedDay = new Date(start);
  closeForm();
  // Affiche le jour de l'événement si la vue en cours ne le contient pas.
  if (!sameDay(savedDay, state.cursor) && state.view === 'day') {
    goTo(startOfDay(savedDay));
  } else {
    loadEvents();
  }
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginMessage.textContent = 'Envoi du lien de connexion…';
  const { error } = await supabase.auth.signInWithOtp({
    email: emailInput.value.trim(),
    options: { emailRedirectTo: window.location.href.split('#')[0] },
  });
  loginMessage.textContent = error
    ? `Erreur : ${error.message}`
    : 'Lien envoyé. Ouvre l\'e-mail sur cet appareil et clique sur le lien.';
});

signOutButton.addEventListener('click', async () => {
  await supabase.auth.signOut();
  showLogin('Déconnecté.');
});

supabase.auth.onAuthStateChange((_event, session) => {
  if (session) {
    showApp(session);
  } else {
    showLogin();
  }
});

const { data } = await supabase.auth.getSession();
if (data.session) {
  showApp(data.session);
} else {
  showLogin();
}
