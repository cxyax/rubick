// Run with: node_modules/.bin/electron tests/utools-import.smoke.cjs
// Uses synthetic archives and an isolated Electron profile; never loads installed uTools code.
const assert = require('assert').strict;
const fs = require('fs');
const originalFs = require('original-fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const { pathToFileURL } = require('url');
const { app, BrowserWindow, ipcMain } = require('electron');
const asar = require('@electron/asar');
const ts = require('typescript');
const remoteMain = require('@electron/remote/main');

const repo = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rubick-import-smoke-'));
const appData = path.join(temp, 'appData');
const userData = path.join(temp, 'userData');
const source = path.join(appData, 'uTools', 'plugins');
fs.mkdirSync(source, { recursive: true });
fs.mkdirSync(userData);
app.setPath('appData', appData);
app.setPath('userData', userData);
app.on('window-all-closed', () => undefined);
global.__static = process.env.RUBICK_TEST_STATIC || path.join(repo, 'public');

const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...rest) {
  return resolve.call(
    this,
    id.startsWith('@/') ? path.join(repo, 'src', id.slice(2)) : id,
    ...rest
  );
};
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(
    ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    filename
  );
};

const installed = [];
global.LOCAL_PLUGINS = { getLocalPlugins: () => installed };
const {
  scanUtoolsPlugins,
  importFromUtools,
  removeImportedUtoolsPlugin,
} = require('../src/common/utils/importUtools');
const { PLUGIN_INSTALL_DIR } = require('../src/common/constans/main');
const {
  getUtoolsPluginFolder,
  utoolsPluginFolders,
} = require('../src/common/utils/pluginResources');
const {
  matchesTextCommand,
  matchesFilesCommand,
} = require('../src/common/utils/pluginCommands');
const {
  isFolderPath,
  resolveFolderInput,
} = require('../src/common/utils/folderInput');
const createRunner = require('../src/main/browsers/runner').default;
const register = (plugin, replacing) => {
  if (!replacing) installed.push(plugin);
  else installed[installed.findIndex((item) => item.name === plugin.name)] = plugin;
};

