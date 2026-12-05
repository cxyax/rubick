// node tests/caret-paste.smoke.cjs
// Exercise the macOS focus handoff without touching the real clipboard or sending OS keys.
const assert = require('assert/strict');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/main/common/caretPaste.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;

function fixture(platform = 'darwin') {
  const self = 100;
  const origin = 200;
  let foreground = origin;
  let showing = false;
  let focused = false;
  let clipboard = '示例\n第二行';
  let trusted = true;
  let notifications = 0;
  let appHides = 0;
  let keyTaps = 0;
  const requests = [];
  const restores = [];
  const win = Object.assign(new EventEmitter(), {
    isVisible: () => showing,
    isFocused: () => focused,
    isDestroyed: () => false,
    show() {
      showing = focused = true;
      foreground = self;
      this.emit('show');
      this.emit('focus');
    },
    blur() { focused = false; },
    hide() {
      showing = focused = false;
      this.emit('hide');
    },
  });
  const deps = {
    './launcherMotion': { hideLauncher: (window, immediate) => { assert(immediate); window.hide(); } },
    child_process: {
      execFile(file, args, { signal }, callback) {
        assert.equal(file, '/usr/bin/osascript');
        assert(args[3].includes('frontmostApplication.processIdentifier'));
        requests.push(() => {
          if (signal?.aborted) return callback(new Error('aborted'), '');
          const active = foreground;
          if (active === Number(args[4])) {
            foreground = Number(args[5]);
            restores.push(foreground);
          }
          callback(null, String(active));
        });
      },
    },
    electron: {
      app: { hide: () => { appHides += 1; } },
      BrowserWindow: { getFocusedWindow: () => focused ? win : null, getAllWindows: () => [win] },
      clipboard: { readText: () => clipboard },
      systemPreferences: { isTrustedAccessibilityClient: (prompt) => (assert.equal(prompt, false), trusted) },
      Notification: class {
        static isSupported() { return true; }
        show() { notifications += 1; }
      },
    },
    'uiohook-napi': {
      UiohookKey: { V: 1, Meta: 2 },
      uIOhook: {
        keyTap(key, modifiers) {
          assert.equal(key, 1);
          assert.deepEqual(Array.from(modifiers), [2]);
          assert.equal(foreground, origin);
          assert(!focused && !showing);
          keyTaps += 1;
        },
      },
    },
  };
  const exports = {};
  const timers = [];
  vm.runInNewContext(code, { exports, AbortController, require: (id) => deps[id], process: { platform, pid: self },
    setTimeout: (callback) => timers.push(callback) });
  const finishRequest = async () => { requests.shift()(); await Promise.resolve(); };
  const show = async () => {
    const activation = exports.activateLauncher(win, () => win.show());
    if (platform === 'darwin') {
      assert(!showing, 'Should capture the original app before focusing Rubick');
      await finishRequest();
    }
    await activation;
  };
  return {
    show, win, origin, requests, restores, timers, finishRequest,
    paste: (legacy = platform === 'darwin' ? () => assert.fail('macOS must not use the legacy sender') : undefined) =>
      exports.pasteFromLauncher(win, clipboard, legacy),
    foreground: (pid) => { foreground = pid; },
    copy: (text) => { clipboard = text; },
    denyPermission: () => { trusted = false; },
    keyTaps: () => keyTaps,
    notifications: () => notifications,
    appHides: () => appHides,
  };
}

async function run() {
  const success = fixture();
  await success.show();
  success.paste();
  assert(!success.win.isVisible());
  assert.equal(success.appHides(), 1);
  success.win.emit('show'); // macOS can deliver the earlier event after hiding.
  await success.finishRequest(); // The hidden app still owned activation, so request a handoff.
  assert.deepEqual(success.restores, [success.origin]);
  assert.equal(success.keyTaps(), 0);
  success.timers.shift()();
  await Promise.resolve();
  await success.finishRequest();
  assert.equal(success.keyTaps(), 1);

  for (const scenario of ['different app', 'changed clipboard', 'launcher reopened']) {
    const state = fixture();
    await state.show();
    state.paste();
    state.foreground(scenario === 'different app' ? 300 : state.origin);
    if (scenario === 'changed clipboard') state.copy('new clipboard');
    if (scenario === 'launcher reopened') state.win.show();
    await state.finishRequest();
    assert.equal(state.keyTaps(), 0, scenario);
    assert.equal(state.timers.length, 0, scenario);
    assert.equal(state.restores.length, 0, scenario);
  }

  const denied = fixture();
  denied.denyPermission();
  for (let i = 0; i < 2; i += 1) {
    denied.foreground(denied.origin);
    await denied.show();
    denied.paste();
    await denied.finishRequest();
    denied.timers.shift()();
    await Promise.resolve();
    await denied.finishRequest();
  }
  assert.deepEqual(denied.restores, [denied.origin, denied.origin]);
  assert.equal(denied.notifications(), 1);
  assert.equal(denied.requests.length, 0);
  assert.equal(denied.keyTaps(), 0);

  const noTarget = fixture();
  await noTarget.show();
  noTarget.win.hide(); // The previous session must not be reused on a programmatic show.
  noTarget.win.show();
  noTarget.paste();
  assert.equal(noTarget.requests.length, 0);
  assert.equal(noTarget.keyTaps(), 0);
  const windows = fixture('win32');
  await windows.show();
  windows.paste();
  assert(!windows.win.isVisible());
  assert.equal(windows.timers.length, 0, 'Copy-only must not schedule a blind Ctrl+V');
  await windows.show();
  let legacyTaps = 0;
  windows.paste(() => { legacyTaps += 1; });
  windows.timers.shift()();
  assert.equal(legacyTaps, 1);
  console.log('Passed: original-app handoff, native paste, focus/clipboard cancellation, permission, and copy-only fallback.');
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
