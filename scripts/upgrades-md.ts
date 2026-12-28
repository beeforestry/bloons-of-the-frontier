// Writes the full upgrade list as Markdown (tower by tower, cost and effect): npx tsx scripts/upgrades-md.ts > upgrades.md
import { TOWERS } from '../src/data/towers';
import { LINES, PATHS } from '../src/data/paths';
import { FACTIONS } from '../src/data/factions';
import { RECIPES } from '../src/data/recipes';
import { towerById } from '../src/data/towers';
const out: string[] = ['# Nine upgrades for every tower but the tank', '', 'The Bulwark Battle Tank keeps its old upgrades until its graphics are reworked. Every other tower has three paths with three upgrades each. **One path can go all the way, a second one stops at its 2nd upgrade, and the third stays closed.** That makes six finished versions of each and at most five upgrades on one tower.', '', 'Prices are for Medium. Easy is 10% cheaper, Hard 5% and Impoppable 15% dearer. In survival the ★ price follows the same proportions.', ''];
for (const f of FACTIONS) {
  const L = TOWERS.filter((t) => t.faction === f.id && !t.hidden); if (!L.length) continue; out.push(`## ${f.name}`, '');
  for (const t of L) { out.push(`### ${t.name} (¢${t.tiers[0].cost})`, ''); if (LINES[t.id]) { const l = LINES[t.id]; out.push('Unchanged for now: one upgrade, then a pick of two last ones.', '', '| Upgrade | Cost | What it does |', '| --- | --- | --- |', ...[l.second, ...l.last.map((x) => x.tier)].map((x) => `| ${x.name} | ¢${x.cost} | ${x.blurb} |`), ''); continue; }
    out.push( '| Path | Upgrade | Cost | What it does |', '| --- | --- | --- | --- |');
    for (const p of PATHS[t.id]) p.steps.forEach((s, i) => out.push(`| ${i ? '' : `${p.icon} **${p.name}**`} | ${i + 1}. ${s.name} | ¢${s.cost} | ${s.blurb} |`)); out.push(''); }
}
out.push('## Fusions', '', 'Two towers of the same type side by side fuse when the **same path is finished on both**. The fused tower keeps its upgrades and may still finish its second path.', '', 'The hidden fusions need two different towers side by side with **any path finished on both**:', '');
for (const r of RECIPES) out.push(`- **${towerById(r.id).name}:** ${towerById(r.a).name} with ${r.b.map((b) => towerById(b).name).join(' or ')}`);
out.push('', '## Saved games', '', 'Older saves open as before. A tower on its 2nd tier comes back with two upgrades on one path, and a tower on its last tier comes back with that path finished.');
console.log(out.join('\n'));
