// Build with electron:build --skipElectronBuild, then run:
// node_modules/.bin/electron tests/utools-compat.smoke.cjs /path/to/output/bundled
// Only synthetic plugins, a loopback web page, and an isolated Rubick profile.
const assert = require('assert').strict;
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const Module = require('module');
const { EventEmitter } = require('events');
const { PassThrough } = require('stream');
const { app, BrowserWindow, clipboard, ipcMain, Menu, protocol, webContents } = require('electron');
const asar = require('@electron/asar');
const remoteMain = require('@electron/remote/main');
const ts = require('typescript');

const repo = path.resolve(__dirname, '..');
const bundle = path.resolve(process.argv[2] || '.');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rubick-compat-smoke-'));
const appData = path.join(temp, 'appData');
const userData = path.join(temp, 'userData');
const source = path.join(appData, 'uTools', 'plugins');
fs.mkdirSync(source, { recursive: true });
fs.mkdirSync(userData);
app.setPath('appData', appData);
app.setPath('userData', userData);
app.on('window-all-closed', () => undefined);
app.dock?.hide();
global.__static = path.join(repo, 'public');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { secure: true, standard: true } }]);
let win;

const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...rest) {
  return resolve.call(this, id.startsWith('@/') ? path.join(repo, 'src', id.slice(2)) : id, ...rest);
};
let clipboardSource;
const load = Module._load;
Module._load = function (id, parent, ...rest) {
  if (id === 'child_process' && parent?.filename === path.join(repo, 'src/main/common/clipboardFreshness.ts')) {
    return { spawn() {
      const child = clipboardSource = new EventEmitter();
      child.stdout = new PassThrough();
      child.kill = () => { child.stdout.end(); child.emit('close'); clipboardSource = undefined; };
      return child;
    } };
  }
  if (parent?.filename === path.join(repo, 'src/main/common/api.ts')) {
    if (id === '../index') return { __esModule: true, default: { windowCreator: { getWindow: () => win } } };
    if (id === '../browsers') return {
      runner: require('../src/main/browsers/runner').default,
      detach: require('../src/main/browsers/detach').default,
    };
  }
  return load.call(this, id, parent, ...rest);
};
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, file);

async function wait(check, label) {
  const end = Date.now() + 6500;
  let lastError;
  while (Date.now() < end) {
    try { if (await check()) return; } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(label + (lastError ? ': ' + lastError.message : ''));
}

async function archive(id, manifest, files = {}) {
  const dir = path.join(temp, 'src-' + id);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, value] of Object.entries({
    'plugin.json': JSON.stringify({ logo: 'logo.png', main: 'index.html', ...manifest }),
    'logo.png': fs.readFileSync(path.join(__static, 'logo.png')),
    'index.html': '<!doctype html><p>Fixture</p>',
    ...files,
  })) fs.writeFileSync(path.join(dir, file), value);
  await asar.createPackage(dir, path.join(source, id + '.asar'));
}

const fixture = (name, version, features) => ({ name, pluginName: name, version, features });
const text = (code, title = code) => ({ code, cmds: [title] });
const registry = () => global.LOCAL_PLUGINS;
const installed = (id) => registry().getLocalPlugins().find((p) => p.sourcePluginName === id);

