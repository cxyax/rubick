// node_modules/.bin/electron tests/launcher-spaces.smoke.cjs (macOS)
// Uses disposable windows and does not switch Spaces or change Mission Control preferences.
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ts = require('typescript');
const { app, BrowserView, BrowserWindow, screen } = require('electron');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rubick-launcher-spaces-'));
app.setPath('userData', temp);
app.dock?.hide();
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, file);

async function wait(check, message) {
  const end = Date.now() + 4000;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  assert.fail(message);
}

async function run() {
  if (process.platform !== 'darwin') return console.log('Skipped: macOS window policy.');
  const { createLauncherPresenter } = require('../src/main/common/launcherPresenter');
  const { enableLauncherMotion, hideLauncher, showLauncher } = require('../src/main/common/launcherMotion');
  const win = new BrowserWindow({ width: 800, height: 60, frame: false, show: false, skipTaskbar: true });
  const other = new BrowserWindow({ show: false });
  try {
    enableLauncherMotion(win, createLauncherPresenter(win));
    assert(win.isVisibleOnAllWorkspaces() && !win.isVisible(), 'Set policy while the launcher is still hidden');
    assert(!other.isVisibleOnAllWorkspaces(), 'Other windows should retain their own Space');
    await win.loadURL('data:text/html,<input autofocus placeholder="Rubick window test">');
    const reveal = async () => {
      showLauncher(win);
      await wait(() => win.isVisible() && win.isFocused(), 'Launcher did not accept focus after being shown');
      assert(win.isVisibleOnAllWorkspaces());
      assert.equal(screen.getDisplayMatching(win.getBounds()).id, screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id);
    };
    await reveal();
    hideLauncher(win);
    await wait(() => !win.isVisible(), 'Animated hide did not finish');
    assert(win.isVisibleOnAllWorkspaces(), 'Hiding must not return the launcher to its previous Space');
    // Clipboard paste can hide the whole accessory app, not just the window.
    app.hide();
    await wait(() => app.isHidden(), 'Accessory app did not hide');
    await reveal();
    hideLauncher(win, true);
    win.setBrowserView(new BrowserView());
    await reveal(); // Plugin hosts use the non-animated branch.
    assert(!other.isVisibleOnAllWorkspaces());
    console.log('Passed: native macOS workspace policy, cursor display, keyboard focus, animated reopen, app hide and plugin-host reveal.');
  } finally {
    win.destroy();
    other.destroy();
  }
}

app.whenReady().then(run).then(() => {
  fs.rmSync(temp, { recursive: true, force: true });
  app.exit(0);
}).catch(error => {
  console.error(error);
  fs.rmSync(temp, { recursive: true, force: true });
  app.exit(1);
});
