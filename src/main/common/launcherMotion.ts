import { BrowserWindow } from 'electron';

type Intent = 'open' | 'close';
type MotionCommand = 'prepare' | 'enter' | 'exit' | 'reset';
type State = { revision: number; intent?: Intent; present: () => void };
const launchers = new WeakMap<BrowserWindow, State>();

function animate(window: BrowserWindow, command: MotionCommand, timeout: number): Promise<void> {
  if (window.isDestroyed() || window.webContents.isDestroyed()) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeout);
    window.webContents.executeJavaScript(`window.rubick?.animateLauncher?.(${JSON.stringify(command)})`)
      .catch(() => undefined).finally(() => { clearTimeout(timer); resolve(); });
  });
}

export function enableLauncherMotion(window: BrowserWindow, present = () => window.show()) {
  const state: State = { revision: 0, present };
  launchers.set(window, state);
  // Recover the normal content if another host surface shows the window directly.
  window.on('show', () => {
    if (window.isVisible() && !state.intent) void animate(window, 'reset', 40);
  });
}

export function launcherIsOpen(window: BrowserWindow) {
  const intent = launchers.get(window)?.intent;
  return intent ? intent === 'open' : window.isVisible() && window.isFocused();
}

export function showLauncher(window: BrowserWindow) {
  if (window.isDestroyed()) return;
  const state = launchers.get(window);
  if (!state) return window.show();
  const visible = window.isVisible();
  const reversing = visible && state.intent === 'close';
  const revision = ++state.revision;
  if (window.getBrowserView() || (visible && !reversing && state.intent !== 'open')) {
    state.intent = undefined;
    void animate(window, 'reset', 40);
    return state.present();
  }
  state.intent = 'open';
  void (async () => {
    if (!visible) await animate(window, 'prepare', 45);
    if (state.revision !== revision || window.isDestroyed()) return;
    state.present();
    await animate(window, 'enter', 245);
    if (state.revision === revision) state.intent = undefined;
  })();
}

export function hideLauncher(window: BrowserWindow, immediately = false) {
  if (window.isDestroyed()) return;
  const state = launchers.get(window);
  if (!state) return window.hide();
  if (immediately || !window.isVisible() || window.getBrowserView()) {
    state.revision += 1;
    state.intent = undefined;
    void animate(window, 'reset', 40);
    return window.hide();
  }
  if (state.intent === 'close') return;
  const revision = ++state.revision;
  state.intent = 'close';
  void animate(window, 'exit', 175).then(() => {
    if (state.revision !== revision || window.isDestroyed()) return;
    state.intent = undefined;
    window.hide();
  });
}
