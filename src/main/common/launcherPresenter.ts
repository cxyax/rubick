import type { BrowserWindow } from 'electron';
import winPosition from './getWinPosition';

/** Native presentation of the main launcher only, not detached plugin windows. */
export function createLauncherPresenter(window: BrowserWindow): () => void {
  if (process.platform !== 'darwin') return () => window.show();

  // Rubick is already an LSUIElement (Dock-hidden in development). Keep the
  // launcher on every Space, even while hidden; toggling this during activation
  // lets macOS take the user back to the Space where it was last focused.
  window.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  });

  return () => {
    if (!window.isVisible() || !window.isFocused()) {
      const { x, y } = winPosition.getPosition();
      window.setPosition(x, y, false);
    }
    if (window.isMinimized()) window.restore();
    // show() orders and focuses this window. Don't focus the hidden window
    // first, or activate the whole app with a detached window on another Space.
    window.show();
  };
}
