import { formatDecimal } from './calc.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'coach') return 'Trainer';
  return 'Athlet';
}

export function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateDe(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '–';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 3400);
}

export function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('hidden');
}

export function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('hidden');
}

export function closeAllModals() {
  document.querySelectorAll('.modal').forEach((el) => el.classList.add('hidden'));
}

const GROUP_START_IDS = new Set(['30_60m_fl', '30m_hs', '80m_hs', '150m_hs', '300m_hs']);

/**
 * Renders all 24 calculated intensity rows into the table body.
 */
export function renderIntensityTable(tbodyEl, calcResult) {
  if (!tbodyEl) return;

  const html = calcResult.rows.map((row) => {
    const rowClass = GROUP_START_IDS.has(row.id) ? ' class="group-start"' : '';
    const vAvgCell = row.hasValue
      ? `<td class="col-vavg">${escapeHtml(row.vAvgFormatted)}</td>`
      : '<td class="col-vavg cell-empty">–</td>';

    const zoneCells = row.zones.map((zone) => {
      if (!zone) {
        return '<td class="zone-start cell-empty"></td><td class="cell-empty"></td><td class="cell-empty"></td>';
      }
      return (
        `<td class="zone-start">${escapeHtml(zone.fastFormatted)}</td>` +
        `<td class="cell-mid">${escapeHtml(zone.midFormatted)}</td>` +
        `<td>${escapeHtml(zone.slowFormatted)}</td>`
      );
    }).join('');

    return (
      `<tr${rowClass} data-row-id="${escapeHtml(row.id)}">` +
      `<td class="col-label">${escapeHtml(row.label)}</td>` +
      `<td class="col-dist">${row.distanceMeters}</td>` +
      vAvgCell +
      zoneCells +
      '</tr>'
    );
  }).join('');

  tbodyEl.innerHTML = html;
}

/**
 * Synchronizes the dedicated single-page print header with current athlete, period, and targets.
 */
export function renderPrintHeader({ athlete, period, recordedAt, targets }) {
  const nameEl = document.getElementById('print-athlete-name');
  const groupWrap = document.getElementById('print-group-wrap');
  const groupEl = document.getElementById('print-athlete-group');
  const periodEl = document.getElementById('print-period');
  const dateEl = document.getElementById('print-date');

  if (nameEl) nameEl.textContent = athlete ? athlete.name : 'Schnellberechnung';
  if (groupWrap && groupEl) {
    if (athlete && athlete.training_group) {
      groupEl.textContent = athlete.training_group;
      groupWrap.classList.remove('hidden');
    } else {
      groupEl.textContent = '';
      groupWrap.classList.add('hidden');
    }
  }
  if (periodEl) periodEl.textContent = period || 'Aktuelle Periode';
  if (dateEl) dateEl.textContent = formatDateDe(recordedAt);

  const map = [
    ['print-t60', targets.t60],
    ['print-t100', targets.t100],
    ['print-t200', targets.t200],
    ['print-t400', targets.t400],
  ];
  for (const [elId, val] of map) {
    const el = document.getElementById(elId);
    if (el) {
      el.textContent = val !== null ? `${formatDecimal(val, 2)} s` : '–';
    }
  }
}
