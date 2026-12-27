const DEMO_MODE_KEY = 'aangan_demo_mode_v1';

let activeScope = 'demo';

export function normalizeStorageScope(scope: string): string {
  const cleaned = scope.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'demo';
}

export function setActiveStorageScope(scope: string): string {
  activeScope = normalizeStorageScope(scope);
  return activeScope;
}

export function getActiveStorageScope(): string {
  return activeScope;
}

export function isDemoScope(): boolean {
  return activeScope === 'demo';
}

export function getScopedName(baseName: string, scope: string = activeScope): string {
  const normalized = normalizeStorageScope(scope);
  return `${baseName}_${normalized}`;
}

export function getStoredDemoModeFlag(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(DEMO_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredDemoModeFlag(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (enabled) {
      window.localStorage.setItem(DEMO_MODE_KEY, '1');
    } else {
      window.localStorage.removeItem(DEMO_MODE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
