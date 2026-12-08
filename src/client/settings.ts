// src/client/settings.ts
export type ControlScheme = 'wasd' | 'arrows' | 'touch';

// The top-level play sections reachable from the main menu.
export type GameMode = 'adventure' | 'daily' | 'tutorial' | 'custom';

export type GameSettings = {
  scheme: ControlScheme;
  sfxEnabled: boolean;
  volume: number; // 0..1 — sound effects
  musicVolume: number; // 0..1 — background music
};

const STORAGE_KEY = 'echo-draft:settings';

export const DEFAULT_SETTINGS: GameSettings = {
  scheme: 'arrows',
  sfxEnabled: true,
  volume: 0.8,
  musicVolume: 0.3,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      scheme:
        parsed.scheme === 'wasd' || parsed.scheme === 'arrows' || parsed.scheme === 'touch'
          ? parsed.scheme
          : DEFAULT_SETTINGS.scheme,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      volume:
        typeof parsed.volume === 'number'
          ? Math.min(1, Math.max(0, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.min(1, Math.max(0, parsed.musicVolume))
          : DEFAULT_SETTINGS.musicVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable inside the iframe sandbox — ignore.
  }
}
