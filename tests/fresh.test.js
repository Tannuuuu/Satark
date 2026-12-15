// Fresh messages the rules were NOT tuned on (see README). Run: node tests/fresh.test.js tests/fresh_b.json
global.window = {};
require('../web/strings.js'); require('../web/engine.js');
const file = process.argv[2] || 'tests/fresh_b.json';
const C = require(require('path').resolve(file));
let ok = 0, fa = 0, safe = 0, missed = 0, scams = 0;
for (const [want, s, t] of C) {
  const got = window.SatarkEngine.check(t, s).verdict;
  if (got === want) ok++;
  if (want === 'safe') { safe++; if (got !== 'safe') fa++; }
  else { scams++; if (got === 'safe') missed++; }
  if (got !== want) console.log(`MISS want ${want} got ${got}: ${t.slice(0, 70)}`);
}
console.log(`\n${file}: exact ${ok}/${C.length} · risky messages let through as safe: ${missed}/${scams} · false alarms: ${fa}/${safe}`);
