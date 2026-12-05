export const DEFAULT_DETACH_SHORTCUT = 'CommandOrControl+D';

const keyPattern = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/;
const modifiers = ['CommandOrControl', 'Command', 'Control', 'Alt', 'Shift'];

const shortcutKey = (key: string, code: string) => {
  const normalized = key.toUpperCase();
  if (keyPattern.test(normalized)) return normalized;
  return /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1] || '';
};

export function getDetachShortcut(value: unknown): string {
  // Releases before this field was used stored Ctrl+D even on macOS.
  if (typeof value !== 'string' || value === 'Ctrl+D')
    return DEFAULT_DETACH_SHORTCUT;
  const parts = value.split('+');
  const key = parts.pop() || '';
  if (
    !parts.length ||
    !keyPattern.test(key) ||
    !parts.every((part) => modifiers.includes(part))
  )
    return DEFAULT_DETACH_SHORTCUT;
  return value;
}

export function matchesDetachShortcut(
  shortcut: string,
  input: {
    key: string;
    code: string;
    meta: boolean;
    control: boolean;
    alt: boolean;
    shift: boolean;
  },
  mac: boolean
): boolean {
  const parts = shortcut.split('+');
  const key = parts.pop();
  const primary = parts.includes('CommandOrControl');
  return (
    key === shortcutKey(input.key, input.code) &&
    input.meta === (parts.includes('Command') || (primary && mac)) &&
    input.control === (parts.includes('Control') || (primary && !mac)) &&
    input.alt === parts.includes('Alt') &&
    input.shift === parts.includes('Shift')
  );
}

export function recordDetachShortcut(event: KeyboardEvent): string | undefined {
  if (event.isComposing || event.repeat) return;
  const key = shortcutKey(event.key, event.code);
  if (!key || !(event.metaKey || event.ctrlKey || event.altKey)) return;
  const parts: string[] = [];
  if (event.metaKey) parts.push('Command');
  if (event.ctrlKey) parts.push('Control');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  return [...parts, key].join('+');
}
