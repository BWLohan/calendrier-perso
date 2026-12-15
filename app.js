import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const loginMessage = document.getElementById('login-message');
const userEmail = document.getElementById('user-email');
const signOutButton = document.getElementById('sign-out');

function showLogin(message = '') {
  loginView.hidden = false;
  appView.hidden = true;
  loginMessage.textContent = message;
}

function showApp(session) {
  loginView.hidden = true;
  appView.hidden = false;
  userEmail.textContent = session.user.email;
}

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
