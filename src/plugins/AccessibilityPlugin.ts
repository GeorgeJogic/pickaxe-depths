import type { GamePlugin } from '@core/PluginManager';

interface A11yToggle {
  readonly id: string;
  readonly label: string;
  readonly bodyClass: string;
}

const STORAGE_KEY = 'pickaxe_depths_a11y';

const TOGGLES: readonly A11yToggle[] = [
  { id: 'contrast', label: 'High Contrast', bodyClass: 'a11y-high-contrast' },
  { id: 'motion', label: 'Reduced Motion', bodyClass: 'a11y-reduced-motion' },
  { id: 'text', label: 'Large UI', bodyClass: 'a11y-large-text' },
];

let barEl: HTMLElement | null = null;

function loadSavedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors
  }
}

export const AccessibilityPlugin: GamePlugin = {
  id: 'core.accessibility',
  version: '1.0.0',

  mountUI(root: HTMLElement): void {
    if (barEl) {
      barEl.remove();
    }

    const activeIds = loadSavedIds();
    barEl = document.createElement('div');
    barEl.className = 'a11y-bar';
    barEl.setAttribute('role', 'region');
    barEl.setAttribute('aria-label', 'Accessibility toggles');

    for (const toggle of TOGGLES) {
      const initiallyActive = activeIds.has(toggle.id);
      if (initiallyActive) {
        document.body.classList.add(toggle.bodyClass);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = initiallyActive ? 'a11y-btn active' : 'a11y-btn';
      btn.textContent = toggle.label;
      btn.setAttribute('aria-pressed', initiallyActive ? 'true' : 'false');

      btn.addEventListener('click', () => {
        const active = document.body.classList.toggle(toggle.bodyClass);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        if (active) {
          activeIds.add(toggle.id);
        } else {
          activeIds.delete(toggle.id);
        }
        saveIds(activeIds);
      });

      barEl.appendChild(btn);
    }

    root.appendChild(barEl);
  },

  dispose(): void {
    if (barEl) {
      barEl.remove();
      barEl = null;
    }
    for (const toggle of TOGGLES) {
      document.body.classList.remove(toggle.bodyClass);
    }
  },
};
