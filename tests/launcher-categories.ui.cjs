// Runs inside the isolated Electron launcher in utools-compat.smoke.cjs.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');

module.exports = async function checkCategories({ js, wait, capture, typeQuery, win, temp, config }) {
  const { localTargetCategory } = require('../src/common/utils/launcherCategories');
  const directory = { isDirectory: () => true, mode: 0o755 };
  const file = { isDirectory: () => false, mode: 0o644 };
  assert.equal(localTargetCategory('App.app', 'darwin', directory), 'app');
  assert.equal(localTargetCategory('Plans.v1', 'win32', directory), 'folder');
  assert.equal(localTargetCategory('Tool.EXE', 'win32', file), 'app');
  assert.equal(localTargetCategory('Draft', 'linux', file), 'file');
  assert.equal(localTargetCategory('Editor.desktop', 'linux', file), 'app');
  const root = fs.mkdtempSync(path.join(temp, 'categories-'));
  const folder = path.join(root, 'Plans.v1');
  const app = path.join(root, process.platform === 'darwin' ? 'Editor.app' : process.platform === 'win32' ? 'Editor.exe' : 'Editor.desktop');
  fs.mkdirSync(folder);
  if (process.platform === 'darwin') fs.mkdirSync(app);
  else fs.writeFileSync(app, '');
  const target = (name, desc) => ({ name, desc, keyWords: [name], pluginType: 'app' }); // Existing local-launch format.
  const targets = [target('ScopeQA Editor', app), target('Plans — ScopeQA', folder)];
  for (let index = 0; index < 21; index++) {
    const file = path.join(root, 'Draft #' + index);
    fs.writeFileSync(file, '');
    targets.push(target('ScopeQA Draft ' + index, file));
  }
  await js(`${JSON.stringify(targets)}.forEach(plugin => window.addLocalStartPlugin({plugin}))`);
  const choose = label => js(`[...document.querySelectorAll('.category-chip')].find(b => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const count = () => js('document.querySelectorAll(".result-option").length');
  const first = () => js('document.querySelector(".result-name")?.textContent');
  const active = () => js('document.querySelector(".category-chip[aria-pressed=true]")?.textContent.trim()');
  await typeQuery('scopeqa');
  await wait(async () => await count() === 20, 'Unfiltered results must still be capped');
  assert.equal(await active(), '全部');
  assert(!await js('document.querySelector(".launcher-results").textContent.includes("Plans")'));
  await choose('文件夹');
  await wait(async () => await first() === 'Plans — ScopeQA' && await count() === 1, 'Filter was applied after truncation or dotted folder was misclassified');
  assert(await js('document.activeElement.id === "search"'));
  await wait(() => win.getContentSize()[1] === 151, 'List height omitted the category strip');
  await js('window.rubick.hooks.onHide()');
  assert(!await js('!!document.querySelector(".category-strip")'));
  await js('window.rubick.hooks.onShow()');
  await wait(async () => await active() === '文件夹' && await first() === 'Plans — ScopeQA', 'Remembered search lost its filter');
  // Open the filtered first result without opening a real Finder window.
  await js('window.originalOpen = require("electron").shell.openPath; void (require("electron").shell.openPath = async p => { window.chosenPath = p; return ""; })');
  try {
    await js(`document.querySelector('#search').dispatchEvent(new KeyboardEvent('keydown', {key:'1', code:'Digit1', ${process.platform === 'darwin' ? 'metaKey' : 'ctrlKey'}:true, bubbles:true, cancelable:true}))`);
    await wait(() => js(`window.chosenPath === ${JSON.stringify(folder)}`), 'Digit shortcut did not open the filtered path');
  } finally { await js('void (require("electron").shell.openPath = window.originalOpen)'); }
  await choose('应用');
  assert.equal(await first(), 'ScopeQA Editor');
  await choose('文件');
  assert.equal(await count(), 20);
  await typeQuery('no-such-scopeqa-file');
  await wait(() => js('!!document.querySelector(".category-empty")'), 'Missing empty state');
  assert.equal(await active(), '文件');
  await choose('插件');
  await wait(async () => await count() > 0, 'Could not switch out of the empty category');
  await typeQuery('');
  assert(!await js('!!document.querySelector(".category-strip")'));
  await typeQuery('scopeqa');
  await wait(async () => await count() === 20 && await active() === '全部', 'New search did not reset the filter');
  await capture('categories-list');

  const settings = await config.getConfig();
  Object.assign(settings.perf.common, { lang: 'en-US', launcherMode: 'icons' });
  await config.setConfig(settings);
  win.setContentSize(430, win.getContentSize()[1]);
  await js('document.body.classList.add("dark"); window.rubick.changeTheme()');
  await choose('Folders');
  await wait(() => win.getContentSize()[1] === 168 && js('!!document.querySelector(".mode-icons")'), 'Grid height omitted the category strip');
  assert.equal(await first(), 'Plans — ScopeQA');
  await wait(() => js('getComputedStyle(document.querySelector("#search")).color === getComputedStyle(document.querySelector(".rubick-select")).color'), 'Search field did not pick up the dark foreground');
  await capture('categories-grid-dark');
};
