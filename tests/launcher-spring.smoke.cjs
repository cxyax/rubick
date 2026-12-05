// node tests/launcher-spring.smoke.cjs
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const exportsForTest = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/common/utils/launcherSpring.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsForTest });
const { EDGE_TRAVEL, dragPosition, releaseAxis, stepAxis } = exportsForTest;
const screen = { min: -400, max: 900 };
const narrow = { min: 0, max: 100 };
assert(dragPosition(-170, narrow, true) < narrow.min);
assert(dragPosition(-170, narrow, true) > narrow.min - EDGE_TRAVEL);
assert.equal(dragPosition(-170, narrow, false), 0);
assert.equal(dragPosition(150, narrow, false), 100);
const release = releaseAxis(300, 780, screen);
assert.equal(release.velocity, 780);
assert(release.target > release.position);
assert(stepAxis(release, screen, 0.017).position > 300);

// ζ=1 from rest: monotone convergence and no oscillation without an impact.
let state = { position: 0, velocity: 0, target: 150 };
for (let i = 0; i < 50; i += 1) {
  const next = stepAxis(state, screen, 0.016);
  assert(next.position >= state.position && next.position <= state.target);
  state = next;
}
assert(Math.abs(state.position - state.target) < 0.05);

// A fast hand release crosses the right edge. Velocity reverses and decays.
state = stepAxis(releaseAxis(98, 1300, narrow), narrow, 0.016);
assert.equal(state.position, 100);
assert(state.velocity < 0);
state = stepAxis(state, narrow, 0.016);
assert(state.position < 99 && state.position > 90);
for (let i = 0; i < 70; i += 1) state = stepAxis(state, narrow, 0.016);
assert(Math.abs(state.position - 100) < 0.05);

state = releaseAxis(-9, -2100, narrow);
for (let i = 0; i < 70; i += 1) {
  state = stepAxis(state, narrow, 0.016);
  assert(state.position >= -EDGE_TRAVEL);
}
assert(Math.abs(state.position) < 0.05);
console.log('Passed: critical damping, release velocity, screen-bound drag, and edge recoil.');
