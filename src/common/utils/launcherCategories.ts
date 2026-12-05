export const SEARCH_CATEGORIES = ['all', 'app', 'file', 'folder', 'plugin'] as const;
export type SearchCategory = typeof SEARCH_CATEGORIES[number];
export type ResultCategory = Exclude<SearchCategory, 'all'>;

// Only registered local-launch targets need classification. The OS app catalog
// already knows that its entries are apps, including aliases and shortcuts.
export function localTargetCategory(
  target: string,
  platform: string,
  info?: { isDirectory(): boolean; mode: number }
): ResultCategory {
  if (platform === 'darwin' && /\.(app|prefPane)\/?$/i.test(target)) return 'app';
  if (info?.isDirectory()) return 'folder';
  if (platform === 'win32' && /\.(exe|com|lnk|appref-ms)$/i.test(target)) return 'app';
  if (platform === 'linux' && (/\.desktop$/i.test(target) || ((info?.mode ?? 0) & 0o111) !== 0)) return 'app';
  return 'file';
}
