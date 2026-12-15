// Rappels : bandeau dans l'app et notification du navigateur, avant chaque événement.
// Limite : la page doit être ouverte (ou installée) pour que l'alerte arrive.
import { supabase } from './supabase.js';

const enableBtn = document.getElementById('reminder-enable');
const reminderStatus = document.getElementById('reminder-status');
const reminderList = document.getElementById('reminder-list');

const SENT_KEY = 'rappels-envoyes';
const LOOKAHEAD_MS = 24 * 60 * 60 * 1000;

let upcoming = [];

function sentSet() {
  return new Set(JSON.parse(localStorage.getItem(SENT_KEY) || '[]'));
}

function saveSent(set) {
  localStorage.setItem(SENT_KEY, JSON.stringify([...set].slice(-200)));
}

function updateStatus() {
  if (!('Notification' in window)) {
    reminderStatus.textContent = 'Notifications non disponibles sur cet appareil. Les rappels restent visibles ici.';
    enableBtn.hidden = true;
    return;
  }
  if (Notification.permission === 'granted') {
    reminderStatus.textContent = 'Notifications activées.';
    enableBtn.hidden = true;
  } else if (Notification.permission === 'denied') {
    reminderStatus.textContent = 'Notifications bloquées dans le navigateur.';
    enableBtn.hidden = true;
  } else {
    reminderStatus.textContent = '';
    enableBtn.hidden = false;
  }
}

function showReminder(ev) {
  const start = new Date(ev.start_at);
  const heure = start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const text = `${heure} : ${ev.title}`;

  const li = document.createElement('li');
  li.textContent = text;
  reminderList.prepend(li);

  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Rappel', { body: text });
  }
}

function check() {
  const sent = sentSet();
  const now = Date.now();
  upcoming.forEach((ev) => {
    const start = new Date(ev.start_at).getTime();
    const alertAt = start - (ev.reminder_minutes ?? 10) * 60000;
    const key = `${ev.id}-${ev.start_at}`;
    if (now >= alertAt && now < start && !sent.has(key)) {
      sent.add(key);
      showReminder(ev);
    }
  });
  saveSent(sent);
}

// Recharge les événements des prochaines 24 h. Appelée au démarrage et après chaque changement.
export async function refreshReminders() {
  const now = new Date();
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .gte('start_at', now.toISOString())
    .lt('start_at', new Date(now.getTime() + LOOKAHEAD_MS).toISOString())
    .order('start_at', { ascending: true });
  if (error) {
    reminderStatus.textContent = `Erreur rappels : ${error.message}`;
    return;
  }
  upcoming = data;
  check();
}

export function initReminders() {
  enableBtn.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    await Notification.requestPermission();
    updateStatus();
  });
  updateStatus();
  refreshReminders();
  setInterval(check, 30 * 1000);
  setInterval(refreshReminders, 5 * 60 * 1000);
}
