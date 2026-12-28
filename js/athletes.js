import { apiRequest } from './api.js';
import { calculateIntensityTable, formatDecimal } from './calc.js';
import {
  closeModal,
  escapeHtml,
  formatDateDe,
  openModal,
  renderIntensityTable,
  renderPrintHeader,
  roleLabel,
  showToast,
  todayIso,
} from './ui.js';

export function createAthletesController({ getCurrentUser }) {
  const athleteSelect = document.getElementById('athlete-select');
  const periodSelect = document.getElementById('period-select');
  const metaBar = document.getElementById('athlete-meta-bar');

  const btnAthleteAdd = document.getElementById('btn-athlete-add');
  const btnAthleteEdit = document.getElementById('btn-athlete-edit');
  const btnAthleteDelete = document.getElementById('btn-athlete-delete');
  const btnPeriodNew = document.getElementById('btn-period-new');
  const btnPeriodDelete = document.getElementById('btn-period-delete');

  const targetsForm = document.getElementById('targets-form');
  const inputPeriod = document.getElementById('input-period');
  const inputRecordedAt = document.getElementById('input-recorded-at');
  const inputT60 = document.getElementById('input-t60');
  const inputT100 = document.getElementById('input-t100');
  const inputT200 = document.getElementById('input-t200');
  const inputT400 = document.getElementById('input-t400');
  const btnTargetsSave = document.getElementById('btn-targets-save');
  const targetsActions = document.getElementById('targets-actions');
  const dirtyBadge = document.getElementById('targets-dirty-indicator');
  const readonlyNotice = document.getElementById('readonly-notice');

  const intensityTbody = document.getElementById('intensity-tbody');

  // Athlete modal elements
  const athleteModalTitle = document.getElementById('athlete-modal-title');
  const athleteForm = document.getElementById('athlete-form');
  const athleteIdInput = document.getElementById('athlete-id');
  const athleteNameInput = document.getElementById('athlete-name');
  const athleteGroupInput = document.getElementById('athlete-group');
  const athleteUserField = document.getElementById('athlete-user-field');
  const athleteUserSelect = document.getElementById('athlete-user-id');
  const athleteNotesInput = document.getElementById('athlete-notes');
  const athleteFormError = document.getElementById('athlete-form-error');
  const athleteSaveBtn = document.getElementById('athlete-save-btn');

  const state = {
    athletes: [],
    targetTimes: [],
    assignableUsers: [],
    selectedAthleteId: null,
    selectedTargetTimeId: null, // null means new unsaved period
    dirty: false,
  };

  function isCoachOrAdmin() {
    const user = getCurrentUser();
    return Boolean(user && (user.role === 'admin' || user.role === 'coach'));
  }

  function isOwnAthlete(athlete) {
    const user = getCurrentUser();
    return Boolean(user && athlete && athlete.user_id === user.id);
  }

  function hasOwnAthlete() {
    const user = getCurrentUser();
    return Boolean(user && state.athletes.some((a) => a.user_id === user.id));
  }

  function canCreateAthlete() {
    if (isCoachOrAdmin()) return true;
    const user = getCurrentUser();
    return Boolean(user && user.role === 'athlete' && !hasOwnAthlete());
  }

  function canEditSelectedAthlete() {
    if (isCoachOrAdmin()) return true;
    return isOwnAthlete(getSelectedAthlete());
  }

  function getSelectedAthlete() {
    return state.athletes.find((a) => a.id === state.selectedAthleteId) || null;
  }

  function getPeriodsForSelectedAthlete() {
    if (!state.selectedAthleteId) return [];
    return state.targetTimes.filter((t) => t.athlete_id === state.selectedAthleteId);
  }

  function getSelectedTargetTime() {
    if (!state.selectedTargetTimeId) return null;
    return state.targetTimes.find((t) => t.id === state.selectedTargetTimeId) || null;
  }

  function setDirty(isDirty) {
    state.dirty = isDirty;
    dirtyBadge.classList.toggle('hidden', !isDirty || !canEditSelectedAthlete());
  }

  function applyRoleVisibility() {
    const manager = isCoachOrAdmin();
    const editable = canEditSelectedAthlete();
    const creatable = canCreateAthlete();
    const hasAthlete = Boolean(getSelectedAthlete());

    btnAthleteAdd.classList.toggle('hidden', !creatable);
    btnAthleteAdd.textContent = manager ? '+ Athlet' : '+ Mein Profil';

    btnAthleteEdit.classList.toggle('hidden', !editable);
    btnAthleteDelete.classList.toggle('hidden', !manager);

    btnPeriodNew.classList.toggle('hidden', !editable);
    btnPeriodDelete.classList.toggle('hidden', !editable);
    targetsActions.classList.toggle('hidden', !editable);

    if (!editable) {
      readonlyNotice.textContent = !manager && !hasOwnAthlete()
        ? 'Lege über „+ Mein Profil“ dein eigenes Profil an, um eigene Zielzeiten einzugeben. Fremde Profile sind nur lesbar.'
        : 'Nur Lesezugriff: Du kannst nur deine eigenen Daten bearbeiten und speichern.';
      readonlyNotice.classList.remove('hidden');
    } else {
      readonlyNotice.classList.add('hidden');
    }

    const textInputs = [inputPeriod, inputT60, inputT100, inputT200, inputT400];
    for (const el of textInputs) {
      el.readOnly = !editable;
    }
    inputRecordedAt.readOnly = !editable;
    inputRecordedAt.disabled = !editable;

    btnAthleteEdit.disabled = !hasAthlete || !editable;
    btnAthleteDelete.disabled = !hasAthlete || !manager;
    btnPeriodNew.disabled = !hasAthlete || !editable;
    btnPeriodDelete.disabled = !getSelectedTargetTime() || !editable;
    btnTargetsSave.disabled = !hasAthlete || !editable;
  }

  function renderAthleteSelect() {
    if (state.athletes.length === 0) {
      athleteSelect.innerHTML = '<option value="">Noch keine Athleten angelegt</option>';
      athleteSelect.disabled = true;
      return;
    }

    athleteSelect.disabled = false;
    athleteSelect.innerHTML = state.athletes.map((a) => {
      const suffix = a.training_group ? ` (${a.training_group})` : '';
      const selected = a.id === state.selectedAthleteId ? ' selected' : '';
      return `<option value="${a.id}"${selected}>${escapeHtml(a.name + suffix)}</option>`;
    }).join('');
  }

  function renderAthleteMeta() {
    const athlete = getSelectedAthlete();
    if (!athlete) {
      metaBar.classList.add('hidden');
      metaBar.textContent = '';
      return;
    }

    const parts = [];
    if (athlete.training_group) parts.push(`Gruppe: ${athlete.training_group}`);
    if (athlete.notes) parts.push(`Notizen: ${athlete.notes}`);

    if (parts.length === 0) {
      metaBar.classList.add('hidden');
      metaBar.textContent = '';
    } else {
      metaBar.textContent = parts.join(' · ');
      metaBar.classList.remove('hidden');
    }
  }

  function renderPeriodSelect() {
    const periods = getPeriodsForSelectedAthlete();
    const athlete = getSelectedAthlete();

    if (!athlete) {
      periodSelect.innerHTML = '<option value="">–</option>';
      periodSelect.disabled = true;
      return;
    }

    periodSelect.disabled = false;
    const options = periods.map((tt) => {
      const label = `${tt.period} (${formatDateDe(tt.recorded_at)})`;
      const selected = tt.id === state.selectedTargetTimeId ? ' selected' : '';
      return `<option value="${tt.id}"${selected}>${escapeHtml(label)}</option>`;
    });

    if (state.selectedTargetTimeId === null) {
      options.unshift('<option value="new" selected>Neue Periode (ungespeichert)</option>');
    } else if (periods.length === 0) {
      options.push('<option value="new" selected>Neue Periode</option>');
    }

    periodSelect.innerHTML = options.join('');
  }

  function populateTargetInputsFromSelection() {
    const tt = getSelectedTargetTime();
    if (tt) {
      inputPeriod.value = tt.period || 'Aktuelle Periode';
      inputRecordedAt.value = tt.recorded_at || todayIso();
      inputT60.value = tt.t60 !== null ? formatDecimal(tt.t60, 2) : '';
      inputT100.value = tt.t100 !== null ? formatDecimal(tt.t100, 2) : '';
      inputT200.value = tt.t200 !== null ? formatDecimal(tt.t200, 2) : '';
      inputT400.value = tt.t400 !== null ? formatDecimal(tt.t400, 2) : '';
    } else {
      inputPeriod.value = 'Aktuelle Periode';
      inputRecordedAt.value = todayIso();
      inputT60.value = '';
      inputT100.value = '';
      inputT200.value = '';
      inputT400.value = '';
    }
    setDirty(false);
    recalculateAndRender();
  }

  function recalculateAndRender() {
    const calcResult = calculateIntensityTable({
      t60: inputT60.value,
      t100: inputT100.value,
      t200: inputT200.value,
      t400: inputT400.value,
    });

    renderIntensityTable(intensityTbody, calcResult);
    renderPrintHeader({
      athlete: getSelectedAthlete(),
      period: inputPeriod.value.trim() || 'Aktuelle Periode',
      recordedAt: inputRecordedAt.value || todayIso(),
      targets: calcResult.targets,
    });
  }

  function selectAthlete(athleteId, preferredTargetTimeId = null) {
    state.selectedAthleteId = athleteId;
    const periods = getPeriodsForSelectedAthlete();

    if (preferredTargetTimeId && periods.some((p) => p.id === preferredTargetTimeId)) {
      state.selectedTargetTimeId = preferredTargetTimeId;
    } else if (periods.length > 0) {
      state.selectedTargetTimeId = periods[0].id;
    } else {
      state.selectedTargetTimeId = null;
    }

    renderAthleteSelect();
    renderAthleteMeta();
    renderPeriodSelect();
    applyRoleVisibility();
    populateTargetInputsFromSelection();
  }

  function populateAssignableUsersSelect(selectedUserId) {
    const options = ['<option value="">Keine Verknüpfung</option>'];
    for (const u of state.assignableUsers) {
      const selected = selectedUserId !== null && u.id === selectedUserId ? ' selected' : '';
      const label = `${u.display_name} (${u.username} – ${roleLabel(u.role)})`;
      options.push(`<option value="${u.id}"${selected}>${escapeHtml(label)}</option>`);
    }
    athleteUserSelect.innerHTML = options.join('');
  }

  function openAthleteModal(athlete = null) {
    const manager = isCoachOrAdmin();
    const currentUser = getCurrentUser();
    athleteFormError.classList.add('hidden');
    athleteFormError.textContent = '';
    athleteUserField.classList.toggle('hidden', !manager);

    if (athlete) {
      athleteModalTitle.textContent = manager ? 'Athlet bearbeiten' : 'Mein Profil bearbeiten';
      athleteIdInput.value = String(athlete.id);
      athleteNameInput.value = athlete.name;
      athleteGroupInput.value = athlete.training_group || '';
      athleteNotesInput.value = athlete.notes || '';
      if (manager) populateAssignableUsersSelect(athlete.user_id);
    } else {
      athleteModalTitle.textContent = manager ? 'Athlet anlegen' : 'Mein Profil anlegen';
      athleteIdInput.value = '';
      athleteNameInput.value = manager ? '' : (currentUser?.display_name || '');
      athleteGroupInput.value = '';
      athleteNotesInput.value = '';
      if (manager) populateAssignableUsersSelect(null);
    }

    openModal('athlete-modal');
    athleteNameInput.focus();
  }

  async function loadAll({ preserveSelection = true } = {}) {
    const data = await apiRequest('./api/api.php?action=all');
    state.athletes = data.athletes || [];
    state.targetTimes = data.target_times || [];
    state.assignableUsers = data.assignable_users || [];

    const currentUser = getCurrentUser();
    let nextAthleteId = null;

    if (preserveSelection && state.selectedAthleteId && state.athletes.some((a) => a.id === state.selectedAthleteId)) {
      nextAthleteId = state.selectedAthleteId;
    } else if (currentUser) {
      // Preselect athlete profile linked to the logged-in user (especially helpful for athlete role)
      const linked = state.athletes.find((a) => a.user_id === currentUser.id);
      nextAthleteId = linked ? linked.id : (state.athletes[0]?.id ?? null);
    } else {
      nextAthleteId = state.athletes[0]?.id ?? null;
    }

    const preferredPeriod = preserveSelection ? state.selectedTargetTimeId : null;
    selectAthlete(nextAthleteId, preferredPeriod);
  }

  // Event bindings
  athleteSelect.addEventListener('change', () => {
    const id = athleteSelect.value ? Number(athleteSelect.value) : null;
    selectAthlete(id);
  });

  periodSelect.addEventListener('change', () => {
    if (periodSelect.value === 'new') {
      state.selectedTargetTimeId = null;
    } else {
      state.selectedTargetTimeId = periodSelect.value ? Number(periodSelect.value) : null;
    }
    applyRoleVisibility();
    populateTargetInputsFromSelection();
  });

  for (const inputEl of [inputPeriod, inputRecordedAt, inputT60, inputT100, inputT200, inputT400]) {
    inputEl.addEventListener('input', () => {
      if (canEditSelectedAthlete()) setDirty(true);
      recalculateAndRender();
    });
  }

  btnAthleteAdd.addEventListener('click', () => openAthleteModal(null));

  btnAthleteEdit.addEventListener('click', () => {
    const athlete = getSelectedAthlete();
    if (athlete) openAthleteModal(athlete);
  });

  btnAthleteDelete.addEventListener('click', async () => {
    const athlete = getSelectedAthlete();
    if (!athlete) return;
    if (!window.confirm(`Athlet „${athlete.name}“ und alle zugehörigen Zielzeiten wirklich löschen?`)) {
      return;
    }

    try {
      await apiRequest(`./api/api.php?action=delete_athlete&id=${athlete.id}`, {
        method: 'DELETE',
      });
      showToast(`Athlet „${athlete.name}“ gelöscht.`, 'success');
      state.selectedAthleteId = null;
      state.selectedTargetTimeId = null;
      await loadAll({ preserveSelection: false });
    } catch (err) {
      showToast(err.message || 'Athlet konnte nicht gelöscht werden.', 'error');
    }
  });

  athleteForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    athleteFormError.classList.add('hidden');
    athleteFormError.textContent = '';

    const payload = {
      id: athleteIdInput.value ? Number(athleteIdInput.value) : null,
      name: athleteNameInput.value.trim(),
      training_group: athleteGroupInput.value.trim() || null,
      notes: athleteNotesInput.value.trim() || null,
    };
    if (isCoachOrAdmin()) {
      payload.user_id = athleteUserSelect.value ? Number(athleteUserSelect.value) : null;
    }

    athleteSaveBtn.disabled = true;
    try {
      const result = await apiRequest('./api/api.php?action=save_athlete', {
        method: 'POST',
        body: payload,
      });
      closeModal('athlete-modal');
      showToast('Athlet gespeichert.', 'success');
      state.selectedAthleteId = result.athlete.id;
      await loadAll({ preserveSelection: true });
    } catch (err) {
      athleteFormError.textContent = err.message || 'Athlet konnte nicht gespeichert werden.';
      athleteFormError.classList.remove('hidden');
    } finally {
      athleteSaveBtn.disabled = false;
    }
  });

  btnPeriodNew.addEventListener('click', () => {
    if (!getSelectedAthlete()) return;
    state.selectedTargetTimeId = null;
    renderPeriodSelect();
    applyRoleVisibility();
    inputPeriod.value = '';
    inputRecordedAt.value = todayIso();
    setDirty(true);
    recalculateAndRender();
    inputPeriod.focus();
  });

  btnPeriodDelete.addEventListener('click', async () => {
    const tt = getSelectedTargetTime();
    if (!tt) return;
    if (!window.confirm(`Periode „${tt.period}“ (${formatDateDe(tt.recorded_at)}) wirklich löschen?`)) {
      return;
    }

    try {
      await apiRequest(`./api/api.php?action=delete_target_time&id=${tt.id}`, {
        method: 'DELETE',
      });
      showToast('Zielzeit-Periode gelöscht.', 'success');
      state.selectedTargetTimeId = null;
      await loadAll({ preserveSelection: true });
    } catch (err) {
      showToast(err.message || 'Periode konnte nicht gelöscht werden.', 'error');
    }
  });

  targetsForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!canEditSelectedAthlete()) return;

    const athlete = getSelectedAthlete();
    if (!athlete) {
      showToast('Bitte zuerst einen Athleten anlegen oder auswählen.', 'error');
      return;
    }

    const payload = {
      id: state.selectedTargetTimeId,
      athlete_id: athlete.id,
      period: inputPeriod.value.trim() || 'Aktuelle Periode',
      recorded_at: inputRecordedAt.value || todayIso(),
      t60: inputT60.value.trim() || null,
      t100: inputT100.value.trim() || null,
      t200: inputT200.value.trim() || null,
      t400: inputT400.value.trim() || null,
    };

    btnTargetsSave.disabled = true;
    try {
      const result = await apiRequest('./api/api.php?action=save_target_time', {
        method: 'POST',
        body: payload,
      });
      state.selectedTargetTimeId = result.target_time.id;
      showToast('Zielzeiten gespeichert.', 'success');
      await loadAll({ preserveSelection: true });
    } catch (err) {
      showToast(err.message || 'Zielzeiten konnten nicht gespeichert werden.', 'error');
    } finally {
      btnTargetsSave.disabled = false;
    }
  });

  return {
    loadAll,
    reset() {
      state.athletes = [];
      state.targetTimes = [];
      state.assignableUsers = [];
      state.selectedAthleteId = null;
      state.selectedTargetTimeId = null;
      setDirty(false);
    },
  };
}
