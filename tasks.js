// Liste « À faire » : table tasks (une ligne par tâche, protégée par RLS).
import { supabase } from './supabase.js';

const listEl = document.getElementById('task-list');
const form = document.getElementById('task-form');
const titleInput = document.getElementById('task-title');
const dueInput = document.getElementById('task-due');
const statusEl = document.getElementById('task-status');

let tasks = [];

// Non faites d'abord, puis par échéance (sans échéance à la fin).
function sortTasks(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const da = a.due_at || '9999';
  const db = b.due_at || '9999';
  return da < db ? -1 : da > db ? 1 : 0;
}

function taskItem(t) {
  const li = document.createElement('li');
  li.className = t.done ? 'task done' : 'task';

  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = t.done;
  box.id = `task-${t.id}`;
  box.addEventListener('change', () => toggle(t, box.checked));

  const label = document.createElement('label');
  label.htmlFor = box.id;
  label.textContent = t.title;
  if (t.due_at) {
    const due = document.createElement('span');
    due.className = 'task-due';
    due.textContent = new Date(t.due_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    label.append(' ', due);
  }

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'icon-button';
  del.textContent = 'Supprimer';
  del.addEventListener('click', () => remove(t));

  li.append(box, label, del);
  return li;
}

function render() {
  listEl.replaceChildren();
  if (tasks.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'Rien à faire pour l\'instant';
    listEl.append(empty);
    return;
  }
  [...tasks].sort(sortTasks).forEach((t) => listEl.append(taskItem(t)));
}

async function toggle(t, done) {
  const { error } = await supabase.from('tasks').update({ done, updated_at: new Date().toISOString() }).eq('id', t.id);
  if (error) {
    statusEl.textContent = `Erreur : ${error.message}`;
    render();
    return;
  }
  t.done = done;
  render();
}

async function remove(t) {
  if (!confirm(`Supprimer « ${t.title} » ?`)) return;
  const { error } = await supabase.from('tasks').delete().eq('id', t.id);
  if (error) {
    statusEl.textContent = `Erreur : ${error.message}`;
    return;
  }
  tasks = tasks.filter((x) => x.id !== t.id);
  render();
}

export async function loadTasks() {
  const { data, error } = await supabase.from('tasks').select('*').order('created_at', { ascending: true });
  if (error) {
    statusEl.textContent = `Erreur : ${error.message}`;
    return;
  }
  statusEl.textContent = '';
  tasks = data;
  render();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  if (!title) return;
  const due_at = dueInput.value ? new Date(`${dueInput.value}T23:59`).toISOString() : null;

  const { data, error } = await supabase.from('tasks').insert({ title, due_at }).select().single();
  if (error) {
    statusEl.textContent = `Erreur : ${error.message}`;
    return;
  }
  tasks.push(data);
  titleInput.value = '';
  dueInput.value = '';
  statusEl.textContent = '';
  render();
});
