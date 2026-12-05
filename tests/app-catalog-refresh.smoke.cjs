// node tests/app-catalog-refresh.smoke.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, globals = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, { exports, ...globals });
  return exports;
}

async function checkRefresh() {
  let now = 1000;
  const { createAppCatalogRefresher } = load('renderer/plugins-manager/appCatalogRefresh.ts', {
    Date: { now: () => now },
  });
  let catalog = ['Old app'];
  let calls = 0;
  let finish;
  let fail;
  const errors = [];
  const refresh = createAppCatalogRefresher(
    () => {
      calls++;
      return new Promise((resolve, reject) => { finish = resolve; fail = reject; });
    },
    (apps) => { catalog = apps; },
    (error) => errors.push(error)
  );

  const initial = refresh();
  await Promise.resolve();
  now += 61_000;
  assert.equal(refresh(), initial, 'only one scan even when it runs longer than a minute');
  assert.equal(calls, 1);
  assert.deepEqual(catalog, ['Old app'], 'old results remain available during the scan');
  finish(['New app']);
  await initial;
  assert.deepEqual(catalog, ['New app'], 'the new snapshot replaces removed apps');
  now += 59_999;
  assert.equal(refresh(), undefined);
  assert.equal(calls, 1);
  now++;
  const retry = refresh();
  await Promise.resolve();
  fail(new Error('scan failed'));
  await retry;
  assert.equal(calls, 2);
  assert.equal(errors.length, 1);
  assert.deepEqual(catalog, ['New app'], 'a failed scan must not clear the catalog');
  assert.equal(refresh(), undefined, 'failures are throttled too');
  now += 60_000;
  const recovery = refresh();
  await Promise.resolve();
  finish([]);
  await recovery;
  assert.deepEqual(catalog, [], 'an empty successful scan is still published');
}

async function checkWindowsScanner() {
  const winPath = path.win32;
  const home = 'C:\\Users\\Test';
  const common = 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs';
  const nested = winPath.join(common, 'Tools');
  const entry = (name, directory = false) => ({
    name, isFile: () => !directory, isDirectory: () => directory,
  });
  let filename = 'Old.lnk';
  const modules = {
    fs: {
      existsSync: () => true,
      promises: {
        async readdir(dir) {
          if (dir === common) return [entry('Tools', true)];
          if (dir === nested) return [entry(filename)];
          assert.equal(dir, winPath.join(home, 'AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs'));
          throw Object.assign(new Error('missing per-user menu'), { code: 'ENOENT' });
        },
      },
    },
    path: winPath,
    os: { homedir: () => home, tmpdir: () => 'C:\\Temp' },
    electron: { shell: { readShortcutLink: (file) => ({ target: `C:\\Apps\\${winPath.basename(file, '.lnk')}.exe` }) } },
  };
  const { default: scan } = load('core/app-search/win.ts', { require: (name) => modules[name] });
  const first = await scan();
  assert.equal(first.length, 1);
  assert.equal(first[0].name, 'Old');
  filename = 'New.lnk';
  const second = await scan();
  assert.equal(second.length, 1);
  assert.equal(second[0].name, 'New');
  assert.equal(first[0].name, 'Old', 'a later scan must not mutate the previous snapshot');
}

(async () => {
  await checkRefresh();
  await checkWindowsScanner();
  console.log('Passed: app catalog throttling, single-flight scans, failure recovery, and fresh Windows snapshots.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
