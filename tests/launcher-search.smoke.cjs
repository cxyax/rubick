// node tests/launcher-search.smoke.cjs
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const api = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/common/utils/launcherSearch.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, { exports: api, require });
const { matchName, bestNameMatch, compareSearchResults, SearchRank } = api;
const sorted = (query, names) => names.map(name => matchName(name, query)).filter(Boolean).sort(compareSearchResults).map(hit => hit.name);
assert.deepEqual(sorted('ter', ['Digital Color Meter', 'Print Center', 'Terminal']), ['Terminal', 'Print Center', 'Digital Color Meter']);
assert.deepEqual(sorted('TER', ['Meter', 'iTerm', 'Terminal', 'My Terminal', 'Ter']), ['Ter', 'Terminal', 'iTerm', 'My Terminal', 'Meter']);
const later = matchName('Master Terminal', 'ter');
assert.equal(later.rank, SearchRank.WordPrefix);
assert.equal(later.match[0], 'Master '.length);
assert.equal(bestNameMatch(['Color Meter', 'Terminal'], 'ter').name, 'Terminal');
assert.equal(matchName('终端', 'zd').rank, SearchRank.Pinyin);
assert.equal(matchName('终端', '终').rank, SearchRank.Prefix);
assert.equal(matchName('Terminal', '  '), undefined);
assert.equal(matchName('Terminal', 'zzzz'), undefined);
const folder = { name: '前往文件夹', rank: SearchRank.FolderPath };
const handler = { name: '翻译', rank: SearchRank.Handler };
assert.deepEqual([handler, later, folder].sort(compareSearchResults), [folder, later, handler]);
console.log('Passed: exact, prefix, word-start, substring and pinyin matches; best alias, highlight, and fallback order.');