async function run() {
  assert(fs.existsSync(path.join(bundle, 'index.html')), 'Pass the directory containing the built launcher');
  const api = require('../src/main/common/api').default;
  const config = require('../src/main/common/initLocalConfig').default;
  require('../src/common/utils/localPlugin');
  const server = http.createServer((_request, reply) => reply.end('<!doctype html><title>Local guest</title>'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const guestUrl = 'http://127.0.0.1:' + server.address().port + '/';

  await archive('random', fixture('zrzh7c4c', '3.0.2', [text('setting', '随机数据设置')]), {
    'index.html': '<!doctype html><script>utools.onPluginEnter(action => window.action = action)</script>',
  });
  await archive('notes', fixture('notes', '1.15.0', [text('notes')]), {
    'index.html': '<!doctype html><script>window.versionWhenLoading = utools.getAppVersion();</script>',
  });
  await archive('rename', fixture('rename', '2.2.1', [text('rename')]), {
    'index.html': '<!doctype html><script>window.versionWhenLoading = utools.getAppVersion();</script>',
  });
  await archive('text', fixture('text-fixture', '1.0.0', [
    { code: 'parse', cmds: [{ type: 'regex', label: '解析 JSON', match: '/^\\s*\\{/' }] },
    { code: 'translate', cmds: [{ type: 'over', label: '翻译文本' }] },
  ]), {
    'index.html': '<!doctype html><script>utools.onPluginEnter(action => window.action = action); window.versionWhenLoading = utools.getAppVersion();</script>',
  });
  await archive('variable', {
    ...fixture('a26fe14e', '1.0.2', [
      { code: 'to', cmds: [{ type: 'over', label: '将变量名转换为' }] },
      text('form', '变量'),
    ]),
    main: '', preload: 'preload.js',
  }, {
    'preload.js': `
      const rows = (name) => [
        { title: name?.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()) },
        ...Array.from({ length: 8 }, (_, index) => ({ title: name ? name + index : '' })),
        { title: '', description: 'Blank output' },
      ];
      const select = () => utools.simulateKeyboardTap('v', 'command');
      window.exports = {
        to: { mode: 'list', args: {
          placeholder: '目标类型 or 新变量名', select,
          enter: ({ payload }, done) => done(rows(payload)),
          search: ({ payload }, query, done) => done(query === 'snake' ? [{ title: payload }] : rows(payload)),
        } },
        form: { mode: 'list', args: {
          placeholder: '输入变量名', select,
          search: (_action, query, done) => done(rows(query)),
        } },
      };
    `,
  });
  await archive('hub', { ...fixture('translatehub', '1.3.13', [text('open')]), preload: 'preload.js' }, {
    'preload.js': `
      const { ipcRenderer } = require('electron');
      utools.onPluginReady(() => {
        window.hub = utools.createBrowserWindow('child.html', { show: false, webPreferences: { webviewTag: true } });
      });
      utools.onPluginEnter(({ payload }) => {
        window.hubPayload = payload;
        window.hub.webContents.executeJavaScript('window.bridge.translate(' + JSON.stringify(payload) + ')');
        utools.outPlugin();
      });
      ipcRenderer.on('pin', (_event, value) => { window.pin = value; });
      ipcRenderer.on('close', () => window.hub.destroy());
    `,
    'child.html': `<!doctype html><webview id="guest" src="${guestUrl}" nodeintegration></webview>
      <script>setTimeout(() => { window.bridge = { translate(text) { window.received = text; } } }, 140);</script>`,
  });
  const ids = ['random.asar', 'notes.asar', 'rename.asar', 'text.asar', 'variable.asar', 'hub.asar'];
  const imported = await registry().importFromUtools(ids);
  assert.equal(imported.imported.length, ids.length, JSON.stringify(imported.failed));

  await config.init();
  const settings = await config.getConfig();
  Object.assign(settings.perf.common, { launcherMode: 'list', hideOnBlur: false, autoPast: false });
  await config.setConfig(settings);
  const commandDoc = (code, explain, wakeWord, feature) => ({
    _id: code, data: { code, explain, content: 'fixture', cmds: [wakeWord], feature },
  });
  await api.dbBulkDocs({ data: { docs: [
    commandDoc('cmd-address', '随机生成国内地址', '地址', true),
    commandDoc('cmd-phone', '随机生成手机号', '手机号', false),
    commandDoc('cmd-other', 'Not this plugin', 'other', true),
    { _id: 'commands-order-storage', value: ['cmd-address', 'cmd-phone'] },
    { _id: 'global-only', value: 'untouched' },
  ] } });
  const random = installed('zrzh7c4c');
  registry().updatePlugin({ ...random, features: [...random.features, text('cmd-phone', '手机号')] });

  remoteMain.initialize();
  protocol.registerFileProtocol('app', (request, reply) => reply({ path: path.join(bundle, decodeURIComponent(new URL(request.url).pathname)) }));
  fs.symlinkSync(path.join(repo, 'node_modules'), path.join(temp, 'node_modules'), 'junction');
  const preload = path.join(temp, 'launcher-preload.cjs');
  fs.writeFileSync(preload, `window.__dirname = ${JSON.stringify(__static)}; require(${JSON.stringify(path.join(__static, 'preload.js'))});`);
  win = new BrowserWindow({ show: false, frame: false, roundedCorners: false,
    transparent: process.platform === 'darwin', width: 800, height: 60, webPreferences: {
    contextIsolation: false, nodeIntegration: true, webSecurity: false, preload, backgroundThrottling: false,
  } });
  const js = (source) => win.webContents.executeJavaScript(source);
  remoteMain.enable(win.webContents);
  api.init(win);
  let menu;
  Menu.prototype.popup = function () { menu = this; };
  const quickEntries = async () => {
    menu = undefined;
    await js('document.querySelector(".runtime-menu-button").click()');
    return menu?.items.find((item) => item.label === '快捷启动')?.submenu.items || [];
  };
  const capture = async (name) => {
    if (!process.env.RUBICK_QA_CAPTURES) return;
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    fs.writeFileSync(path.join(process.env.RUBICK_QA_CAPTURES, name + '.png'), (await win.webContents.capturePage()).toPNG());
  };
  const open = (id, code, payload = null) => {
    const plugin = installed(id);
    api.openPlugin({ data: { ...plugin, ext: { code, type: payload == null ? 'text' : 'over', payload } } }, win);
    return win.getBrowserView().webContents;
  };
  const close = async (id) => {
    api.removePlugin(null, win);
    await wait(() => !api.isPluginRunning(installed(id).name), 'Plugin did not close: ' + id);
  };

  await win.loadURL('app://./index.html');
  const typeQuery = (value) => js(`(() => { const input = document.querySelector('#search'); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const hasFolder = () => js('[...document.querySelectorAll(".result-name")].some(node => node.textContent.trim() === "前往文件夹")');
  await typeQuery('/Library/Application Support');
  await wait(hasFolder, 'Slash-prefixed path was not recognized');
  await capture('launcher-search');
  await js('window.rubick.hooks.onHide()');
  assert.equal(await js('document.querySelector("#search").value'), '');
  await js('window.rubick.hooks.onShow()');
  assert.equal(await js('document.querySelector("#search").value'), '/Library/Application Support');
  await wait(hasFolder, 'Restored search did not repopulate results');
  await typeQuery('go');
  await wait(async () => !(await hasFolder()), 'Ordinary letters triggered Go to Folder');
  await typeQuery('');
  await wait(() => (quickEntries().then((list) => list[0]?.label === '随机生成国内地址')), 'Recovery did not rebuild quick commands');
  const entries = await quickEntries();
  assert.deepEqual(entries.map((item) => item.label), ['随机生成国内地址']);
  entries[0].click();
  await wait(() => win.getBrowserView()?.webContents.executeJavaScript('window.action?.code === "cmd-address"'), 'Menu did not launch the registered code');
  const settingsPage = win.getBrowserView().webContents;
  assert.deepEqual(await settingsPage.executeJavaScript('utools.getFeatures().map(({ code }) => code)'), ['cmd-address']);
  assert.equal(await settingsPage.executeJavaScript('utools.setFeature({ code:"cmd-phone", explain:"随机生成手机号", cmds:["手机号"] })'), true);
  assert.deepEqual((await quickEntries()).map((item) => item.label), ['随机生成国内地址', '随机生成手机号']);
  assert.equal(await settingsPage.executeJavaScript('utools.removeFeature("cmd-phone")'), true);
  assert.deepEqual((await quickEntries()).map((item) => item.label), ['随机生成国内地址']);
  const writeText = clipboard.writeText;
  let copied;
  clipboard.writeText = (text) => { copied = text; };
  try {
    // Match the installed build's API. No recorded external target in this fake launcher.
    assert.equal(await settingsPage.executeJavaScript('utools.hideMainWindowPasteText("示例地址")'), true);
    assert.equal(copied, '示例地址');
    assert(!win.isVisible());
  } finally {
    clipboard.writeText = writeText;
  }
  await close('zrzh7c4c');
  assert.deepEqual((await registry().importFromUtools(['random.asar'], ['random.asar'])).reimported, ['zrzh7c4c']);
  assert.deepEqual((await quickEntries()).map((item) => item.label), ['随机生成国内地址']);

  const original = '  {\n  "gloss": "示例"\n}\n';
  const pasteText = (value) => js(`(() => { const data = new DataTransfer(); data.setData('text/plain', ${JSON.stringify(value)}); document.querySelector('#search').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); })()`);
  if (process.platform === 'darwin') {
    const next = await config.getConfig();
    Object.assign(next.perf.common, { autoPast: true, clipboardAutoPasteSeconds: 5 });
    await config.setConfig(next);
    ipcMain.emit('re-register');
    await wait(() => clipboardSource, 'Clipboard tracker not started after enabling');
    // All payload reads are intercepted; the real OS clipboard is never touched.
    await js(`{
      const { clipboard, nativeImage } = require('electron');
      window.originalClipboard = { has: clipboard.has, readImage: clipboard.readImage, readText: clipboard.readText };
      clipboard.has = () => false;
      clipboard.readImage = () => nativeImage.createEmpty();
      clipboard.readText = () => { window.clipboardReads += 1; return ${JSON.stringify(original)}; };
      window.clipboardReads = 0;
    }`);
    const sample = (revision, time = Date.now()) => clipboardSource.stdout.write(`${revision} ${time}\n`);
    let revision = 2;
    for (let offset = 7500; offset > 0; offset -= 150) sample(offset === 7500 ? 1 : revision, Date.now() - offset);
    const heartbeat = setInterval(() => sample(revision), 35);
    try {
      win.showInactive();
      await js('window.rubick.hooks.onShow()');
      await new Promise((resolve) => setTimeout(resolve, 180));
      assert.equal(await js('window.clipboardReads'), 0, 'Over-age clipboard data was read');
      assert(await js('!document.querySelector(".clipboard-text-tag")'));
      await pasteText(original);
      assert(await js('!!document.querySelector(".clipboard-text-tag")'), 'Manual paste was blocked by the age limit');
      await js('window.rubick.hooks.onHide()');
      revision = 3;
      await js('window.rubick.hooks.onShow()');
      await wait(() => js('!!document.querySelector(".clipboard-text-tag")'), 'Recent clipboard text not filled');
      assert.equal(await js('window.clipboardReads'), 1);
      await js('window.rubick.hooks.onHide()');
      assert(await js('!document.querySelector(".clipboard-text-tag")'), 'Previous clipboard context was retained on hide');
      await typeQuery('尚未完成的搜索');
      await js('window.rubick.hooks.onHide()');
      await js('window.rubick.hooks.onShow()');
      assert.equal(await js('document.querySelector("#search").value'), '尚未完成的搜索');
      assert.equal(await js('window.clipboardReads'), 1, 'Clipboard took priority over the search');
      await typeQuery('');
    } finally {
      clearInterval(heartbeat);
      await js('void Object.assign(require("electron").clipboard, window.originalClipboard)');
    }
    next.perf.common.autoPast = false;
    await config.setConfig(next);
    ipcMain.emit('re-register');
    await wait(() => !clipboardSource, 'Clipboard tracker not stopped after disabling');
  }
  await pasteText(original);
  await wait(() => js('document.querySelector(".clipboard-text-tag")?.textContent.includes("gloss") && document.querySelectorAll(".result-option").length === 3'), 'Text paste did not create context results');
  assert.equal(await js('document.querySelector("#search").value'), '');
  assert(!await js('!!document.querySelector(".category-strip")'), 'Clipboard handlers should not show search categories');
  await capture('clipboard-chip');
  await js('document.querySelector(".clipboard-text-tag").click()');
  const textarea = 'document.querySelector(".clipboard-editor textarea")';
  await wait(() => js(`document.activeElement === ${textarea}`), 'Editor did not focus');
  assert.equal(await js(`${textarea}.value`), original);
  await capture('clipboard-editor');
  win.setContentSize(430, win.getContentSize()[1]);
  await js('document.body.classList.add("dark")');
  await capture('clipboard-editor-dark');
  win.showInactive();
  win.webContents.focus();
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  await wait(() => js('!document.querySelector(".clipboard-editor")'), 'Escape did not close the editor');
  assert(win.isVisible(), 'Escaping the editor must not hide the launcher');
  win.hide();
  win.setContentSize(800, win.getContentSize()[1]);
  await js('document.body.classList.remove("dark"); document.querySelector(".clipboard-text-tag").click()');
  await wait(() => js(`document.activeElement === ${textarea}`), 'Editor did not reopen');
  const edited = '{\n  "gloss": "已编辑"\n}\n';
  await js(`(() => { const area = ${textarea}; area.value = ${JSON.stringify(edited)}; area.dispatchEvent(new Event('input', {bubbles:true})); area.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', ctrlKey:true, bubbles:true, cancelable:true})); })()`);
  await typeQuery('解析');
  await wait(() => js('document.querySelectorAll(".result-option").length === 1 && document.querySelector(".result-name")?.textContent.includes("解析")'), 'Query did not filter handlers');
  await js('document.querySelector(".result-option").click()');
  await wait(() => win.getBrowserView()?.webContents.executeJavaScript('!!window.action'), 'Clipboard handler did not open');
  const processor = win.getBrowserView().webContents;
  assert.deepEqual(await processor.executeJavaScript('window.action'), { code: 'parse', type: 'regex', payload: edited });
  assert.equal(await processor.executeJavaScript('window.versionWhenLoading'), app.getVersion());
  await close('text-fixture');

  const review = installed('a26fe14e');
  const { isVariableNamingPlugin } = require('../src/common/utils/utoolsCompatibility');
  assert(isVariableNamingPlugin(review));
  assert(!isVariableNamingPlugin({ ...review, version: '1.0.3' }));
  assert(!isVariableNamingPlugin({ ...review, source: 'npm' }));
  const activeView = () => win.getBrowserView()?.webContents;
  const titles = () => activeView()?.executeJavaScript('[...document.querySelectorAll(".template-option .title")].map(el => el.textContent)');
  const placeholderIs = (text) => js(`document.querySelector('#search').placeholder === ${JSON.stringify(text)}`);
  const conversion = '.result-option[title="将变量名转换为"]';
  const openResult = async (selector) => {
    const result = `document.querySelector(${JSON.stringify(selector)})`;
    await wait(() => js(`!!${result}`), 'Missing launcher result: ' + selector);
    await js(`${result}.click()`);
  };
  win.show();
  await pasteText('  user_account_id  ');
  await openResult(conversion);
  await wait(async () => (await titles())?.length === 9, 'Conversion rows did not render');
  assert.equal((await titles())[0], 'userAccountId');
  await wait(() => placeholderIs('目标类型 or 新变量名'), 'Conversion search placeholder not set');
  const fillView = () => {
    const [width, height] = win.getContentSize();
    const bounds = win.getBrowserView()?.getBounds();
    return bounds?.width === width && bounds.y === 60 && bounds.height === height - 60;
  };
  await wait(() => win.getContentSize()[1] === 492 && fillView(), 'Long list did not fill launcher');
  const tapKey = (keyCode) => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
  };
  win.webContents.focus();
  await js('document.querySelector("#search").focus()');
  for (let index = 0; index < 8; index += 1) tapKey('Down');
  await wait(() => activeView()?.executeJavaScript('document.querySelector(".template-options").scrollTop > 0'), 'Keyboard selection did not scroll into view');
  win.setContentSize(540, 438);
  await wait(fillView, 'Plugin view did not follow manual window resize');
  await typeQuery('snake');
  await wait(async () => (await titles())?.join() === 'user_account_id', 'Format search did not filter the original name');
  await wait(() => win.getContentSize()[1] === 114 && fillView(), 'Short list did not fill launcher');
  const simulateKeyboardTap = api.simulateKeyboardTap;
  let unsafeTap = false;
  clipboard.writeText = (text) => { copied = text; };
  api.simulateKeyboardTap = () => { unsafeTap = true; };
  try {
    win.webContents.focus();
    await js('document.querySelector("#search").focus()');
    tapKey('Enter');
    await wait(() => !win.getBrowserView() && !win.isVisible(), 'Keyboard selection did not exit');
    assert.equal(copied, 'user_account_id');
    assert(!unsafeTap, 'Conversion must not send a blind paste shortcut');
  } finally {
    clipboard.writeText = writeText;
    api.simulateKeyboardTap = simulateKeyboardTap;
  }

  win.show();
  await openResult(conversion); // Recent items intentionally do not retain clipboard payloads.
  await wait(() => placeholderIs('输入变量名'), 'No-payload history entry did not prompt for a name');
  assert.deepEqual(await titles(), []);
  await typeQuery('other_name');
  await wait(async () => (await titles())?.[0] === 'otherName', 'History entry could not convert a fresh name');
  await typeQuery('   ');
  await wait(async () => (await titles())?.length === 0 && win.getContentSize()[1] === 60, 'Clearing the name left blank rows');
  await close('a26fe14e');
  await typeQuery('变量');
  await openResult('.result-option[title="变量"]');
  await wait(() => placeholderIs('输入变量名'), 'Plain-text command did not open manual entry');
  await typeQuery('example_name');
  await wait(async () => (await titles())?.[0] === 'exampleName', 'Plain-text command did not convert input');
  await close('a26fe14e');
  win.setContentSize(800, win.getContentSize()[1]);

  const notes = open('notes', 'notes');
  await wait(() => notes.executeJavaScript('window.versionWhenLoading === "7.2.0"'), 'Notes version gate');
  assert.deepEqual(await notes.executeJavaScript(`(async () => {
    const initial = await utools.db.promises.allDocs();
    await utools.db.promises.put({ _id: 'note/fixture', value: 7 });
    return [initial.length, utools.db.get('note/fixture').value, utools.db.replicateStateFromCloud(), utools.getUser(), (await utools.allAiModels()).length];
  })()`), [0, 7, false, null, 0]);
  assert.equal(await api.dbGet({ data: { id: 'note/fixture' } }), null);
  assert.equal((await api.dbGet({ data: { id: 'global-only' } })).value, 'untouched');
  await close('notes');
  const rename = open('rename', 'rename');
  await wait(() => rename.executeJavaScript('window.versionWhenLoading === "7.0.0"'), 'Rename version gate');
  assert(await rename.executeJavaScript('["folder", ".txt"].every(value => utools.getFileIcon(value).startsWith("data:image/"))'));
  await close('rename');

  const owner = open('translatehub', 'open', 'first');
  await wait(() => !win.getBrowserView() && !owner.isDestroyed(), 'Hub owner was not retained');
  const child = BrowserWindow.getAllWindows().find((window) => window !== win);
  assert(child);
  await wait(() => child.webContents.executeJavaScript('!!document.querySelector("webview")?.getURL().startsWith("http:")'), 'Guest did not load');
  const guestId = await child.webContents.executeJavaScript('document.querySelector("webview").getWebContentsId()');
  const guest = webContents.fromId(guestId);
  assert.notEqual(guest.session, child.webContents.session);
  assert(await guest.executeJavaScript('typeof require === "undefined" && typeof window.utools === "undefined"'));
  assert.equal(await child.webContents.executeJavaScript('utools.getAppVersion()'), '7.0.0');
  await wait(() => child.webContents.executeJavaScript('window.received === "first"'), 'Initial payload arrived before the child was ready');
  assert.equal(await child.webContents.executeJavaScript('utools.sendToParent("pin", true)'), true);
  await wait(() => owner.executeJavaScript('window.pin === true'), 'Child could not message its own owner');
  assert.equal(open('translatehub', 'open', 'second'), owner);
  await wait(async () => !win.getBrowserView() && await child.webContents.executeJavaScript('window.received === "second"'), 'Hub did not reopen');
  await child.webContents.executeJavaScript('utools.sendToParent("close")');
  await wait(() => owner.isDestroyed() && !api.isPluginRunning(installed('translatehub').name), 'Hub did not release its owner');

  await js(`[
    ['Digital Color MeterQA'], ['Print CenterQA'], ['Terminal MeterQA', 'TerQAinal']
  ].forEach((keyWords, index) => window.addLocalStartPlugin({
    plugin: { name: keyWords[0], keyWords, desc: '/fixtures/search/' + index, pluginType: 'app' }
  }))`);
  await typeQuery('terqa');
  await wait(() => js('document.querySelector(".result-name")?.textContent === "TerQAinal"'), 'Best prefix alias was not first or highlighting inserted spaces');
  assert.equal(await js('document.querySelector(".result-name mark").textContent'), 'TerQA');
  await capture('launcher-ranking');
  await require('./launcher-categories.ui.cjs')({ js, wait, capture, typeQuery, win, temp, config });

  win.destroy();
  server.close();
  console.log('Passed: category filters and filtered shortcuts, slash-only folder matching, restored search, shortcuts, native menu/run, reimport, clipboard context and age limits, variable naming, list sizing, scoped databases, file icons, and isolated translation windows.');
}

app.whenReady().then(run).then(() => {
  fs.rmSync(temp, { recursive: true, force: true });
  app.exit(0);
}).catch((error) => {
  console.error(error);
  fs.rmSync(temp, { recursive: true, force: true });
  app.exit(1);
});
