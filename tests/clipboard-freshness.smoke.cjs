// node tests/clipboard-freshness.smoke.cjs
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const exportsForTest = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/common/utils/clipboardAutoPaste.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsForTest });
const tracker = new exportsForTest.ClipboardFreshness();
assert(!tracker.isRecent(30, 100));
tracker.observe('10', 100);
tracker.observe('10', 250);
assert(!tracker.isRecent(30, 250), 'Content present when enabling is not a new copy');
tracker.observe('11', 400);
assert(tracker.isRecent(5, 400));
for (let at = 550; at <= 5500; at += 150) tracker.observe('11', at);
assert(!tracker.isRecent(5, 5500), 'Re-polling must not extend the age');
assert(tracker.isRecent(15, 5500), 'The same revision is in range with a longer limit');
tracker.observe('12', 5650);
assert(tracker.isRecent(5, 5650), 'Recopying identical content has a new OS revision');
assert(!tracker.isRecent(30, 9000), 'Missing samples fail closed');
tracker.observe('13', 9000);
assert(!tracker.isRecent(30, 9000), 'Resuming after a gap does not make an unknown copy recent');
tracker.observe('14', 9150);
assert(tracker.isRecent(5, 9150));
tracker.observe('14', 90);
assert(!tracker.isRecent(30, 90), 'Reset ages if the system clock moves backwards');
console.log('Passed: copy/change detection, startup baseline, and stale or missing samples.');
