const EUR_FORMATTER = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  useGrouping: 'always',
});

const EUR_INT_FORMATTER = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
  useGrouping: 'always',
});

export function formatEur(value, decimals = false) {
  const num = Number.isFinite(value) ? value : 0;
  const formatted = decimals ? EUR_FORMATTER.format(num) : EUR_INT_FORMATTER.format(Math.round(num));
  return `${formatted} €`;
}

export function formatPctEs(value, decimals = 1) {
  const num = Number.isFinite(value) ? value : 0;
  return `${num.toFixed(decimals).replace('.', ',')}%`;
}

export function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.remove('is-visible');
  }, 2400);
}

export function readFormValues(form) {
  const data = {};
  if (!form) return data;
  const fields = form.querySelectorAll('input, select');
  fields.forEach((el) => {
    if (!el.id) return;
    if (el.type === 'checkbox') {
      data[el.id] = el.checked;
    } else if (el.type === 'number') {
      const parsed = parseFloat(el.value);
      data[el.id] = Number.isFinite(parsed) ? parsed : 0;
    } else {
      data[el.id] = el.value;
    }
  });
  return data;
}

export function applyFormValues(form, values) {
  if (!form || !values) return;
  Object.entries(values).forEach(([key, val]) => {
    const el = form.querySelector(`#${CSS.escape(key)}`);
    if (!el) return;
    if (el.type === 'checkbox') {
      el.checked = val === true || val === 'true';
    } else {
      el.value = String(val);
    }
  });
}

const STRING_PARAM_KEYS = new Set(['ccaa', 'propertyType', 'buyerProfile', 'mode', 'type', 'extraMode']);

function parseUrlParams(raw) {
  const out = {};
  if (!raw || !raw.includes('=')) return out;
  const params = new URLSearchParams(raw);
  params.forEach((value, key) => {
    if (value === 'true') out[key] = true;
    else if (value === 'false') out[key] = false;
    else if (!STRING_PARAM_KEYS.has(key) && value !== '' && !Number.isNaN(Number(value))) {
      out[key] = Number(value);
    } else {
      out[key] = value;
    }
  });
  return out;
}

export function readQueryParams() {
  return parseUrlParams(window.location.search.replace(/^\?/, ''));
}

export function readHashParams() {
  return parseUrlParams(window.location.hash.replace(/^#/, ''));
}

export function buildShareUrl(values) {
  const url = new URL(window.location.href);
  url.search = '';
  const params = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    params.set(k, String(v));
  });
  url.hash = params.toString();
  return url.toString();
}

export function setBarSegments(containerId, segments) {
  const bar = document.getElementById(containerId);
  if (!bar) return;
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  if (total <= 0) {
    bar.innerHTML = '';
    return;
  }
  bar.innerHTML = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const pct = ((s.value / total) * 100).toFixed(2);
      return `<div class="bar-seg ${s.cls}" style="width:${pct}%" title="${s.label}: ${formatEur(s.value)}"></div>`;
    })
    .join('');
}

export function renderBreakdownRows(containerId, rows) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = rows
    .map((r) => {
      const cls = ['bd-row', r.total ? 'is-total' : '', r.tone === 'positive' ? 'is-positive' : r.tone === 'negative' ? 'is-negative' : '']
        .filter(Boolean)
        .join(' ');
      return `<div class="${cls}"><span>${r.label}</span><strong class="tabular">${r.value}</strong></div>`;
    })
    .join('');
}

export function initThemeAndNav() {
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (isDark) {
        document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem('pn_theme', 'light'); } catch (e) {}
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        try { localStorage.setItem('pn_theme', 'dark'); } catch (e) {}
      }
    });
  }

  const menuBtn = document.getElementById('mobile-menu-btn');
  const nav = document.getElementById('main-nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }
}
