// The two settings share duration choices, not a clock or a saved value.
export const LAUNCHER_TIME_LIMITS = [5, 15, 30, 60, 180, 300, 600];
export const DEFAULT_TIME_LIMIT_SECONDS = 30;

export function timeLimitSeconds(value: unknown): number {
  return typeof value === 'number' && LAUNCHER_TIME_LIMITS.includes(value)
    ? value
    : DEFAULT_TIME_LIMIT_SECONDS;
}

interface SearchMemorySettings {
  rememberSearchInput?: boolean;
  searchInputMemorySeconds?: number;
}

export class HiddenSearchMemory {
  private entry?: { text: string; hiddenAt: number; seconds: number };
  private timer?: ReturnType<typeof setTimeout>;

  clear(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.entry = undefined;
  }

  remember(text: string, settings: SearchMemorySettings): void {
    this.clear();
    if (settings.rememberSearchInput === false || !text.trim()) return;
    const seconds = timeLimitSeconds(settings.searchInputMemorySeconds);
    this.entry = { text, hiddenAt: Date.now(), seconds };
    this.timer = setTimeout(() => this.clear(), seconds * 1000);
  }

  take(settings: SearchMemorySettings): string | undefined {
    const entry = this.entry;
    this.clear();
    if (!entry || settings.rememberSearchInput === false) return;
    // Timers may have been suspended while the machine was asleep.
    const age = Date.now() - entry.hiddenAt;
    const limit = Math.min(
      entry.seconds,
      timeLimitSeconds(settings.searchInputMemorySeconds)
    );
    if (age >= 0 && age < limit * 1000) return entry.text;
  }
}
