// node tests/launcher-memory.smoke.cjs
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

let now = 1000;
let timer;
const api = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/common/utils/launcherMemory.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, {
  exports: api, Date: { now: () => now },
  setTimeout: (fn, ms) => (timer = { fn, ms }),
  clearTimeout: () => { timer = undefined; },
});
const { timeLimitSeconds, HiddenSearchMemory } = api;
assert.equal(timeLimitSeconds(undefined), 30);
assert.equal(timeLimitSeconds(180), 180);
assert.equal(timeLimitSeconds(-1), 30);
assert.equal(timeLimitSeconds('60'), 30);

const memory = new HiddenSearchMemory();
const prefs = { clipboardAutoPasteSeconds: 5 }; // An existing profile, without search memory settings.
memory.remember('  未完成的 search ', prefs);
assert.equal(timer.ms, 30000);
now += 29999;
assert.equal(memory.take(prefs), '  未完成的 search ');
assert(!timer);
assert.equal(memory.take(prefs), undefined);
memory.remember('stale after sleep', prefs);
now += 30000;
assert.equal(memory.take(prefs), undefined);
memory.remember('custom', { searchInputMemorySeconds: 60 });
assert.equal(timer.ms, 60000);
now += 6000;
assert.equal(memory.take({ searchInputMemorySeconds: 5 }), undefined);
memory.remember('expire while hidden', prefs);
timer.fn();
assert.equal(memory.take(prefs), undefined);
memory.remember('hidden', prefs);
assert.equal(memory.take({ rememberSearchInput: false }), undefined);
memory.remember('disabled', { rememberSearchInput: false });
assert(!timer);
assert.equal(memory.take(prefs), undefined);
memory.remember('older entry', prefs);
memory.remember('', prefs);
assert.equal(memory.take(prefs), undefined);
console.log('Passed: independent time limits, exact search restoration, expiry, and disabling memory.');
