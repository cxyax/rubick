import { execFile } from 'child_process';
import { app, BrowserWindow, clipboard, Notification, systemPreferences } from 'electron';
import { uIOhook, UiohookKey } from 'uiohook-napi';
import { hideLauncher } from './launcherMotion';

const macOS = process.platform === 'darwin';
const activeAppScript = `ObjC.import('AppKit');
function run(args) {
  const pid = $.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
  // An accessory app can remain the active app even with its launcher hidden.
  // Restore the saved app only if Rubick still owns activation.
  if (args.length === 2 && pid === Number(args[0])) {
    const target = $.NSRunningApplication.runningApplicationWithProcessIdentifier(Number(args[1]));
    if (!target.isNil()) target.activateWithOptions(0);
  }
  return pid;
}`;

// Only track the active application. Native paste uses its actual caret or selection
// without reading the field, moving the mouse, or approximating screen coordinates.
function frontmostPid(restoreTarget?: number, signal?: AbortSignal): Promise<number | undefined> {
  const args = ['-l', 'JavaScript', '-e', activeAppScript];
  if (restoreTarget !== undefined) args.push(String(process.pid), String(restoreTarget));
  return new Promise((resolve) => {
    execFile('/usr/bin/osascript', args, { timeout: 450, signal }, (error, stdout) => {
      const pid = error ? 0 : Number(stdout.trim());
      resolve(Number.isSafeInteger(pid) && pid > 0 ? pid : undefined);
    });
  });
}

type LauncherSession = {
  pid?: number;
  activation: number;
  pendingPaste?: AbortController;
};
const sessions = new WeakMap<BrowserWindow, LauncherSession>();

function sessionFor(window: BrowserWindow) {
  const existing = sessions.get(window);
  if (existing) return existing;
  const session: LauncherSession = { activation: 0 };
  sessions.set(window, session);
  window.on('hide', () => { session.pid = undefined; });
  const cancelIfVisible = () => {
    // macOS can deliver a queued show/focus event after the window was hidden.
    if (window.isVisible()) session.pendingPaste?.abort();
  };
  window.on('show', cancelIfVisible);
  window.on('focus', cancelIfVisible);
  window.on('closed', () => session.pendingPaste?.abort());
  return session;
}

/** Snapshot the target before a hotkey/menu action can focus Rubick. */
export async function activateLauncher(window: BrowserWindow, activate: () => void) {
  if (window.isDestroyed()) return;
  const session = sessionFor(window);
  const revision = ++session.activation;
  session.pendingPaste?.abort();
  if (macOS && !window.isFocused()) {
    const pid = await frontmostPid();
    if (window.isDestroyed() || revision !== session.activation) return;
    session.pid = pid !== process.pid ? pid : undefined;
  }
  activate();
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let permissionHintShown = false;

export function pasteFromLauncher(window: BrowserWindow, text: string, legacyPaste?: () => void) {
  const session = sessionFor(window);
  const target = session.pid;
  const hadFocus = window.isFocused();
  if (macOS && hadFocus) window.blur();
  hideLauncher(window, true);
  if (macOS && hadFocus && target !== undefined &&
      !BrowserWindow.getAllWindows().some((candidate) => candidate.isVisible())) {
    // Hiding the single window can leave the macOS app active with no key window.
    // Hide the app only when this won't also hide detached plugin windows.
    app.hide();
  }
  session.pendingPaste?.abort();
  if (!hadFocus) return;

  const pending = new AbortController();
  session.pendingPaste = pending;
  const canPaste = () => !pending.signal.aborted && !window.isDestroyed() && !window.isVisible() &&
    !BrowserWindow.getFocusedWindow() && clipboard.readText() === text;

  if (!macOS) {
    // Only callers that request legacy behavior paste without a foreground-app check.
    if (legacyPaste) setTimeout(() => { if (canPaste()) legacyPaste(); }, 80);
    return;
  }
  if (target === undefined) return;
  const trusted = systemPreferences.isTrustedAccessibilityClient(false);
  if (!trusted && !permissionHintShown && Notification.isSupported()) {
    permissionHintShown = true;
    new Notification({
      title: '已复制生成结果',
      body: '如需自动插入，请在「系统设置 → 隐私与安全性 → 辅助功能」中允许 Rubick。',
    }).show();
  }

  void (async () => {
    const deadline = Date.now() + 650;
    while (Date.now() < deadline && canPaste()) {
      const pid = await frontmostPid(target, pending.signal);
      if (!canPaste()) return;
      if (pid === target) {
        // Restore focus even without permission so the result can be pasted manually.
        if (trusted) uIOhook.keyTap(UiohookKey.V, [UiohookKey.Meta]);
        return;
      }
      // If the user moved to another app, don't paste there or pull them away.
      if (pid !== undefined && pid !== process.pid) return;
      await delay(55);
    }
  })().catch(() => undefined); // Text is already available for manual paste.
}
