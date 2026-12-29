const THEME_SESSION_KEY = 'semma_ui_theme_v1';

export const UI_THEMES = {
  claro: {
    label: 'Platino (Claro)',
    logo: '/assets/logo_editado_sin_fondo.png',
  },
  oscuro: {
    label: 'Metálico (Oscuro)',
    logo: '/assets/logo_editado_sin_fondo.png',
  },
  vintage: {
    label: 'Taller Vintage (Oscuro)',
    logo: '/assets/logo_vintage_sin_fondo.png',
  },
  vintage_claro: {
    label: 'Taller Vintage (Claro)',
    logo: '/assets/logo_vintage_sin_fondo.png',
  },
};

export function resolveThemeId(themeId) {
  return Object.prototype.hasOwnProperty.call(UI_THEMES, themeId) ? themeId : 'claro';
}

export function applyUiTheme(themeId, { selectEl = null, logoEl = null } = {}) {
  const safeId = resolveThemeId(themeId);
  const config = UI_THEMES[safeId];

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = safeId;
  }
  if (logoEl && config.logo) {
    logoEl.src = config.logo;
  }
  if (selectEl && selectEl.value !== safeId) {
    selectEl.value = safeId;
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(THEME_SESSION_KEY, safeId);
    }
  } catch {
    // Ignorar si el navegador restringe sessionStorage
  }

  return safeId;
}

export function initThemeSwitcher({ selectEl = null, logoEl = null } = {}) {
  let initialTheme = 'claro';
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const saved = window.sessionStorage.getItem(THEME_SESSION_KEY);
      if (saved) initialTheme = resolveThemeId(saved);
    }
  } catch {
    initialTheme = 'claro';
  }

  applyUiTheme(initialTheme, { selectEl, logoEl });

  if (selectEl) {
    selectEl.addEventListener('change', (e) => {
      applyUiTheme(e.target.value, { selectEl, logoEl });
    });
  }
}
