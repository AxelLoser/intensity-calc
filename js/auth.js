import { apiRequest } from './api.js';
import { closeModal, escapeHtml, openModal, roleLabel, showToast } from './ui.js';

export async function fetchSession() {
  return apiRequest('./api/auth.php?action=me');
}

export async function performLogin(username, password) {
  return apiRequest('./api/auth.php?action=login', {
    method: 'POST',
    body: { username, password },
  });
}

export async function performLogout() {
  return apiRequest('./api/auth.php?action=logout', {
    method: 'POST',
  });
}

export function initLoginForm({ onAuthenticated }) {
  const form = document.getElementById('login-form');
  const usernameInput = document.getElementById('login-username');
  const passwordInput = document.getElementById('login-password');
  const errorEl = document.getElementById('login-error');
  const submitBtn = document.getElementById('login-submit');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.classList.add('hidden');
    errorEl.textContent = '';

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      errorEl.textContent = 'Bitte Benutzername und Passwort eingeben.';
      errorEl.classList.remove('hidden');
      return;
    }

    submitBtn.disabled = true;
    try {
      const result = await performLogin(username, password);
      passwordInput.value = '';
      await onAuthenticated(result.user);
    } catch (err) {
      errorEl.textContent = err.message || 'Anmeldung fehlgeschlagen.';
      errorEl.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

export function createUsersController({ getCurrentUser, onUsersChanged }) {
  const tbody = document.getElementById('users-tbody');
  const form = document.getElementById('user-form');
  const formTitle = document.getElementById('user-form-title');
  const idInput = document.getElementById('user-id');
  const usernameInput = document.getElementById('user-username');
  const displayInput = document.getElementById('user-display');
  const roleSelect = document.getElementById('user-role');
  const passwordInput = document.getElementById('user-password');
  const passwordHint = document.getElementById('user-password-hint');
  const errorEl = document.getElementById('user-form-error');
  const resetBtn = document.getElementById('user-form-reset');
  const saveBtn = document.getElementById('user-save-btn');

  let users = [];

  function resetForm() {
    idInput.value = '';
    usernameInput.value = '';
    displayInput.value = '';
    roleSelect.value = 'athlete';
    passwordInput.value = '';
    formTitle.textContent = 'Neuer Benutzer';
    passwordHint.textContent = '(mind. 6 Zeichen)';
    errorEl.classList.add('hidden');
    errorEl.textContent = '';
  }

  function renderUsers() {
    const current = getCurrentUser();
    const currentId = current ? current.id : null;

    tbody.innerHTML = users.map((u) => {
      const isSelf = u.id === currentId;
      const deleteBtn = isSelf
        ? '<span class="muted">Aktiv</span>'
        : `<button type="button" class="btn btn-danger-outline btn-sm" data-user-delete="${u.id}">Löschen</button>`;

      return (
        `<tr data-user-row="${u.id}">` +
        `<td>${escapeHtml(u.username)}</td>` +
        `<td>${escapeHtml(u.display_name)}</td>` +
        `<td><span class="role-badge role-${escapeHtml(u.role)}">${escapeHtml(roleLabel(u.role))}</span></td>` +
        `<td class="inline-group">` +
        `<button type="button" class="btn btn-secondary btn-sm" data-user-edit="${u.id}">Bearbeiten</button>` +
        `${deleteBtn}` +
        `</td>` +
        '</tr>'
      );
    }).join('');
  }

  async function loadUsers() {
    const data = await apiRequest('./api/users.php?action=list');
    users = data.users || [];
    renderUsers();
  }

  async function open() {
    resetForm();
    openModal('users-modal');
    try {
      await loadUsers();
    } catch (err) {
      showToast(err.message || 'Benutzer konnten nicht geladen werden.', 'error');
      closeModal('users-modal');
    }
  }

  tbody.addEventListener('click', async (event) => {
    const editBtn = event.target.closest('[data-user-edit]');
    if (editBtn) {
      const userId = Number(editBtn.dataset.userEdit);
      const user = users.find((u) => u.id === userId);
      if (!user) return;
      idInput.value = String(user.id);
      usernameInput.value = user.username;
      displayInput.value = user.display_name;
      roleSelect.value = user.role;
      passwordInput.value = '';
      formTitle.textContent = `Benutzer bearbeiten: ${user.username}`;
      passwordHint.textContent = '(leer lassen zum Beibehalten)';
      errorEl.classList.add('hidden');
      return;
    }

    const delBtn = event.target.closest('[data-user-delete]');
    if (delBtn) {
      const userId = Number(delBtn.dataset.userDelete);
      const user = users.find((u) => u.id === userId);
      if (!user) return;
      if (!window.confirm(`Benutzer „${user.username}“ wirklich löschen?`)) return;

      try {
        await apiRequest(`./api/users.php?action=delete&id=${userId}`, { method: 'DELETE' });
        showToast(`Benutzer „${user.username}“ gelöscht.`, 'success');
        if (Number(idInput.value) === userId) resetForm();
        await loadUsers();
        await onUsersChanged();
      } catch (err) {
        showToast(err.message || 'Benutzer konnte nicht gelöscht werden.', 'error');
      }
    }
  });

  resetBtn.addEventListener('click', resetForm);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.classList.add('hidden');
    errorEl.textContent = '';

    const payload = {
      id: idInput.value ? Number(idInput.value) : null,
      username: usernameInput.value.trim(),
      display_name: displayInput.value.trim(),
      role: roleSelect.value,
      password: passwordInput.value,
    };

    saveBtn.disabled = true;
    try {
      await apiRequest('./api/users.php?action=save', {
        method: 'POST',
        body: payload,
      });
      showToast('Benutzer gespeichert.', 'success');
      resetForm();
      await loadUsers();
      await onUsersChanged();
    } catch (err) {
      errorEl.textContent = err.message || 'Benutzer konnte nicht gespeichert werden.';
      errorEl.classList.remove('hidden');
    } finally {
      saveBtn.disabled = false;
    }
  });

  return { open };
}