async function archive(id, manifest, files = {}) {
  const staging = path.join(temp, id);
  const content = { 'plugin.json': JSON.stringify(manifest), ...files };
  for (const [name, body] of Object.entries(content)) {
    const file = path.join(staging, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
  const dest = path.join(source, id + '.asar');
  await asar.createPackage(staging, dest);
  return dest;
}

async function eventually(check) {
  const until = Date.now() + 5000;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Timed out waiting for plugin renderer');
}

const makeManifest = (name, title, extra = {}) => ({
  name,
  pluginName: title,
  features: [{ code: 'open', cmds: [title] }],
  ...extra,
});

async function run() {
  assert.equal(
    resolveFolderInput('"~/Folder #1"', temp),
    path.join(temp, 'Folder #1')
  );
  assert.equal(
    resolveFolderInput(pathToFileURL(temp).href, os.homedir()),
    temp
  );
  for (const query of ['/', '/Applications', '/Library/Application Support']) {
    assert.equal(isFolderPath(query), true, query);
  }
  for (const query of ['a', 'go', 'qw', '前往文件夹', 'relative/path', '~/Downloads', 'file:///tmp', 'https://example.com', ' /tmp']) {
    assert.equal(isFolderPath(query), false, query);
  }
  assert.throws(() => resolveFolderInput('relative', temp));
  assert.equal(
    matchesTextCommand({ type: 'regex', match: '/^abc$/i' }, 'ABC'),
    true
  );
  assert.equal(
    matchesTextCommand({ type: 'regex', match: '/[/' }, 'abc'),
    false
  );
  assert.equal(matchesTextCommand({ type: 'over', minLength: 3 }, 'ab'), false);
  const files = [{ isFile: true, name: 'FILE.JSON' }];
  assert.equal(
    matchesFilesCommand(
      { type: 'files', fileType: 'file', match: '/\\.json$/i' },
      files
    ),
    true
  );
  assert.equal(
    matchesFilesCommand(
      { type: 'files', extensions: ['json'], maxLength: 1 },
      files.concat(files)
    ),
    false
  );
  assert.equal(
    matchesFilesCommand({ type: 'files', fileType: 'file' }, [
      { isDirectory: true, name: 'folder' },
    ]),
    false
  );

  const first = await archive(
    'ui',
    makeManifest('ui-fixture', 'Fixture UI', {
      main: 'pages/space #1.html',
      preload: 'preload/index.js',
      pluginSetting: { height: 200 },
      features: [
        {
          code: 'open',
          cmds: ['Fixture UI', { type: 'window', label: 'Foreground window' }],
        },
      ],
    }),
    {
      'pages/space #1.html':
        '<!doctype html><html><body>fixture UI</body></html>',
      'pages/child.html':
        '<!doctype html><html><body>child fixture</body></html>',
      'preload/index.js':
        "window.ran = []; utools.onPluginReady(() => window.ran.push('ready')); utools.onPluginEnter(({ payload }) => window.ran.push(payload));",
      'preload/child.js': 'window.childHasHostApi = !!utools.getAppVersion();',
    }
  );
  fs.mkdirSync(first + '.unpacked');
  fs.writeFileSync(path.join(first + '.unpacked', 'fixture.txt'), 'unchanged');
  const original = originalFs.readFileSync(first);

  await archive(
    'lite',
    makeManifest('lite-fixture', 'Fixture List', { preload: 'preload.js' }),
    {
      'preload.js':
        "window.exports = { open: { mode: 'list', args: { enter: (action, done) => done([{title: action.payload}]), search: (action, query, done) => done([{title: action.payload + ' / ' + query}]), select: (action, item) => { window.selected = [action.payload, item.title]; } } } };",
    }
  );
  await archive(
    'official-dev',
    makeManifest('developer', 'uTools 开发者工具', { main: 'index.html' }),
    { 'index.html': '' }
  );
  await archive(
    'missing',
    makeManifest('missing', 'Missing entry', { main: 'missing.html' })
  );
  await archive(
    'foreign',
    makeManifest('foreign', 'Different OS', {
      main: 'index.html',
      platform: ['not-this-os'],
    }),
    { 'index.html': '' }
  );

  const initial = await scanUtoolsPlugins();
  assert.equal(initial.length, 4);
  assert(!initial.some(({ id }) => id === 'official-dev.asar'));
  const isStatus = (id, status) =>
    initial.find((x) => x.id === id + '.asar').status === status;
  assert(isStatus('ui', 'available'));
  assert(isStatus('lite', 'available'));
  assert(isStatus('missing', 'blocked'));
  assert(isStatus('foreign', 'blocked'));
  assert.equal(initial.find((x) => x.id === 'ui.asar').warnings.length, 2);
  assert.deepEqual((await importFromUtools([], register)).imported, []);
  assert.deepEqual(
    await importFromUtools(['ui.asar', 'official-dev.asar'], register),
    {
      imported: ['Fixture UI'],
      reimported: [],
      skipped: [],
      failed: [],
    }
  );
  const [plugin] = installed;
  assert.equal(installed.length, 1);
  assert.deepEqual(plugin.features[0].cmds, ['Fixture UI']);
  const target = getUtoolsPluginFolder(PLUGIN_INSTALL_DIR, plugin.name);
  assert.equal(path.basename(path.dirname(target)), 'imported');
  assert.equal(
    fs.readFileSync(
      path.join(target, plugin.archiveFile + '.unpacked', 'fixture.txt'),
      'utf8'
    ),
    'unchanged'
  );
  assert(original.equals(originalFs.readFileSync(first)));
  assert.deepEqual((await importFromUtools(['ui.asar'], register)).skipped, [
    'Fixture UI',
  ]);
  assert.equal(
    (await importFromUtools(['../ui.asar', 'missing.asar'], register)).failed
      .length,
    2
  );
  assert.deepEqual((await importFromUtools(['lite.asar'], register)).imported, [
    'Fixture List',
  ]);
  assert.equal(
    (await scanUtoolsPlugins()).filter((x) => x.status === 'reimport').length,
    2
  );

  remoteMain.initialize();
  const runner = createRunner();
  const main = new BrowserWindow({ show: false, width: 800, height: 600 });
  await main.loadURL(
    'data:text/html,<script>window.pluginLoaded=()=>{};window.pluginLoadFailed=()=>{window.failed=true;}</script>'
  );
  ipcMain.on('msg-trigger', (event, arg) => {
    if (arg.type === 'createUtoolsBrowserWindow') {
      event.returnValue = runner.createUtoolsChild(
        event.sender,
        arg.data.url,
        arg.data.options
      );
    } else if (arg.type === 'setExpendHeight') {
      main.setContentSize(800, arg.data);
      event.returnValue = true;
    } else {
      event.returnValue = undefined;
    }
  });

  runner.init(
    {
      ...plugin,
      ext: { code: 'open', type: 'regex', payload: 'actual input' },
    },
    main
  );
  const ui = runner.getView().webContents;
  await eventually(() =>
    ui.executeJavaScript("window.ran?.join(',') === 'ready,actual input'")
  );
  assert(ui.getURL().endsWith('/pages/space%20%231.html'));
  assert.equal(main.getContentSize()[1], 260);
  const childId = await ui.executeJavaScript(
    "utools.createBrowserWindow('pages/child.html', { show: false, webPreferences: { preload: 'preload/child.js' } }).id"
  );
  const child = BrowserWindow.fromId(childId);
  await eventually(() =>
    child.webContents.executeJavaScript('window.childHasHostApi === true')
  );
  child.destroy();

  runner.removeView(main);
  await eventually(() => ui.isDestroyed());

  // A new uTools package can overwrite the same source ASAR path. Rubick must
  // read its fresh manifest and give Electron a new local path for the new copy.
  const oldArchive = path.join(target, plugin.archiveFile);
  fs.rmSync(first + '.unpacked', { recursive: true });
  await archive('ui', makeManifest('ui-fixture', 'Fixture UI 2', {
    version: '2.0.0', main: 'updated.html',
  }), { 'updated.html': '<!doctype html><p>Updated fixture</p>' });
  const updatedSource = originalFs.readFileSync(first);
  const replacement = (await scanUtoolsPlugins()).find((entry) => entry.id === 'ui.asar');
  assert.equal(replacement.status, 'reimport');
  assert.equal(replacement.version, '2.0.0');
  const busy = await importFromUtools(['ui.asar'], register, ['ui.asar'], () => true);
  assert.equal(busy.failed.length, 1);
  const failed = await importFromUtools(['ui.asar'], () => { throw new Error('registry write failed'); }, ['ui.asar']);
  assert.match(failed.failed[0].reason, /registry write failed/);
  assert(original.equals(originalFs.readFileSync(oldArchive)));
  assert.equal(installed[0], plugin);
  const reimport = await importFromUtools(['ui.asar'], register, ['ui.asar']);
  assert.deepEqual(reimport.reimported, ['Fixture UI 2']);
  const updated = installed[0];
  assert.equal(installed.length, 2);
  assert.equal(updated.name, plugin.name);
  assert.equal(updated.version, '2.0.0');
  assert(!originalFs.existsSync(oldArchive) && !fs.existsSync(oldArchive + '.unpacked'));
  assert(updatedSource.equals(originalFs.readFileSync(first)));
  runner.init(updated, main);
  await eventually(() => runner.getView().webContents.executeJavaScript(
    "document.body.textContent.includes('Updated fixture')"
  ));
  const updatedUI = runner.getView().webContents;
  runner.removeView(main);
  await eventually(() => updatedUI.isDestroyed());

  // Same identity in the registry is not enough: only an imported uTools
  // record may be replaced, not an npm or developer install.
  installed[0] = { ...updated, source: 'npm' };
  const collision = await importFromUtools(['ui.asar'], register, ['ui.asar']);
  assert.equal(collision.failed.length, 1);
  assert(originalFs.existsSync(path.join(target, updated.archiveFile)));
  installed[0] = updated;

  const lite = installed[1];
  // Simulate a copy made before the isolated import directory existed.
  const [current, legacy] = utoolsPluginFolders(PLUGIN_INSTALL_DIR, lite.name);
  fs.mkdirSync(path.dirname(legacy), { recursive: true });
  fs.renameSync(current, legacy);
  originalFs.renameSync(path.join(legacy, lite.archiveFile), path.join(legacy, 'plugin.asar'));
  runner.init(
    {
      ...lite,
      archiveFile: undefined,
      tplPath: pathToFileURL(path.join(global.__static, 'tpl/index.html')).href,
      ext: { code: 'open', type: 'regex', payload: 'initial context' },
    },
    main
  );
  const liteContents = runner.getView().webContents;
  await eventually(() =>
    liteContents.executeJavaScript(
      "document.body.textContent.includes('initial context')"
    )
  );
  await runner.executeHooks('SubInputChange', { text: 'search' });
  await eventually(() =>
    liteContents.executeJavaScript(
      "document.body.textContent.includes('initial context / search')"
    )
  );
  await liteContents.executeJavaScript(
    "document.querySelector('.template-option').click()"
  );
  assert.deepEqual(await liteContents.executeJavaScript('window.selected'), [
    'initial context',
    'initial context / search',
  ]);
  runner.removeView(main);
  await eventually(() => ui.isDestroyed() && liteContents.isDestroyed());
  main.destroy();
  assert.deepEqual((await importFromUtools(['lite.asar'], register, ['lite.asar'])).reimported, ['Fixture List']);
  assert(!fs.existsSync(legacy) && fs.existsSync(current));
  await removeImportedUtoolsPlugin(plugin.name);
  await removeImportedUtoolsPlugin(lite.name);
  assert(!fs.existsSync(target) && !fs.existsSync(current));
  assert(updatedSource.equals(originalFs.readFileSync(first)));
  console.log(
    'Passed: selective scan/import, transactional reimport, legacy paths, typed triggers, UI/preload/child windows and list template.'
  );
}

app
  .whenReady()
  .then(run)
  .then(() => {
    fs.rmSync(temp, { recursive: true, force: true });
    app.exit(0);
  })
  .catch((error) => {
    console.error(error);
    fs.rmSync(temp, { recursive: true, force: true });
    app.exit(1);
  });
