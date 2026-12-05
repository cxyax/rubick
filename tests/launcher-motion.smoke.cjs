// node tests/launcher-motion.smoke.cjs
const assert = require('assert/strict');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const exportsForTest = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/main/common/launcherMotion.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsForTest, setTimeout, clearTimeout });
const { enableLauncherMotion, launcherIsOpen, showLauncher, hideLauncher } = exportsForTest;

const presenterCode = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/main/common/launcherPresenter.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText;
function presenterFor(platform) {
  const exports = {};
  vm.runInNewContext(presenterCode, { exports, process: { platform }, require: (id) => {
    assert.equal(id, './getWinPosition');
    return { default: { getPosition: () => ({ x: -840, y: 120 }) } };
  } });
  return exports.createLauncherPresenter;
}

const outbox = [];
const nativeCalls = [];
let visible = false;
const window = Object.assign(new EventEmitter(), {
  isDestroyed: () => false,
  isVisible: () => visible,
  isFocused: () => visible,
  getBrowserView: () => null,
  isMinimized: () => false,
  setVisibleOnAllWorkspaces(on, options) { nativeCalls.push(['spaces', on, options.visibleOnFullScreen, options.skipTransformProcessType]); },
  setPosition(x, y, animate) { nativeCalls.push(['position', x, y, animate]); },
  show() { nativeCalls.push(['show']); if (!visible) { visible = true; this.emit('show'); } },
  hide() { visible = false; this.emit('hide'); },
  webContents: {
    isDestroyed: () => false,
    executeJavaScript: (source) => new Promise((resolve) => outbox.push([source.match(/"(\w+)"/)[1], resolve])),
  },
});
const flush = () => new Promise((resolve) => setImmediate(resolve));
const complete = async (command) => {
  const [actual, resolve] = outbox.shift();
  assert.equal(actual, command);
  resolve();
  await flush();
};

async function run() {
  enableLauncherMotion(window, presenterFor('darwin')(window));
  showLauncher(window);
  assert.deepEqual(nativeCalls, [['spaces', true, true, true]], 'Do not activate the window during animation preparation');
  assert(!visible && launcherIsOpen(window)); // Wait until the renderer has set its hidden style.
  await complete('prepare');
  assert(visible);
  assert.deepEqual(nativeCalls.slice(1), [['position', -840, 120, false], ['show']], 'Position on the cursor display before focusing');
  await complete('enter');
  hideLauncher(window);
  assert(visible && !launcherIsOpen(window));
  showLauncher(window);
  await complete('exit');
  assert(visible && launcherIsOpen(window), 'Old exit must not hide a reopened window');
  await complete('enter');
  hideLauncher(window);
  await complete('exit');
  assert(!visible);

  showLauncher(window);
  hideLauncher(window, true); // External paste needs actual focus handoff, without an animation.
  await complete('prepare');
  await complete('reset');
  assert(!visible && !launcherIsOpen(window));
  assert.equal(nativeCalls.filter(([call]) => call === 'spaces').length, 1, 'Do not change Space membership during show/hide');
  for (const platform of ['win32', 'linux']) {
    let shows = 0;
    presenterFor(platform)({ show: () => { shows++; } })();
    assert.equal(shows, 1, 'Non-macOS presenter should only show the window');
  }
  console.log('Passed: lifetime Space policy, placement before focus, entrance preparation, reversible transitions and immediate paste handoff.');
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
