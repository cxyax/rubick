import { WINDOW_HEIGHT } from '../constans/common';

export type LauncherMode = 'icons' | 'list';
export const LAUNCHER_RESULT_LIMIT = 20;
export const LAUNCHER_DIGIT_LIMIT = 9;
export const LAUNCHER_CATEGORY_HEIGHT = 38;
export const launcherRowHeight = { icons: 69, list: 52 };
const WINDOW_MAX_HEIGHT = 620;

export function getLauncherColumns(width: number, mode: LauncherMode): number {
  return mode === 'list' ? 1 : Math.max(1, Math.min(8, Math.floor(width / 92)));
}

export default function getWindowHeight(
  count: number,
  mode: LauncherMode,
  columns: number,
  showCategories = false
): number {
  const header = WINDOW_HEIGHT + (showCategories ? LAUNCHER_CATEGORY_HEIGHT : 0);
  if (!count) return header + (showCategories ? launcherRowHeight.list : 0);
  const rows = Math.ceil(count / columns);
  return Math.min(
    header + 1 + rows * launcherRowHeight[mode],
    WINDOW_MAX_HEIGHT
  );
}
