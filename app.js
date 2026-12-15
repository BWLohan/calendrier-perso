import { supabase } from './supabase.js';
import { rangeFor, shift, titleFor, renderCalendar, startOfDay, sameDay, dateKey } from './calendar.js';
import { parseFrench } from './parse.js';
import { parseWithGemini, getGeminiSettings, saveGeminiSettings } from './gemini.js';
import { loadTasks } from './tasks.js';
import { initReminders, refreshReminders } from './reminders.js';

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
const geminiForm = document.getElementById('gemini-form');
const geminiKeyInput = document.getElementById('gemini-key');
const geminiModelInput = document.getElementById('gemini-model');
const geminiStatus = document.getElementById('gemini-status');

// Sur téléphone, on commence par la vue Jour (mini calendrier + liste).
const isPhone = window.matchMedia('(max-width: 819px)').matches;
const state = { view: isPhone ? 'day' : 'week', cursor: startOfDay(new Date()), events: [], notes: {} };
let remindersStarted = false;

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
  loadTasks();
  if (!remindersStarted) {
    initReminders();
    remindersStarted = true;
  }
}

function setStatus(message) {
  statusEl.textContent = message;
}

function openForm(day, startTime = '09:00') {
  evDate.value = dateKey(day);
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
  const [eventsRes, notesRes] = await Promise.all([
    supabase
      .from('events')
      .select('*')
      .gte('start_at', from.toISOString())
      .lt('start_at', to.toISOString())
      .order('start_at', { ascending: true }),
    supabase
      .from('day_notes')
      .select('*')
      .gte('note_date', dateKey(from))
      .lt('note_date', dateKey(to)),
  ]);

  if (eventsRes.error) {
    setStatus(`Erreur de chargement : ${eventsRes.error.message}`);
    return;
  }
  setStatus('');
  state.events = eventsRes.data;
  state.notes = Object.fromEntries((notesRes.data || []).map((n) => [n.note_date, n.content]));
  render();
}

function render() {
  titleEl.textContent = titleFor(state.view, state.cursor);
  viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  renderCalendar(calendarEl, state.view, state.cursor, state.events, handlers, state.notes);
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
    refreshReminders();
  },
  onSaveNote: async (day, text) => {
    const key = dateKey(day);
    const trimmed = text.trim();
    let error;
    if (!trimmed) {
      ({ error } = await supabase.from('day_notes').delete().eq('note_date', key));
    } else {
      const { data: { session } } = await supabase.auth.getSession();
      ({ error } = await supabase.from('day_notes').upsert(
        { user_id: session.user.id, note_date: key, content: trimmed, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,note_date' },
      ));
    }
    if (error) {
      setStatus(`Erreur de note : ${error.message}`);
      return;
    }
    state.notes[key] = trimmed;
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

// Pré-remplit le formulaire : l'analyse locale d'abord, Gemini seulement si elle ne comprend pas.
nlForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = nlInput.value.trim();
  if (!text) return;

  let parsed = parseFrench(text);
  let source = 'local';
  let geminiError = '';
  if (!parsed.understood && getGeminiSettings().key) {
    try {
      parsed = await parseWithGemini(text, dateKey(new Date()));
      source = 'gemini';
    } catch (err) {
      geminiError = err.message;
    }
  }

  openForm(parsed.day, parsed.startTime || '09:00');
  evTitle.value = parsed.title;
  evEnd.value = parsed.endTime;
  if (source === 'gemini') {
    eventMessage.textContent = 'Analysé avec Gemini. Vérifie, puis enregistre.';
  } else if (geminiError) {
    eventMessage.textContent = `Gemini indisponible (${geminiError}). Vérifie les champs.`;
  } else {
    eventMessage.textContent = parsed.startTime
      ? 'Vérifie l\'événement, puis enregistre.'
      : 'Aucune heure trouvée : 09:00 par défaut. Modifie-la si besoin.';
  }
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
  refreshReminders();
});

// Réglages Gemini : la clé reste dans le navigateur de cet appareil.
function showGeminiSettings() {
  const { key, model } = getGeminiSettings();
  geminiModelInput.value = model;
  geminiStatus.textContent = key ? 'Clé enregistrée sur cet appareil.' : 'Aucune clé enregistrée.';
}

geminiForm.addEventListener('submit', (event) => {
  event.preventDefault();
  saveGeminiSettings(geminiKeyInput.value.trim(), geminiModelInput.value.trim());
  geminiKeyInput.value = '';
  showGeminiSettings();
  geminiStatus.textContent = `${geminiStatus.textContent} Réglages enregistrés.`;
});

showGeminiSettings();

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
