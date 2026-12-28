// Proves the validator actually catches rule violations (run: npx tsx scripts/validate-selftest.ts).
import { validateTower } from '../src/data/validate';
import { towerById } from '../src/data/towers';
import { PATHS } from '../src/data/paths';
const t = structuredClone(towerById('dart_monkey')); t.id = 'selftest'; // (builds are cached per id)
PATHS.selftest = structuredClone(PATHS.dart_monkey);
if (validateTower(t).length) { console.error('the untouched copy must pass'); process.exit(1); }
const bad = structuredClone(t); bad.id = 'selftest2';
PATHS.selftest2 = structuredClone(PATHS.dart_monkey);
PATHS.selftest2[0].steps[1].c = 'damage*0.5'; // an upgrade that makes the tower worse
PATHS.selftest2[1].steps[0].c = 'fireRat*2'; // a typo: does nothing
PATHS.selftest2[2].steps[2].cost = 1; // cheaper than the step before
const issues = validateTower(bad);
console.log(issues.map((i) => `step ${i.tier}: ${i.msg}`).join('\n'));
for (const want of ['goes DOWN', 'unknown stat', 'cost must grow']) if (!issues.some((i) => i.msg.includes(want))) { console.error('validator self-test FAILED: ' + want); process.exit(1); }
console.log('validator self-test OK');
