import { BrowserWindow, ipcMain, screen, systemPreferences, Rectangle } from 'electron';
import { performance } from 'perf_hooks';
import { clamp, dragPosition, releaseAxis, stepAxis } from '@/common/utils/launcherSpring';
import localConfig from './initLocalConfig';
import winPosition from './getWinPosition';

const frameMS = 1000 / 60;
const limitsFor = (area: Rectangle, { width, height }: Rectangle) => ({
  x: { min: area.x, max: area.x + Math.max(0, area.width - width) },
  y: { min: area.y, max: area.y + Math.max(0, area.height - height) },
});

// Use the desktop's outer edges while the pointer is down, so adjacent displays
// can be crossed freely. Constrain the resting position to the drop display.
function desktopWorkArea(): Rectangle {
  const areas = screen.getAllDisplays().map(({ workArea }) => workArea);
  const x = Math.min(...areas.map((area) => area.x));
  const y = Math.min(...areas.map((area) => area.y));
  return {
    x, y,
    width: Math.max(...areas.map((area) => area.x + area.width)) - x,
    height: Math.max(...areas.map((area) => area.y + area.height)) - y,
  };
}

export function setupLauncherDrag(window: BrowserWindow) {
  const channel = 'launcher:drag';
  let springEnabled = true;
  let update: (() => void) | undefined;
  let settle: ((cancel?: boolean) => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = async () => {
    springEnabled = (await localConfig.getConfig())?.perf?.common?.launcherSpringDrag !== false;
  };
  const refreshSafely = () => { void refresh().catch(() => undefined); };
  refreshSafely();
  ipcMain.on('re-register', refreshSafely);

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    update = settle = undefined;
  };
  const move = (x: number, y: number) => {
    const [left, top] = window.getPosition();
    const next = [Math.round(x), Math.round(y)];
    if (left !== next[0] || top !== next[1]) window.setPosition(next[0], next[1]);
  };
  const remember = () => {
    const bounds = window.getBounds();
    const display = screen.getDisplayMatching(bounds);
    const edge = limitsFor(display.workArea, bounds);
    const x = clamp(bounds.x, edge.x.min, edge.x.max);
    const y = clamp(bounds.y, edge.y.min, edge.y.max);
    move(x, y);
    winPosition.setPosition(x, y, display.id);
  };
  const run = (tick: () => void) => {
    update = tick;
    const frame = () => {
      if (window.isDestroyed() || !window.isVisible()) return stop();
      if (update !== tick) return;
      tick();
      if (update === tick) timer = setTimeout(frame, frameMS);
    };
    timer = setTimeout(frame, frameMS);
  };
  const start = () => {
    stop();
    const origin = window.getBounds();
    const elastic = springEnabled && !systemPreferences.getAnimationSettings?.()?.prefersReducedMotion;
    const live = limitsFor(desktopWorkArea(), origin);
    const anchor = screen.getCursorScreenPoint();
    let last = anchor;
    let at = performance.now();
    let moved = false;
    let vx = 0;
    let vy = 0;
    const drag = () => {
      const point = screen.getCursorScreenPoint();
      const now = performance.now();
      const dt = Math.max(0.002, (now - at) / 1000);
      const mix = 1 - Math.exp(-dt * 20);
      vx += (clamp((point.x - last.x) / dt, -2400, 2400) - vx) * mix;
      vy += (clamp((point.y - last.y) / dt, -2400, 2400) - vy) * mix;
      last = point;
      at = now;
      const dx = point.x - anchor.x;
      const dy = point.y - anchor.y;
      moved ||= Math.hypot(dx, dy) >= 3;
      if (moved) move(dragPosition(origin.x + dx, live.x, elastic), dragPosition(origin.y + dy, live.y, elastic));
    };
    settle = (cancel) => {
      if (!cancel) drag();
      stop();
      if (!moved) return;
      const display = screen.getDisplayNearestPoint(last);
      const bounds = window.getBounds();
      const edges = limitsFor(display.workArea, bounds);
      const drop = (x: number, y: number) => {
        move(x, y);
        winPosition.setPosition(Math.round(x), Math.round(y), display.id);
      };
      if (!elastic || cancel) {
        drop(clamp(bounds.x, edges.x.min, edges.x.max), clamp(bounds.y, edges.y.min, edges.y.max));
        return;
      }
      let x = releaseAxis(bounds.x, vx, edges.x);
      let y = releaseAxis(bounds.y, vy, edges.y);
      const start = performance.now();
      let previous = start;
      run(() => {
        const now = performance.now();
        const dt = (now - previous) / 1000;
        previous = now;
        x = stepAxis(x, edges.x, dt);
        y = stepAxis(y, edges.y, dt);
        if (now - start > 620 || (Math.hypot(x.target - x.position, y.target - y.position) < 0.65 &&
            Math.hypot(x.velocity, y.velocity) < 9)) {
          stop();
          drop(x.target, y.target);
        } else {
          move(x.position, y.position);
        }
      });
    };
    run(drag);
  };
  const onDrag = (event, phase: string) => {
    if (event.sender !== window.webContents || !window.isVisible()) return;
    if (phase === 'start') start();
    else if (phase === 'finish') settle?.();
    else if (phase === 'cancel') settle?.(true);
  };
  const cancel = () => {
    if (!update) return;
    stop();
    if (!window.isDestroyed()) remember();
  };
  ipcMain.on(channel, onDrag);
  window.on('hide', cancel);
  window.on('blur', cancel);
  window.once('closed', () => {
    stop();
    ipcMain.removeListener(channel, onDrag);
    ipcMain.removeListener('re-register', refreshSafely);
  });
}
