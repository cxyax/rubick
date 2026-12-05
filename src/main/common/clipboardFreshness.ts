import { spawn, ChildProcess, SpawnOptions } from 'child_process';
import { BrowserWindow, ipcMain } from 'electron';
import readline from 'readline';
import path from 'path';
import { ClipboardFreshness } from '@/common/utils/clipboardAutoPaste';
import { DEFAULT_TIME_LIMIT_SECONDS, timeLimitSeconds } from '@/common/utils/launcherMemory';
import localConfig from './initLocalConfig';

// Poll metadata only; neither helper reads, hashes, nor saves clipboard contents.
const macWatcher = String.raw`ObjC.import('AppKit');
const out = $.NSFileHandle.fileHandleWithStandardOutput;
const clipboard = $.NSPasteboard.generalPasteboard;
while (true) {
  const sample = String(clipboard.changeCount) + ' ' + Date.now() + '\n';
  out.writeData($(sample).dataUsingEncoding($.NSUTF8StringEncoding));
  $.NSThread.sleepForTimeInterval(0.15);
}`;
const windowsWatcher = `
$ErrorActionPreference = 'Stop'
Add-Type -Namespace Rubick -Name Clipboard -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern uint GetClipboardSequenceNumber();
'@
while ($true) {
  $revision = [Rubick.Clipboard]::GetClipboardSequenceNumber()
  $timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  [Console]::WriteLine("$revision $timestamp")
  Start-Sleep -Milliseconds 150
}`;

function watchClipboard(): ChildProcess | undefined {
  const options: SpawnOptions = { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] };
  if (process.platform === 'darwin') {
    return spawn('/usr/bin/osascript', ['-l', 'JavaScript', '-e', macWatcher], options);
  }
  if (process.platform === 'win32') {
    const powershell = path.join(process.env.SystemRoot || String.raw`C:\Windows`, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    return spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', windowsWatcher], options);
  }
}

const freshnessChannel = 'launcher:clipboard-recent';
export function setupClipboardFreshness(window: BrowserWindow) {
  let watcher: ChildProcess | undefined;
  let seconds = DEFAULT_TIME_LIMIT_SECONDS;
  let tracker = new ClipboardFreshness();
  const waiting = new Map<(recent: boolean) => void, number>();
  const finish = (recent: boolean, sampledAt = Infinity) => {
    for (const [resume, requestedAt] of waiting) {
      if (sampledAt >= requestedAt) resume(recent);
    }
  };
  const stop = () => {
    const previous = watcher;
    watcher = undefined;
    previous?.kill();
    tracker = new ClipboardFreshness();
    finish(false);
  };
  const refresh = async () => {
    const common = (await localConfig.getConfig())?.perf?.common;
    if (window.isDestroyed()) return;
    seconds = timeLimitSeconds(common?.clipboardAutoPasteSeconds);
    if (common?.autoPast !== true) return stop();
    if (watcher) return;
    const child = watchClipboard();
    if (!child?.stdout) return;
    watcher = child;
    const lines = readline.createInterface({ input: child.stdout });
    lines.on('line', (line) => {
      if (watcher !== child) return;
      const match = /^(\d+) (\d{13})$/.exec(line);
      if (!match) return;
      const sampledAt = Number(match[2]);
      tracker.observe(match[1], sampledAt);
      finish(tracker.isRecent(seconds, Date.now()), sampledAt);
    });
    const closed = () => { lines.close(); if (watcher === child) stop(); };
    child.on('error', closed);
    child.once('close', closed);
  };
  const refreshSafely = () => { void refresh().catch(stop); };
  refreshSafely();
  ipcMain.on('re-register', refreshSafely);
  ipcMain.handle(freshnessChannel, (event) => {
    if (event.sender !== window.webContents || !window.isVisible() || !watcher) return false;
    // Wait for a post-invocation sample, including a copy just before the hotkey.
    return new Promise<boolean>((resolve) => {
      const resume = (recent: boolean) => {
        clearTimeout(timeout);
        waiting.delete(resume);
        resolve(recent);
      };
      const timeout = setTimeout(() => resume(false), 500);
      waiting.set(resume, Date.now());
    });
  });
  window.once('closed', () => {
    stop();
    ipcMain.removeListener('re-register', refreshSafely);
    ipcMain.removeHandler(freshnessChannel);
  });
}
