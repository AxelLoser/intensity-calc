import { createAthletesController } from './athletes.js';
import { createUsersController, fetchSession, initLoginForm, performLogout } from './auth.js';
import { closeAllModals, closeModal, roleLabel, showToast } from './ui.js';

let currentUser = null;

const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const userDisplayNameEl = document.getElementById('user-display-name');
const userRoleBadgeEl = document.getElementById('user-role-badge');
const btnUsers = document.getElementById('btn-users');
const btnPrint = document.getElementById('btn-print');
const btnLogout = document.getElementById('btn-logout');

const athletesController = createAthletesController({
  getCurrentUser: () => currentUser,
});

const usersController = createUsersController({
  getCurrentUser: () => currentUser,
  onUsersChanged: async () => {
    await athletesController.loadAll({ preserveSelection: true });
  },
});

function showLogin() {
  currentUser = null;
  athletesController.reset();
  closeAllModals();
  appView.classList.add('hidden');
  loginView.classList.remove('hidden');
  document.getElementById('login-username')?.focus();
}

async function enterApp(user) {
  currentUser = user;
  userDisplayNameEl.textContent = user.display_name || user.username;
  userRoleBadgeEl.textContent = roleLabel(user.role);
  userRoleBadgeEl.className = `role-badge role-${user.role}`;
  btnUsers.classList.toggle('hidden', user.role !== 'admin');

  loginView.classList.add('hidden');
  appView.classList.remove('hidden');

  try {
    await athletesController.loadAll({ preserveSelection: false });
  } catch (err) {
    showToast(err.message || 'Daten konnten nicht geladen werden.', 'error');
  }
}

// Global modal close handlers
document.addEventListener('click', (event) => {
  const closeTrigger = event.target.closest('[data-close-modal]');
  if (closeTrigger) {
    closeModal(closeTrigger.dataset.closeModal);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeAllModals();
  }
});

btnPrint.addEventListener('click', () => window.print());
btnUsers.addEventListener('click', () => usersController.open());
btnLogout.addEventListener('click', async () => {
  try {
    await performLogout();
  } catch {
    // Even if session already expired, return cleanly to login screen
  }
  showLogin();
});

initLoginForm({
  onAuthenticated: enterApp,
});

async function bootstrap() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is non-blocking
    });
  }

  try {
    const session = await fetchSession();
    if (session && session.authenticated && session.user) {
      await enterApp(session.user);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
}

bootstrap();
