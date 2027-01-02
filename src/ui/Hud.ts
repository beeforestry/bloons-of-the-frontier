import { introduce } from './bossIntro';
import { PHASE_ICON, PHASE_NAME } from '../data/daycycle';
// =============================================================================
// HUD: DOM-based UI (top bar, faction-tabbed tower bar, troop deployment bar,
// selection panel with upgrade/sell/targeting/garrison, Organize Farms button).
// Reads Game state; issues commands through Game methods only.
// =============================================================================
import { PickBonus } from './PickBonus';
import { PAY_SECONDS } from '../data/economy';
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import type { Squad, Unit } from '../entities/Unit';
import type { ViewState } from '../render/Renderer';
import { FACTIONS, factionInfo } from '../data/factions';
import { TOWERS, towerById } from '../data/towers';
import { UNITS, unitById } from '../data/units';
import { canFuseType, fusedTier, fusionFee } from '../data/fusion';
import { buildTier, upCount, upKey, PATHS } from '../data/paths';
import { pathPanel, pathRows } from './upgradePanel';
import type { Barrier } from '../entities/Garrison';
import { recipeFee, isDiscovered, type Recipe } from '../data/recipes';
import { proxLines } from '../systems/Proximity';
import { OVERLOAD, OVERLOAD_ROUTES, RAGE, overloadCost, overloadRouteMul } from '../systems/Boosts';
import { CONTRACTS, CONTRACT_BY_ID, type ContractId } from '../systems/Contracts';
import { fmtHp, laneSplit, topThreats, type WavePlan } from '../systems/WavePreview';
import { Faction, TARGETING_ORDER, TARGETING_LABEL, TARGETING_INFO, type AbilityId, type Stance, type TowerTier, type UnitTier } from '../core/types';
import { ABILITIES } from '../data/abilities';
import { ENEMIES } from '../data/enemies';
import { gEject } from '../entities/Garrison';
import { IMG, sprite } from '../render/sprites';
import type { Building, BuildPad } from '../entities/Building';
import { PAD_BUILDINGS, POWERS, MAX_ENERGY, TRAIN_DISCOUNT } from '../data/buildings';
import { ARMORY, type ArmoryId } from '../data/armory';
import { elemTag, openComboGuide, combosFor } from './ComboGuide';
import { COMBOS, ELEMENTS } from '../systems/Elements';
import type { TowerData } from '../core/types';
import { SHORTCUT, type Shortcut } from '../systems/Shortcuts';
import type { BuildingTier } from '../core/types';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
function h(tag: string, cls = '', html = ''): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
function thumb(key: string, tier = 0, size = 44): string {
  const im = sprite(key, tier) ?? IMG[key];
  if (!im) return '';
  if (im instanceof HTMLImageElement) return `<img src="${im.src}" width="${size}" height="${size}" alt="" style="object-fit:contain">`;
  return `<img src="${(im as HTMLCanvasElement).toDataURL()}" width="${size}" height="${size}" alt="" style="object-fit:contain">`;
}
const thumbCache = new Map<string, string>();
const th = (key: string, tier = 0, size = 44) => { const k = `${key}|${tier}|${size}`; if (!thumbCache.has(k)) thumbCache.set(k, thumb(key, tier, size)); return thumbCache.get(k)!; };

function statLine(t: TowerTier, td?: TowerData): string {
  const s: string[] = [];
  const et = td ? elemTag(td, t.combat?.status) : ''; if (et) s.push(et);
  if (t.combat) s.push(`⚔ ${+t.combat.damage.toFixed(1)}${t.combat.shots && t.combat.shots > 1 ? '×' + t.combat.shots : ''}`, `⏱ ${+t.combat.fireRate.toFixed(1)}/s`, `◎ ${t.combat.global ? 'whole map' : t.combat.range}`, `➹ ${t.combat.pierce}`);
  if (t.cover) s.push(`🛡 +${t.cover.bonusMaxHp}HP`, `◎ +${Math.round(t.cover.bonusRangePct * 100)}%`, `👤 ${t.cover.garrisonSlots}`);
  if (t.farm) s.push(`¢ ${t.farm.income}×${t.farm.payoutsPerMin}/min`, `+${t.farm.waveBonus}/wave`);
  if (t.aura) s.push(`🌿 ${t.aura.radius}: +${Math.round(t.aura.ratePct * 100)}% rate${t.aura.incomePct ? ` +${Math.round(t.aura.incomePct * 100)}% income` : ''}`);
  if (t.orbs) s.push(`🔆 ${t.orbs.energy}⚡×${t.orbs.perMin}/min`);
  if (t.hypno) s.push(`🌀 ${t.hypno.maxConverted} max`, `⏱ ${t.hypno.perMin}/min`, `≤${t.hypno.maxHp}HP foes`, `bigger <${Math.round(t.hypno.weakPct * 100)}% ♥`, `💀 bosses <${Math.round(t.hypno.bossPct * 100)}% ♥`, `◎ ${t.hypno.range}`);
  if (t.combat?.chain) s.push(`⚡ chains ${t.combat.chain}`);
  if (t.combat?.acid) s.push(`☣ ${t.combat.acid.dps}/s ×${t.combat.acid.grow} per 0.5s, ${t.combat.acid.dur}s`, `◎ spreads ${t.combat.acid.aoe}`, `🟢 pool ${t.combat.acid.poolDps}/s ×${t.combat.acid.poolDur}s`);
  if (t.combat?.devour) s.push(`🍽 devours ≤${t.combat.devour}HP`);
  const c = t.combat;
  if (c) { // what upgrades added
    const pct = (n?: number) => `${Math.round((n ?? 0) * 100)}%`;
    if (c.critAdd) s.push(`✸ +${pct(c.critAdd)} crit`); if (c.bossDmg) s.push(`💀 +${pct(c.bossDmg)}`); if (c.mark) s.push(`🎯 marks +${pct(c.mark)}`); if (c.execute) s.push(`☠ finishes <${pct(c.execute)}`); if (c.stun) s.push(`💫 ${c.stun}s`);
    if (c.arc) s.push(`⚡ jumps ×${c.arc}`); if (c.frag) s.push(`✦ ${c.frag} splinters`); if (c.nova) s.push(`✺ ring of ${c.nova}`); if (c.ramp) s.push(`⏫ up to +${pct(c.ramp)} rate`); if (c.poolDps) s.push(`🔥 ground ${c.poolDps}/s`); if (c.bounty) s.push(`💰 +${pct(c.bounty)}`); if (c.hot) s.push('pops Lead'); if (c.nuke) s.push(`☢ nuke ${c.nuke} to all`);
  }
  if (t.zone) s.push(`◌ ring ${t.zone.radius}${t.zone.dps ? `: ${t.zone.dps}/s` : ''}${t.zone.slow ? ` −${Math.round(t.zone.slow * 100)}% speed` : ''}`);
  if (t.aura?.dmgPct) s.push(`🌿 +${Math.round(t.aura.dmgPct * 100)}% dmg`); if (t.cover?.dmgPct) s.push(`🛡 +${Math.round(t.cover.dmgPct * 100)}% dmg`); if (t.cover?.ratePct) s.push(`🛡 +${Math.round(t.cover.ratePct * 100)}% rate`);
  if (t.farm?.interest) s.push(`🏦 ${Math.round(t.farm.interest * 100)}% interest ≤¢${t.farm.interestCap}`); if (t.farm?.scrapWave) s.push(`🔩 +${t.farm.scrapWave}/wave`); if (t.farm?.hqHeal) s.push(`❤ HQ +${t.farm.hqHeal}/wave`); if (t.farm?.disc) s.push(`🏷 upgrades −${Math.round(t.farm.disc * 100)}%`);
  if (t.barrier) s.push(t.barrier.blast ? `💥 ${t.barrier.blast} r${t.barrier.blastRadius}` : `🧱 blocks ${t.barrier.blockCap}`);
  if (!t.barrier) s.push(`❤ ${t.maxHp}`);
  return s.join(' · ');
}
function deltaLine(a: TowerTier, b: TowerTier, td?: TowerData): string {
  const d: string[] = [];
  if (td?.element && b.combat?.status && !a.combat?.status) { const e = ELEMENTS[td.element]; d.push(`<span class="dl"><b>NEW</b> ${e.icon} ${e.name} ${b.combat.status}s <i class="up">combo</i></span>`); }
  const cmp = (name: string, x?: number, y?: number, pct = false) => {
    if (x === undefined || y === undefined || x === y) return;
    const v = pct ? `${Math.round(x * 100)}→${Math.round(y * 100)}%` : `${+x.toFixed(2)}→${+y.toFixed(2)}`;
    const dv = pct ? Math.round((y - x) * 100) : +(y - x).toFixed(2);
    d.push(`<span class="dl"><b>${name}</b> ${v} <i class="${dv >= 0 ? 'up' : 'dn'}">${dv >= 0 ? '+' : ''}${dv}${pct ? '%' : ''}</i></span>`);
  };
  cmp('Dmg', a.combat?.damage, b.combat?.damage); cmp('Rate', a.combat?.fireRate, b.combat?.fireRate); cmp('Range', a.combat?.range, b.combat?.range);
  cmp('Pierce', a.combat?.pierce, b.combat?.pierce); cmp('Shots', a.combat && (a.combat.shots ?? 1), b.combat && (b.combat.shots ?? 1)); cmp('Splash', a.combat?.splash ?? 0, b.combat?.splash);
  cmp('Aura', a.cover?.auraRadius, b.cover?.auraRadius); cmp('+HP', a.cover?.bonusMaxHp, b.cover?.bonusMaxHp); cmp('+Range', a.cover?.bonusRangePct, b.cover?.bonusRangePct, true);
  cmp('Slots', a.cover?.garrisonSlots, b.cover?.garrisonSlots); cmp('Income', a.farm?.income, b.farm?.income); cmp('Payouts/min', a.farm?.payoutsPerMin, b.farm?.payoutsPerMin);
  cmp('Wave bonus', a.farm?.waveBonus, b.farm?.waveBonus); if (!td || b.maxHp > a.maxHp * 1.2) cmp('HP', a.maxHp, b.maxHp); // (every upgrade adds a little)
  cmp('Aura', a.aura?.radius, b.aura?.radius); cmp('Aura rate', a.aura?.ratePct, b.aura?.ratePct, true); cmp('Aura income', a.aura?.incomePct, b.aura?.incomePct, true);
  cmp('Orb ⚡', a.orbs?.energy, b.orbs?.energy); cmp('Orbs/min', a.orbs?.perMin, b.orbs?.perMin);
  cmp('Status s', a.combat?.status, b.combat?.status); cmp('Knockback', a.combat?.knockback, b.combat?.knockback); cmp('Shred', a.combat?.armorShred, b.combat?.armorShred, true); cmp('Slow', a.combat?.slow, b.combat?.slow, true);
  const x = a.combat, y = b.combat;
  if (y) { // what only upgrades bring
    cmp('Crit', x?.critAdd ?? 0, y.critAdd, true); cmp('Bosses', x?.bossDmg ?? 0, y.bossDmg, true); cmp('Mark', x?.mark ?? 0, y.mark, true); cmp('Finishes under', x?.execute ?? 0, y.execute, true); cmp('Stun s', x?.stun ?? 0, y.stun);
    if (y.global && !x?.global) d.push('<span class="dl"><b>NEW</b> ◎ reaches the whole map</span>'); if (y.nuke && !x?.nuke) d.push(`<span class="dl"><b>NEW</b> ☢ nuke: ${y.nuke} to every enemy</span>`);
    cmp('Jumps', x?.arc ?? 0, y.arc); cmp('Chain', x?.chain ?? 0, y.chain); cmp('Splinters', x?.frag ?? 0, y.frag); cmp('Ring shots', x?.nova ?? 0, y.nova); cmp('Speeds up', x?.ramp ?? 0, y.ramp, true); cmp('Blast', x?.blast ?? 0, y.blast);
    cmp('Ground/s', x?.poolDps ?? 0, y.poolDps); cmp('Bounty', x?.bounty ?? 0, y.bounty, true); cmp('Bees', x?.swarm, y.swarm); cmp('Devours', x?.devour, y.devour); cmp('Acid/s', x?.acid?.dps, y.acid?.dps); cmp('Puddle', x?.acid?.poolR, y.acid?.poolR);
  }
  cmp('Ring dmg/s', a.zone?.dps ?? 0, b.zone?.dps); cmp('Ring', a.zone?.radius ?? 0, b.zone?.radius);
  cmp('Aura dmg', a.aura?.dmgPct ?? 0, b.aura?.dmgPct, true); cmp('Cover dmg', a.cover?.dmgPct ?? 0, b.cover?.dmgPct, true); cmp('Cover rate', a.cover?.ratePct ?? 0, b.cover?.ratePct, true);
  cmp('Interest', a.farm?.interest ?? 0, b.farm?.interest, true); cmp('Double crates', a.farm?.lucky ?? 0, b.farm?.lucky, true); cmp('Scrap/wave', a.farm?.scrapWave ?? 0, b.farm?.scrapWave); cmp('HQ/wave', a.farm?.hqHeal ?? 0, b.farm?.hqHeal); cmp('Cheaper upgrades', a.farm?.disc ?? 0, b.farm?.disc, true);
  cmp('Charm/min', a.hypno?.perMin, b.hypno?.perMin); cmp('Allies', a.hypno?.maxConverted, b.hypno?.maxConverted);
  cmp('HP', a.barrier?.hp, b.barrier?.hp); cmp('Blocks', a.barrier?.blockCap, b.barrier?.blockCap); cmp('Blast', a.barrier?.blast, b.barrier?.blast); cmp('Radius', a.barrier?.blastRadius, b.barrier?.blastRadius);
  cmp('Garrison armor', a.cover?.garrisonProtect, b.cover?.garrisonProtect, true); cmp('Garrison range', a.cover?.garrisonRangePct, b.cover?.garrisonRangePct, true);
  return d.join('');
}
/** t103: element + combo hint under a tower's stats (or a teaser when a later tier unlocks it). */
function elemInfo(td: TowerData, t: TowerTier, el: TowerData['element'] | null = td.element): string {
  if (!el) return '';
  const e = ELEMENTS[el], cs = [...new Set([...combosFor(el), ...(td.element2 ? combosFor(td.element2) : [])])].map((id) => COMBOS[id].name.charAt(0) + COMBOS[id].name.slice(1).toLowerCase()).join(', ');
  const how = td.tiers[0].combat?.status ? '' : PATHS[td.id]?.flatMap((p) => p.steps).find((x) => x.el === el || (!x.el && /status[+=]/.test(x.c ?? '')))?.name;
  const e2 = td.element2 ? ELEMENTS[td.element2] : null;
  const head = t.combat?.status ? `${e.icon} Hits leave <b style="color:${e.color}">${e.name}</b>${e2 ? ` / ${e2.icon} <b style="color:${e2.color}">${e2.name}</b> (alternating)` : ''} (${t.combat.status}s)` : `${e.icon} ${how ?? 'An upgrade'} unlocks <b style="color:${e.color}">${e.name}</b>`;
  return `<div class="sp-sub sp-elem">${head} · combos: ${cs} <button class="btn mini" id="sp-combos" title="Element combos guide">⚗ ?</button></div>`;
}
function bldLine(t: BuildingTier) {
  const s = t.stats, o: string[] = [`❤ ${s.maxHp}`];
  if (s.income) o.push(`¢ ${s.income}×${s.payoutsPerMin}/min (safe)`, `+${s.waveBonus}/wave`);
  if (s.tech) o.push(`⚛ Tech ${s.tech}`);
  if (s.pop) o.push(`👥 +${s.pop} pop`);
  if (s.energyRegen) o.push(`⚡ +${s.energyRegen}/s`);
  if (s.trainSpeed) o.push(`🪖 ×${s.trainSpeed} speed`, `queue ${s.queue}`);
  if (s.gun) o.push(`🔫 ${s.gun.damage}×${s.gun.fireRate}/s ◎${s.gun.range}`);
  return o.join(' · ');
}
function unitLine(t: UnitTier) {
  return `❤ ${t.stats.maxHp} · ⚔ ${t.stats.damage} · ⏱ ${t.stats.attackRate}/s · ◎ ${t.stats.range}${t.weapon.antiAir ? ' · ✈AA' : ''}${t.weapon.armorPiercing ? ' · AP' : ''}${t.special ? ' · ★ ' + t.special.name : ''}`;
}
const STANCES: [Stance, string][] = [['aggressive', '⚔ Aggressive'], ['hold', '✋ Hold'], ['retreat', '🏃 Retreat']];
function tgtButtons(cur0: string) {
  const cur = (TARGETING_ORDER.includes(cur0 as never) ? cur0 : 'first') as keyof typeof TARGETING_INFO;
  return `<div class="seg tgt">${TARGETING_ORDER.map((m) => `<button class="${m === cur ? 'on' : ''}" data-tgt="${m}" title="${TARGETING_LABEL[m]}: ${TARGETING_INFO[m].tip}"><span class="ti">${TARGETING_INFO[m].icon}</span> ${TARGETING_LABEL[m]}</button>`).join('')}</div><div class="sp-sub tgt-tip">${TARGETING_INFO[cur].icon} <b>${TARGETING_LABEL[cur]}</b>: ${TARGETING_INFO[cur].tip}</div>`;
}

export class Hud {
  tab: Faction = Faction.Primates;
  private refreshT = 0; private pick!: PickBonus;
  private toasts: HTMLElement;
  private lastSel = '\u0000';
  /** Set by main.ts: lazy-loads the three.js first-person view (t37). */
  onPossess: ((o: Tower | Unit) => void) | null = null;

  constructor(readonly g: Game, readonly view: ViewState, readonly root: HTMLElement) {
    this.toasts = $('#toasts');
    this.buildTabs();
    this.buildTroops();
    this.g.bus.on('scrap', (e) => { const st = document.getElementById('scrap-stat'); if (st && e.delta > 0) { st.classList.remove('bump'); void st.offsetWidth; st.classList.add('bump'); setTimeout(() => st.classList.remove('bump'), 400); } });
    $('#btn-start').onclick = () => this.g.waves.start(this.g);
    $('#btn-auto').onclick = () => { this.g.waves.auto = !this.g.waves.auto; };
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-speed]'))) b.onclick = () => { this.g.speed = +b.dataset.speed!; };
    this.compactTopbar();
    this.bindBrief(); this.pick = new PickBonus(this.g);
    $('#btn-pause').onclick = () => { const on = !this.g.paused; if (this.g.netPause) this.g.netPause(on); else this.g.paused = on; };
    $('#btn-organize').onclick = () => this.g.orderOrganizeFarms();
    const fab = document.getElementById('btn-possess'); if (fab) fab.onclick = () => this.possessSelected();
    this.buildPowers();
    g.bus.on('toast', (t) => this.toast(t.text, t.color));
    g.bus.on('gameover', (r) => this.gameOver(r.won));
    this.refresh(true);
  }

  // ---------------------------------------------------------------- tower bar
  private buildTabs() {
    const tabs = $('#faction-tabs'); tabs.innerHTML = '';
    for (const f of FACTIONS) {
      const b = h('button', 'tab', `${f.icon} ${f.name}`);
      b.dataset.faction = f.id; b.style.setProperty('--fc', f.color);
      b.onclick = () => { this.tab = f.id; this.buildCards(); this.refresh(true); };
      tabs.appendChild(b);
    }
    this.buildCards();
  }
  private buildCards() {
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('#faction-tabs .tab'))) b.classList.toggle('on', b.dataset.faction === this.tab);
    const list = $('#tower-cards'); list.innerHTML = ''; list.scrollLeft = list.scrollTop = 0; // a new tab opens at its first tower
    const info = factionInfo(this.tab);
    list.style.setProperty('--fc', info.color);
    list.appendChild(h('div', 'faction-blurb', info.blurb));
    for (const d of TOWERS.filter((t) => t.faction === this.tab)) {
      const t0 = d.tiers[0];
      const card = h('button', 'card', `${th(d.sprite, 0)}<div class="ci"><div class="cn">${d.name}<span class="kind k-${d.kind}">${d.kind}</span></div>
        <div class="cs">${statLine(t0, d)}</div></div><div class="cost">¢${t0.cost}</div>`);
      card.dataset.tower = d.id; card.title = d.desc;
      card.onclick = () => { this.view.placing = this.view.placing === d.id ? null : d.id; this.view.deploying = null; this.select(null, null); this.refresh(true); };
      list.appendChild(card);
    }
  }
  // ---------------------------------------------------------------- leader powers
  private buildPowers() {
    const bar = $('#powers'); if (!bar) return; bar.innerHTML = '';
    for (const p of POWERS) {
      const b = h('button', 'power', `<span class="pi">${p.icon}</span><span class="pn">${p.name}</span><span class="pc">⚡${p.energy}</span><i class="pcd"></i>`);
      b.dataset.power = p.id; b.title = `${p.desc} (${p.id === 'mac' ? 'M' : 'J'})`;
      b.onclick = () => { this.view.power = this.view.power === p.id ? null : p.id; this.view.placing = this.view.deploying = null; this.view.rallyFor = null; this.refresh(true); };
      bar.appendChild(b);
    }
    // t106: Rage (team ability, X) + Overload Core purchase
    const rg = h('button', 'power rage', `<span class="pi">🔥</span><span class="pn">Rage</span><span class="pc">X</span><i class="pcd"></i>`);
    rg.id = 'btn-rage'; rg.title = `RAGE (X): every tower fires ${Math.round((RAGE.mul - 1) * 100)}% faster for ${RAGE.dur}s, then ${RAGE.cd}s cooldown. Shared by the whole team in co-op.`;
    rg.onclick = () => { this.g.activateRage(); this.refresh(true); };
    const ov = h('button', 'power overload', `<span class="pi">⚙</span><span class="pn">Overload</span><span class="pc" id="ovl-cost">¢${overloadCost(0)}</span>`);
    ov.id = 'btn-overload'; ov.title = `Overload Core: permanent +${OVERLOAD.dmgPer * 100}% damage for every tower this match. Price ×${OVERLOAD.k} per level. Co-op: the buyer pays, the whole team benefits.`;
    ov.onclick = () => { this.g.buyOverload(); this.refresh(true); };
    bar.append(rg, ov);
  }
  // ---------------------------------------------------------------- troop bar
  private buildTroops() {
    const bar = $('#troop-bar'); bar.innerHTML = '';
    for (const u of UNITS) {
      const f = factionInfo(u.faction);
      const el = h('div', 'troop', `<button class="deploy" data-unit="${u.id}" title="${u.desc}">${th(u.tiers[0].visual.sprite ?? u.sprite, 0, 40)}
        <div><div class="cn">${u.name}</div><div class="cs"><span class="tname"></span> · <span class="ucost">${this.g.costLabel(this.g.deployCost(u.id))}</span> · ${u.squadSize}×</div></div>
        <div class="cd"></div></button><button class="research" data-research="${u.id}"></button>`);
      el.style.setProperty('--fc', f.color);
      if (u.free) { el.classList.add('free'); const dp = $<HTMLButtonElement>('.deploy', el); dp.disabled = true; $('.ucost', el).textContent = 'FREE · auto'; }
      $('.deploy', el).onclick = () => { if (u.free) return; this.view.deploying = this.view.deploying === u.id ? null : u.id; this.view.placing = null; this.refresh(true); };
      $('.research', el).onclick = () => { this.g.researchUnit(u.id); this.refresh(true); };
      bar.appendChild(el);
    }
  }

  // ---------------------------------------------------------------- selection
  /** Yours to control? (solo: everything; co-op: only your own towers / squads). */
  mine(o: Tower | Squad) { return this.g.net === 'solo' || o.owner === this.g.localPid; }
  /** 👁 Possess the selected tower / the selected squad's lead troop. */
  possessSelected() {
    const t = this.view.selTower, s = this.view.selSquad;
    if (t && t.alive && t.combat && this.mine(t)) { this.onPossess?.(t); return; }
    if (s && s.alive && s.data.role !== 'worker' && this.mine(s)) { const u = s.units.find((x) => x.alive && !x.garrison); if (u) { this.onPossess?.(u); return; } }
    if (t || s) this.g.toast(t && !t.combat ? 'Only attacking towers can be possessed' : 'You can only possess your own towers and troops', '#ffd84a');
  }
  select(t: Tower | null, s: Squad | null, group?: Squad[]) {
    if (t || s || group?.length) this.selShortcut = null;
    this.view.selTower = t; this.view.selSquad = s; this.view.selBuilding = null; this.view.selPad = null; this.view.selBarrier = null;
    this.view.selSquads = group ?? (s ? [s] : []);
    if (t || s || group?.length) this.g.sfx('select');
    for (const q of this.view.selSquads) q.pulse = 0.6;
    this.g.bus.emit('selection', { kind: t ? 'tower' : s ? 'squad' : 'none' });
    this.lastSel = '\u0000';
    this.ensureDockForSelection(t, s, group);
    this.refresh(true);
  }
  /** Selected blocked shortcut (rockslide) — shows the risk/reward + Demolish. */
  selShortcut: Shortcut | null = null;
  selectShortcut(sc: Shortcut | null) {
    this.selectBase(null, null);
    this.selShortcut = sc; this.lastSel = '\u0000'; this.refresh(true);
  }
  private shortcutPanel(p: HTMLElement): boolean {
    const g = this.g, sc = this.selShortcut;
    if (!sc) return false;
    if (this.view.selBuilding || this.view.selPad) { this.selShortcut = null; return false; }
    const key = `sc${sc.def.a}:${sc.open}:${g.res.scrap >= SHORTCUT.demolishScrap}`;
    if (key === this.lastSel) return true;
    this.lastSel = key;
    p.classList.add('show'); p.style.setProperty('--fc', '#ffd27a');
    const pv = sc.preview, lanes = pv.lanes.map((k) => k + 1).join(' & ');
    p.innerHTML = sc.open
      ? `<div class="sp-head"><div class="sp-icon">🛤</div><div><div class="sp-name">Shortcut (open)</div><div class="sp-sub">Lane ${lanes} now runs through here — enemies arrive ~${pv.seconds.toFixed(1)}s sooner. Troops move +${Math.round((SHORTCUT.roadSpeed - 1) * 100)}% faster on this road; post a squad here to block it.</div></div></div><button class="btn" id="sp-desel">Close</button>`
      : `<div class="sp-head"><div class="sp-icon">⛔</div><div><div class="sp-name">Blocked shortcut</div><div class="sp-sub">A rockslide chokes an old trail that cuts off ${pv.saved}px of lane ${lanes}.</div></div></div>
        <div class="sp-stats"><b class="risk">Risk:</b> enemies on lane ${lanes} take it too and arrive <b>~${pv.seconds.toFixed(1)}s sooner</b> (red-bloon speed), bypassing towers on the long road.</div>
        <div class="sp-stats"><b class="reward">Reward:</b> +${Math.round((SHORTCUT.roadSpeed - 1) * 100)}% troop speed on the new road, a short front to defend, and ~35🔩 salvage.</div>
        <div class="sp-sub">Too solid for normal splash — only the Orbital Barrage, drop-pod / Burst Berry blasts or a Demolish order clear it.</div>
        <div class="row"><button class="btn up" id="sp-demo" ${g.res.scrap < SHORTCUT.demolishScrap ? 'disabled' : ''}>💥 Demolish <b>${SHORTCUT.demolishScrap}🔩</b></button><button class="btn" id="sp-desel">Close</button></div>`;
    const dm = $('#sp-demo', p); if (dm) dm.onclick = () => { g.demolishShortcut(sc); this.lastSel = ''; this.refresh(true); };
    $('#sp-desel', p).onclick = () => { this.selShortcut = null; this.lastSel = ''; this.refresh(true); };
    return true;
  }
  /** Oakshield / Burst Berry on the road: only its upgrades. */
  selectBarrier(b: Barrier) {
    this.selectBase(null, null); this.selShortcut = null; this.view.selBarrier = b; this.g.sfx('select');
    this.lastSel = '\u0000'; this.refresh(true);
  }
  private barrierPanel(p: HTMLElement): boolean {
    const g = this.g, b = this.view.selBarrier; if (!b) return false;
    if (!b.alive || this.view.selBuilding || this.view.selPad) { this.view.selBarrier = null; return false; }
    const mine = g.net === 'solo' || b.owner === g.localPid, key = `br${b.uid}:${upKey(b.up)}:${this.afford(b)}:${this.allUp}:${mine}:${Math.ceil(b.hp)}`; if (key === this.lastSel) return true; this.lastSel = key;
    p.classList.add('show'); p.style.setProperty('--fc', factionInfo(b.data.faction).color);
    p.innerHTML = `<div class="sp-head">${th(b.data.sprite, 0, 48)}<div><div class="sp-name">${b.t.name}</div><div class="sp-sub">${upCount(b.up)}/5 upgrades</div></div></div>
      ${mine ? pathPanel(b, g, this.allUp, (q) => { const u = [...b.up] as typeof b.up; u[q]++; return deltaLine(b.t, buildTier(b.data, u), b.data); }) : ''}<div class="sp-stats">HP ${Math.ceil(b.hp)}/${b.maxHp} · ${statLine(b.t, b.data)}</div>`;
    this.bindPaths(p, b); return true;
  }
  /** t-paths: is the full list of nine open? (stays that way from tower to tower) */
  private allUp = false;
  private afford(t: Tower | Barrier) { return [0, 1, 2].map((q) => { const c = t.upCost(this.g, q); return `${c}${this.g.res.credits >= c ? 'y' : 'n'}`; }).join(); }
  private bindPaths(p: HTMLElement, t: Tower | Barrier) {
    for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-path]'))) el.onclick = () => this.buyPath(+el.dataset.path!);
    const all = $('#sp-all', p); if (all) all.onclick = () => { this.allUp = !this.allUp; this.lastSel = ''; this.refresh(true); };
    void t;
  }
  /** What the panel is showing upgrades for. */
  get upTarget(): Tower | Barrier | null { return this.view.selTower ?? this.view.selBarrier ?? null; }
  /** Buy the next step of a path of the selected tower or road object (button, keys , . / and the pad all come here). No path = the one you are on. */
  buyPath(p?: number): boolean {
    const g = this.g, t = this.upTarget; if (!t?.alive || (g.net !== 'solo' && t.owner !== g.localPid) || !PATHS[t.data.id]) return false;
    if (p == null) { // U: goes on with what you started; a fresh tower needs your pick
      const lead = [0, 1, 2].filter((q) => t.up[q] > 0 && t.canUp(q)).sort((a, b) => t.up[b] - t.up[a])[0];
      if (lead == null) { if (!upCount(t.up)) g.toast('Pick one of the three paths first ( , . / )', '#ffd84a'); return false; }
      p = lead;
    }
    const why = pathRows(t.data.id, t.up)[p]?.why, c = t.upCost(g, p);
    if (why) { g.toast(why, '#ff8a7a'); g.sfx('error'); return false; }
    if (g.res.credits < c) { g.toast(`Needs ¢${c}, you have ¢${Math.floor(g.res.credits)}`, '#ff8a7a'); g.sfx('error'); return false; }
    const ok = t.upgrade(g, p); this.lastSel = ''; this.refresh(true); return ok;
  }
  /** Select a base building or an empty build pad. */
  selectBase(b: Building | null, pad: BuildPad | null) {
    if (b || pad) this.selShortcut = null;
    this.view.selTower = null; this.view.selBarrier = null; this.view.selSquad = null; this.view.selSquads = []; this.view.selBuilding = b; this.view.selPad = pad;
    this.lastSel = '\u0000';
    this.g.bus.emit('selection', { kind: 'none' });
    this.refresh(true);
  }
  private basePanel(p: HTMLElement): boolean {
    const g = this.g, b = this.view.selBuilding, pad = this.view.selPad;
    if (b && !b.alive) { this.selectBase(null, null); return true; }
    if (pad && pad.building) { this.selectBase(pad.building, null); return true; }
    if (!b && !pad) return false;
    const key = b ? `b${b.uid}:${b.tier}:${!!b.build}:${b.queue.length}:${b.queue[0]?.held}:${g.tech}:${Math.floor(g.res.credits / 50)}:${g.res.scrap}:${g.armory.size}` : `p${pad!.uid}:${Math.floor(g.res.credits / 50)}`;
    if (key === this.lastSel) { this.liveBase(); return true; }
    this.lastSel = key;
    p.classList.add('show'); p.style.setProperty('--fc', '#7fd3ff');
    if (pad) {
      p.innerHTML = `<div class="sp-head"><div class="sp-icon">🏗</div><div><div class="sp-name">Build Pad ${pad.index + 1}</div><div class="sp-sub">Choose a structure. Construction takes time; the base must survive.</div></div></div>
        <div class="bld-list">${PAD_BUILDINGS.map((d) => { const t0 = d.tiers[0]; return `<button class="card bld" data-build="${d.id}" ${g.res.credits < t0.cost ? 'disabled' : ''} title="${d.desc}">${th(d.sprite, 0, 52)}<div class="ci"><div class="cn">${d.name}</div><div class="cs">${bldLine(t0)} · ⏱${t0.buildTime}s</div><div class="cs">${d.desc}</div></div><div class="cost">¢${t0.cost}</div></button>`; }).join('')}</div>
        <button class="btn" id="sp-desel">Close</button>`;
      for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-build]'))) el.onclick = () => { const nb = g.buildOnPad(pad, el.dataset.build as 'supply'); if (nb) this.selectBase(nb, null); };
      $('#sp-desel', p).onclick = () => this.selectBase(null, null);
      return true;
    }
    const n = b!.nextTier, bb = b!;
    p.innerHTML = `<div class="sp-head">${th(bb.data.sprite, Math.max(0, bb.tier), 60)}<div><div class="sp-name">${bb.built ? bb.t.name : 'Constructing ' + bb.data.name}</div>
      <div class="sp-sub">${bb.data.name} · Tier ${Math.max(0, bb.tier) + 1}/${bb.data.tiers.length}</div></div></div>
      <div class="sp-stats">${bldLine(bb.t)}</div><div class="sp-sub">${bb.data.desc}</div><div class="sp-live"></div>
      ${bb.built && n ? `<button class="btn up" id="sp-up" ${g.res.credits < n.cost || bb.build ? 'disabled' : ''}>⬆ ${n.name} <b>¢${n.cost}</b> · ⏱${n.buildTime}s<div class="delta">${n.blurb}<br>${bldLine(n)}</div></button>` : bb.built ? '<div class="maxed">★ Max tier</div>' : ''}
      ${bb.data.id === 'barracks' && bb.built ? `<div class="sp-sub">Train (¢ −${Math.round((1 - TRAIN_DISCOUNT) * 100)}% vs drop pod, one at a time):</div><div class="train-list">${UNITS.map((u) => {
        const c = g.deployCost(u.id, true), lock = g.tech < u.tech;
        return `<button class="btn train" data-train="${u.id}" ${lock || !g.res.canAfford(c) ? 'disabled' : ''} title="${u.desc}">${th(u.tiers[0].visual.sprite ?? u.sprite, 0, 30)}<span>${u.name}<br><small>${g.costLabel(c)} · 👥${u.population}${lock ? ' · ⚛' + u.tech : ''}</small></span></button>`; }).join('')}</div>
        <div class="queue" id="sp-queue"></div><button class="btn" id="sp-rally">🚩 Set rally point</button>` : ''}
      ${bb.isHQ && bb.built ? `<div class="sp-sub armory-h">🔩 Salvage Armory — scrap-only tech (you have <b>${g.res.scrap}🔩</b>):</div><div class="armory">${ARMORY.map((a) => {
        const own = g.armory.has(a.id);
        return `<button class="btn arm${own ? ' owned' : ''}" data-armory="${a.id}" ${own || g.res.scrap < a.scrap ? 'disabled' : ''} title="${a.desc}"><span>${a.name}<br><small>${a.desc}</small></span><b>${own ? '✔ Owned' : a.scrap + '🔩'}</b></button>`; }).join('')}</div>` : ''}
      <div class="row">${bb.isHQ ? '' : `<button class="btn sell" id="sp-sell">Demolish (50%)</button>`}<button class="btn" id="sp-desel">Done</button></div>`;
    const up = $('#sp-up', p); if (up) up.onclick = () => { bb.upgrade(g); this.lastSel = ''; this.refresh(true); };
    for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-train]'))) el.onclick = () => { bb.enqueue(g, el.dataset.train!); this.lastSel = ''; this.refresh(true); };
    for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-armory]'))) el.onclick = () => { g.buyArmory(el.dataset.armory as ArmoryId); this.lastSel = ''; this.refresh(true); };
    const ra = $('#sp-rally', p); if (ra) ra.onclick = () => { this.view.rallyFor = bb; this.view.power = null; this.refresh(true); };
    const se = $('#sp-sell', p); if (se) se.onclick = () => { g.demolish(bb); this.selectBase(null, null); };
    $('#sp-desel', p).onclick = () => this.selectBase(null, null);
    this.liveBase();
    return true;
  }
  private liveBase() {
    const b = this.view.selBuilding; if (!b) return;
    const el = $('#sel-panel .sp-live');
    if (el) el.innerHTML = `HP ${Math.ceil(b.health.hp)}/${Math.ceil(b.health.max)}${b.build ? ` · <span class="buff">${b.built ? 'Upgrading' : 'Building'} ${Math.round(b.progress * 100)}%</span>` : ''}${b.isHQ ? ` · Pop ${this.g.pop}/${this.g.popCap} · Tech ${this.g.tech}` : ''}`;
    const q = $('#sp-queue');
    if (q) {
      q.innerHTML = b.queue.map((o, i) => `<button class="qi${o.held ? ' held' : ''}" data-q="${i}" title="Click to cancel (refund)">${th(unitById(o.unitId).sprite, 0, 26)}<i style="width:${Math.min(100, (o.t / o.dur) * 100)}%"></i>${o.held ? `<em>${o.held}</em>` : ''}</button>`).join('') || '<span class="sp-sub">Queue empty</span>';
      for (const el of Array.from(q.querySelectorAll<HTMLElement>('[data-q]'))) el.onclick = () => { b.cancel(this.g, +el.dataset.q!); this.lastSel = ''; };
    }
  }
  /** t198: every selection panel gets a ✕ that stays in view while it scrolls (on phones the panel covers the tower list). */
  private selPanel() {
    this.drawSelPanel();
    const p = $('#sel-panel'); if (!p.classList.contains('show') || p.querySelector('.sp-x')) return;
    const x = document.createElement('button'); x.className = 'sp-x'; x.textContent = '‹ Back'; x.title = 'Close and go back to the towers'; x.setAttribute('aria-label', x.title);
    x.onclick = () => { this.selShortcut = null; this.view.queueMode = this.view.patrolMode = false; this.select(null, null); };
    p.prepend(x);
  }
  private drawSelPanel() {
    const p = $('#sel-panel'), g = this.g, t = this.view.selTower, s = this.view.selSquad, grp = this.view.selSquads.filter((q) => q.alive);
    if (!t && !s && this.shortcutPanel(p)) return;
    if (!t && !s && this.barrierPanel(p)) return;
    if (!t && !s && this.basePanel(p)) return;
    if (!t && grp.length > 1) return this.groupPanel(p, grp);
    const fp = t && t.main != null && !t.fused ? g.fusionPartner(t) : null;
    const rp = t && t.main != null && !t.fused ? g.recipePartner(t) : null, rfee = rp ? recipeFee(rp.r, rp.o.data.id === rp.r.a ? t!.data.id : rp.o.data.id) : 0;
    const key = t ? `t${t.uid}:${upKey(t.up)}:${this.allUp}:${t.targeting}:${t.garrisoned.length}:${this.afford(t)}:${t.disabled}:${t.fused}:${fp?.uid ?? 0}:${fp ? g.res.credits >= fusionFee(t.data, t.up) : 0}:${rp ? rp.r.id + rp.o.uid + (g.res.credits >= rfee) + isDiscovered(rp.r.id) : ''}`
      : s ? `s${s.uid}:${s.units.length}:${g.unitTier(s.data.id)}:${s.units.filter((u) => u.garrison).length}:${s.stance}:${s.targeting}:${s.units.map((u) => u.stars).join('')}:${this.view.queueMode}:${this.view.patrolMode}:${s.auto}:${s.manual}:${s.autoTask}` : '';
    if (key === this.lastSel) { if (t) this.liveTower(t); return; }
    this.lastSel = key;
    if (t && !t.alive) { this.select(null, null); return; }
    if (s && !s.alive) { this.select(null, null); return; }
    p.classList.toggle('show', !!(t || s));
    if (t) {
      const f = factionInfo(t.data.faction), slots = t.gSlots();
      p.style.setProperty('--fc', f.color);
      const tags = [t.antiAir ? '✈ Anti-air' : '', t.data.armorPiercing ? 'Armor-piercing' : '', t.data.fixedLane && !t.t.combat?.swivel ? 'Fixed lane' : '', !t.hitsGround ? 'Air only' : '', t.data.hitsAir === false ? 'Ground only' : ''].filter(Boolean).join(' · ');
      p.innerHTML = `<div class="sp-head">${th(t.t.visual.sprite ?? t.data.sprite, t.look, 56)}<div><div class="sp-name">${t.t.name}</div>
        <div class="sp-sub">${t.data.name}${PATHS[t.data.id] ? ` · ${upCount(t.up)}/5 upgrades` : ''}${t.fused ? ' · <b class="fused-tag">★ FUSED</b>' : ''}${tags ? ' · ' + tags : ''}</div></div></div>
        ${t.main != null || t.data.hidden ? this.fusePanel(t, fp) + this.recipeBtn(t, rp, rfee) : ''}
        ${this.mine(t) ? pathPanel(t, g, this.allUp, (q) => deltaLine(t.t, t.after(q), t.data)) : ''}
        <div class="sp-stats">${statLine(t.t, t.data)}</div>${elemInfo(t.data, t.t, t.elem)}<div class="sp-live"></div>
        ${t.combat ? `<div class="sp-sub">🎯 Targeting</div>${tgtButtons(t.targeting)}` : ''}
        ${t.ability ? `<button class="btn ability" id="sp-abil" title="${ABILITIES[t.ability].desc}">${ABILITIES[t.ability].icon} ${ABILITIES[t.ability].name} <small>(1)</small></button>` : ''}
        ${t.data.movable && this.mine(t) ? `<div class="sp-sub">Click the map to relocate${t.t.combat?.secondary ? ' · Roof gunner active' : ''}</div>` : ''}
        <div class="row">${t.combat && this.mine(t) ? `<button class="btn possess" id="sp-possess" title="Take control of this tower: you see it from behind and aim it yourself (E)">👁 Possess <small>(E)</small></button>` : ''}<button class="btn sell" id="sp-sell" title="Refund ¢${t.sellValue} = 70% of the ¢${t.invested} invested in this tower${t.fused ? " (both towers + fusion fee)" : t.data.hidden ? " (both parent towers + recipe fee)" : ""}">Sell ¢${t.sellValue} <small>(70% of ¢${t.invested})</small></button></div>
        ${slots ? `<div class="sp-sub">Garrison: ${t.garrisoned.length}/${slots} · −${Math.round(t.gProtect() * 100)}% dmg taken · +${Math.round(t.gRange() * 100)}% range · select a squad and press Garrison</div>${t.garrisoned.length ? '<button class="btn" id="sp-eject">Eject troops</button>' : ''}` : ''}
        ${t.isFarm ? '<div class="sp-sub sp-share"></div>' : ''}
        ${t.isFarm ? '<div class="sp-sub">Tip: your free Sprout Farmhand can pack farms — press 🧹 Organize Farms to pack farms into a tight block.</div>' : ''}`;
      const cg = $('#sp-combos', p); if (cg) cg.onclick = () => openComboGuide();
      this.bindPaths(p, t);
      const rb = $('#sp-recipe', p); if (rb) rb.onclick = () => { const nt = g.fuseRecipe(t, rp?.o ?? null); if (nt) { this.view.selTower = nt; } this.lastSel = ''; this.refresh(true); };
      const fu = $('#sp-fuse', p); if (fu && fp) fu.onclick = () => { g.fuseTowers(t, fp); this.lastSel = ''; this.refresh(true); };
      for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-tgt]'))) el.onclick = () => { g.setTargeting(t, el.dataset.tgt as never); this.lastSel = ''; this.refresh(true); };
      const ab = $('#sp-abil', p); if (ab) ab.onclick = () => t.useAbility(g);
      const ps = $('#sp-possess', p); if (ps) ps.onclick = () => this.possessSelected();
      $('#sp-sell', p).onclick = () => { g.sellTower(t); this.select(null, null); };
      const ej = $('#sp-eject', p); if (ej) ej.onclick = () => { gEject(t); this.lastSel = ''; };
      this.liveTower(t);
    } else if (s) {
      const tier = g.unitTier(s.data.id), td = s.data.tiers[tier], f = factionInfo(s.data.faction);
      p.style.setProperty('--fc', f.color);
      const worker = s.data.role === 'worker', stars = Math.max(...s.units.map((u) => u.stars));
      p.innerHTML = `<div class="sp-head">${th(td.visual.sprite ?? s.data.sprite, s.data.lookTier ?? tier, 56)}<div><div class="sp-name">${td.name} <span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></div>
        <div class="sp-sub">${s.data.name} · ${s.units.length} unit(s) · XP ${s.units.reduce((n, u) => n + u.xp, 0)}${s.data.hero ? ' · HERO' : ''}${s.data.flies ? ' · flies over everything' : ''}${s.data.vehicle ? ' · fires on the move' : ''}</div></div></div>
        <div class="sp-stats">${unitLine(td)}</div>
        <div class="row auto-row"><button class="btn${s.auto ? ' on' : ''}" id="sp-auto" title="Auto (G): this squad runs its role AI; manual orders pause it until done">🤖 Auto ${s.auto ? 'ON' : 'OFF'}</button><span class="sp-sub" id="sp-autotask">${s.auto ? (s.manual ? '⏸ manual order — resumes after' : '▶ ' + (s.autoTask || 'thinking')) : 'waiting for orders'}</span></div>
        ${worker ? '<div class="sp-sub">Workers collect credits, orbs & scrap, repair towers, and spawn energy orbs during waves.</div>' : `
        <div class="seg stance">${STANCES.map(([k, l]) => `<button class="${s.stance === k ? 'on' : ''}" data-stance="${k}">${l}</button>`).join('')}</div>
        <div class="sp-sub">🎯 Targeting</div>${tgtButtons(s.targeting)}`}
        <div class="row"><button class="btn${this.view.queueMode ? ' on' : ''}" id="sp-queue-m" title="Shift-click also queues">➕ Queue</button><button class="btn${this.view.patrolMode ? ' on' : ''}" id="sp-patrol" title="Tap points then Done; or press P">🔁 Patrol</button></div>
        ${!worker && this.mine(s) && s.units.some((u) => u.alive && !u.garrison) ? '<button class="btn possess" id="sp-possess" title="Take direct control of this troop in first person (E); the squad follows">👁 Possess / First-Person <small>(E)</small></button>' : ''}
        <div class="row">${worker ? '<button class="btn" id="sp-org">🧹 Organize Farms</button>' : s.data.flies ? '' : '<button class="btn" id="sp-gar">🏰 Garrison</button><button class="btn" id="sp-ungar">Leave cover</button>'}
        <button class="btn" id="sp-desel">Done</button></div>`;
      for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-stance]'))) el.onclick = () => { g.setStance(s, el.dataset.stance as Stance); this.lastSel = ''; };
      const ps = $('#sp-possess', p); if (ps) ps.onclick = () => this.possessSelected();
      for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-tgt]'))) el.onclick = () => { g.setTargeting(s, el.dataset.tgt as never); this.lastSel = ''; };
      $('#sp-queue-m', p).onclick = () => { this.view.queueMode = !this.view.queueMode; this.view.patrolMode = false; this.lastSel = ''; };
      $('#sp-patrol', p).onclick = () => this.togglePatrol();
      const ga = $('#sp-gar', p); if (ga) ga.onclick = () => { g.garrisonSquad(s); this.lastSel = ''; };
      const ug = $('#sp-ungar', p); if (ug) ug.onclick = () => { g.ungarrisonSquad(s); this.lastSel = ''; };
      const og = $('#sp-org', p); if (og) og.onclick = () => g.orderOrganizeFarms();
      $('#sp-auto', p).onclick = () => { g.setSquadAuto(s, !s.auto); this.lastSel = ''; };
      $('#sp-desel', p).onclick = () => this.select(null, null);
    } else p.innerHTML = '';
  }
  /** Patrol mode: first toggle starts collecting points, second commits them. */
  togglePatrol() {
    const v = this.view;
    if (v.patrolMode) { for (const q of v.selSquads) if (v.patrolPts.length) this.g.patrolSquad(q, v.patrolPts); v.patrolPts = []; v.patrolMode = false; }
    else { v.patrolMode = true; v.queueMode = false; v.patrolPts = []; this.toast('Patrol: tap/click points, then press Patrol (or P) again'); }
    this.lastSel = ''; this.refresh(true);
  }
  private groupPanel(p: HTMLElement, grp: Squad[]) {
    const g = this.g, key = `g${grp.map((q) => q.uid).join(',')}:${g.formation}:${grp.map((q) => q.stance + (q.auto ? 'A' : '')).join('')}:${this.view.queueMode}:${this.view.patrolMode}`;
    if (key === this.lastSel) return;
    this.lastSel = key;
    p.classList.add('show'); p.style.setProperty('--fc', '#7fd3ff');
    const n = grp.reduce((a, q) => a + q.units.length, 0);
    p.innerHTML = `<div class="sp-head"><div class="sp-icon">⬚</div><div><div class="sp-name">${grp.length} squads selected</div><div class="sp-sub">${n} troops · ${[...new Set(grp.map((q) => q.data.name))].join(', ')}</div></div></div>
      <div class="sp-sub">Formation (V)</div><div class="seg form"><button data-form="line" class="${g.formation === 'line' ? 'on' : ''}">━ Line</button><button data-form="column" class="${g.formation === 'column' ? 'on' : ''}">┃ Column</button></div>
      <div class="seg stance">${STANCES.map(([k, l]) => `<button class="${grp.every((q) => q.stance === k) ? 'on' : ''}" data-stance="${k}">${l}</button>`).join('')}</div>
      <div class="row"><button class="btn${this.view.queueMode ? ' on' : ''}" id="sp-queue-m">➕ Queue</button><button class="btn${this.view.patrolMode ? ' on' : ''}" id="sp-patrol">🔁 Patrol</button></div>
      <div class="row"><button class="btn${grp.every((q) => q.auto) ? ' on' : ''}" id="sp-auto" title="Auto (G) for the selection">🤖 Auto ${grp.every((q) => q.auto) ? 'ON' : grp.some((q) => q.auto) ? 'MIXED' : 'OFF'}</button></div>
      <div class="row"><button class="btn" id="sp-gar">🏰 Garrison all</button><button class="btn" id="sp-desel">Done</button></div>`;
    for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-form]'))) el.onclick = () => { g.formation = el.dataset.form as 'line'; this.lastSel = ''; };
    for (const el of Array.from(p.querySelectorAll<HTMLElement>('[data-stance]'))) el.onclick = () => { for (const q of grp) g.setStance(q, el.dataset.stance as Stance); this.lastSel = ''; };
    $('#sp-queue-m', p).onclick = () => { this.view.queueMode = !this.view.queueMode; this.view.patrolMode = false; this.lastSel = ''; };
    $('#sp-patrol', p).onclick = () => this.togglePatrol();
    $('#sp-gar', p).onclick = () => { for (const q of grp) g.garrisonSquad(q); this.lastSel = ''; };
    $('#sp-auto', p).onclick = () => { const on = !grp.every((q) => q.auto); for (const q of grp) g.setSquadAuto(q, on); this.lastSel = ''; };
    $('#sp-desel', p).onclick = () => this.select(null, null);
  }
  /** Ability bar with cooldown sweeps: selected squads' abilities + every Apex Laser Scout's Laser Sweep. */
  private abilityBar() {
    const bar = $('#abilities'); if (!bar) return;
    const g = this.g, items: { key: string; icon: string; name: string; cd: number; max: number; use: () => void; hot: number }[] = [];
    const sel = this.view.selSquads.filter((q) => q.alive);
    const pool = sel.length ? sel : g.squads.filter((q) => q.alive && q.data.abilities?.length);
    for (const id of ['stim', 'emp', 'hijack', 'rally'] as AbilityId[]) {
      const sqs = pool.filter((q) => g.squadAbilities(q).includes(id)); if (!sqs.length) continue;
      const ready = sqs.find((q) => (q.abilityCd[id] ?? 0) <= 0), cd = Math.min(...sqs.map((q) => q.abilityCd[id] ?? 0));
      items.push({ key: id, icon: ABILITIES[id].icon, name: ABILITIES[id].name, cd, max: ABILITIES[id].cooldown, use: () => { const q = ready ?? sqs[0]; g.useAbility(q, id); }, hot: items.length + 1 });
    }
    const st = this.view.selTower, own = st?.ability ? [st] : g.towers.filter((t) => t.alive && t.ability && this.mine(t));
    for (const id of [...new Set(own.map((t) => t.ability!))]) {
      const sms = own.filter((t) => t.ability === id), ready = sms.find((t) => t.abilityCd <= 0 && !t.disabled), t0 = sms[0];
      items.push({ key: id, icon: ABILITIES[id].icon, name: ABILITIES[id].name, cd: Math.min(...sms.map((t) => Math.max(0, t.abilityCd))), max: t0.abilityMax, use: () => (ready ?? t0).useAbility(g), hot: items.length + 1 });
    }
    const sig = items.map((i) => i.key).join(',');
    if (bar.dataset.sig !== sig) {
      bar.dataset.sig = sig; bar.innerHTML = '';
      for (const it of items) {
        const b = h('button', 'abil', `<span class="ai">${it.icon}</span><span class="an">${it.name}</span><kbd>${it.hot}</kbd><i class="acd"></i><em class="at"></em>`);
        b.dataset.ab = it.key; bar.appendChild(b);
      }
    }
    this.abilityUse = items.map((i) => i.use);
    Array.from(bar.children).forEach((el, i) => {
      const it = items[i]; if (!it) return;
      (el as HTMLElement).onclick = () => it.use();
      (el as HTMLElement).classList.toggle('ready', it.cd <= 0);
      $('.acd', el).style.height = `${Math.min(100, (it.cd / it.max) * 100)}%`;
      $('.at', el).textContent = it.cd > 0 ? `${Math.ceil(it.cd)}` : '';
    });
  }
  /** Hotkeys 1..n fire the ability bar. */
  abilityUse: (() => void)[] = [];
  /** t104: Fuse button (partner adjacent) / how-to hint (finished path, no partner) / fused badge. */
  /** t105: hidden cross-type recipe button ("???" until discovered on this browser). */
  private recipeBtn(t: Tower, rp: { o: Tower; r: Recipe } | null, fee: number): string {
    if (!rp || !this.mine(t)) return '';
    const known = isDiscovered(rp.r.id), d = towerById(rp.r.id);
    return `<button class="btn up recipe" id="sp-recipe" style="--bc:${known ? d.mark?.color : '#c9a6ff'}" title="${known ? d.desc : 'These two towers resonate… try fusing them?'}" ${this.g.res.credits < fee ? 'disabled' : ''}>⚛ Fuse with ${rp.o.data.name} → <b>${known ? d.name : '???'}</b> <b>¢${fee}</b>${known ? `<div class="delta">${d.tiers[0].blurb}</div>` : '<div class="delta">An unknown reaction…</div>'}</button>`;
  }
  private fusePanel(t: Tower, fp: Tower | null): string {
    if (t.data.hidden) return `<div class="maxed recipe-tag" style="color:${t.data.mark?.color}">⚛ Hidden fusion · cannot be upgraded or fused</div>`;
    if (t.fused) return '<div class="maxed fused">★ FUSED super-tower</div>';
    if (!canFuseType(t.data)) return '';
    const ft = fusedTier(t.data, t.up), fee = fusionFee(t.data, t.up);
    if (fp && this.mine(t)) {
      const dl = deltaLine(t.t, ft, t.data);
      return `<button class="btn up fuse" id="sp-fuse" title="Merge the highlighted neighbour into this tower: frees one spot" ${this.g.res.credits < fee ? 'disabled' : ''}>⚛ Fuse with neighbour <b>¢${fee}</b><div class="delta">${dl}</div></button>`;
    }
    return `<div class="sp-sub fuse-hint">⚛ Fusion: finish ${PATHS[t.data.id][t.main!].name} on a 2nd ${t.data.name} right next to this one, then fuse them into a ★ super-tower (¢${fee}).</div>`;
  }
  private liveTower(t: Tower) {
    const el = $('#sel-panel .sp-live'); if (!el) return;
    const b = t.buffs.totals;
    const pl = proxLines(t);
    const sh = $('#sel-panel .sp-share'); // t198: what this farm really pays, next to your other farms
    if (sh && t.farm) { const k = this.g.farmShare(t), f = t.t.farm!, m = k * (1 + b.incomePct), txt = `Pays <b>${Math.round(k * 100)}%</b> · about ¢${Math.round((f.income * f.payoutsPerMin * PAY_SECONDS / 60 + f.waveBonus) * m)} a wave. Each extra farm pays less.`; if (sh.innerHTML !== txt) sh.innerHTML = txt; }
    el.innerHTML = `${t.combat ? `<b class="pops" title="Layers popped and bugs killed by this tower">💥 ${t.pops.toLocaleString()} pops</b> · ` : ''}HP ${Math.ceil(t.health.hp)}/${Math.ceil(t.health.max)}${b.bonusMaxHp || b.bonusRangePct ? ` · <span class="buff">Cover buff +${b.bonusMaxHp}HP +${Math.round(b.bonusRangePct * 100)}% range</span>` : ''}${t.disabled ? ' · <span class="bad">OFFLINE</span>' : ''}${pl.length ? `<div class="prox" id="sp-prox"><b>Neighbour effects:</b> ${pl.join(' · ')}</div>` : ''}`;
  }

  // ---------------------------------------------------------------- per-frame
  update(dt: number) {
    this.refreshT -= dt;
    if (this.refreshT <= 0) { this.refreshT = document.body.classList.contains('possess-on') ? 0.6 : 0.15; /* (t297: behind the first-person view nobody reads it) */ this.refresh(false); }
  }
  refresh(_force: boolean) {
    const g = this.g;
    $('#credits').textContent = `${Math.floor(g.res.credits)}`;
    const sc = $('#scrap'); if (sc) sc.textContent = `${g.res.scrap}`;
    $('#lives').textContent = `${g.lives}/${Math.ceil(g.hq.health.max)}`;
    const pe = $('#pop'); if (pe) { pe.textContent = `${g.pop}/${g.popCap}`; pe.parentElement!.classList.toggle('full', g.pop >= g.popCap); }
    const te = $('#tech'); if (te) te.textContent = `${g.tech}`;
    const en = $('#energy-fill'); if (en) en.style.width = `${(g.energy / MAX_ENERGY) * 100}%`;
    const ev = $('#energy'); if (ev) ev.textContent = `${Math.floor(g.energy)}`;
    for (const pb of Array.from(document.querySelectorAll<HTMLElement>('#powers .power[data-power]'))) {
      const id = pb.dataset.power!, pw = POWERS.find((x) => x.id === id)!, cd = g.powerCd[id] ?? 0;
      pb.classList.toggle('on', this.view.power === id);
      pb.classList.toggle('poor', !g.canCast(id));
      $('.pcd', pb).style.height = `${(cd / pw.cooldown) * 100}%`;
    }
    { // t106 crit %, Overload level, Rage state
      const ce = $('#crit'); if (ce) ce.textContent = `${Math.round(g.critPct * 100)}%`;
      const oe = $('#ovl'); if (oe) {
        const tag = g.overload && g.overloadRoute !== 'balanced' ? ` ${g.overloadRoute[0].toUpperCase() + g.overloadRoute.slice(1)}` : '';
        oe.textContent = `Lv ${g.overload}${tag}`;
        oe.parentElement!.title = g.overload
          ? `Overload Core Lv ${g.overload} (${g.overloadRoute}): Sky +${Math.round((overloadRouteMul(g.overload, g.overloadRoute, 'sky') - 1) * 100)}% · Plated +${Math.round((overloadRouteMul(g.overload, g.overloadRoute, 'plated') - 1) * 100)}% · Rush +${Math.round((overloadRouteMul(g.overload, g.overloadRoute, 'rush') - 1) * 100)}%`
          : 'Overload Core: +5% tower damage per level (buy it in the ability bar)';
      }
      const oc = $('#ovl-cost'), ob = $<HTMLButtonElement>('#btn-overload');
      if (oc && ob) { const max = g.overload >= OVERLOAD.max, cost = overloadCost(g.overload); oc.textContent = max ? 'MAX' : `¢${cost}`; ob.classList.toggle('poor', max || g.res.credits < cost); $('.pn', ob).textContent = `Overload ${g.overload ? 'Lv ' + g.overload : ''}`.trim(); }
      const rb = $('#btn-rage');
      if (rb) { rb.classList.toggle('on', g.rageT > 0); rb.classList.toggle('poor', g.rageCd > 0 && g.rageT <= 0); $('.pcd', rb).style.height = g.rageT > 0 ? '0%' : `${(g.rageCd / (RAGE.dur + RAGE.cd)) * 100}%`; $('.pc', rb).textContent = g.rageT > 0 ? `${Math.ceil(g.rageT)}s` : g.rageCd > 0 ? `${Math.ceil(g.rageCd)}s` : 'X'; }
      document.body.classList.toggle('raging', g.rageT > 0);
    }
    $('#wave').textContent = g.waves.freeplay ? `Freeplay ${g.waves.current}` : `${g.waves.current}/${g.waves.total}`;
    $('#wave').parentElement!.classList.toggle('freeplay', g.waves.freeplay);
    { const ph = g.dayMix.phase, el = document.getElementById('clock-stat'); if (el && el.dataset.ph !== ph) { el.dataset.ph = ph; el.innerHTML = `${PHASE_ICON[ph]} <b>${PHASE_NAME[ph]}</b>`; } } // GMMG-48
    const next = g.waves.next;
    const planned = !g.waves.active ? g.waves.plan(g) : null;
    $('#wave-info').textContent = g.waves.active ? `${g.waves.remainingToSpawn} incoming · ${g.enemies.length} on field${g.allies.length ? ` · 🌀${g.allies.length} hypnotized` : ''}` : planned ? `Next: ${describePlan(planned)}` : next ? `Next: ${describeWave(next)}` : 'All waves cleared';
    this.wavePreview();
    this.threatBrief(); this.pick.refresh(); // t268
    this.bossBar();
    {
      const sb = $<HTMLButtonElement>('#btn-start'), early = g.waves.earlyBonus(g);
      sb.disabled = (g.waves.active && !early) || g.state !== 'playing';
      const txt = early ? `⏭ Call Early +¢${early}` : '▶ Start Wave';
      if (sb.textContent !== txt) { sb.textContent = txt; sb.classList.toggle('early', !!early); sb.title = early ? `Send the next wave now (Space): get this wave's clear bonus plus ¢${early} extra. The last enemies stay on the road.` : 'Start the next wave (Space)'; }
    }
    $('#btn-auto').classList.toggle('on', g.waves.auto);
    $('#btn-pause').textContent = g.paused ? '▶' : '⏸';
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-speed]'))) b.classList.toggle('on', +b.dataset.speed! === g.speed);
    { const sb = document.getElementById('btn-speed'); const t = `${g.speed}×`; if (sb && sb.textContent !== t) { sb.textContent = t; sb.classList.toggle('on', g.speed > 1); } }
    for (const c of Array.from(document.querySelectorAll<HTMLElement>('#tower-cards .card'))) {
      const d = towerById(c.dataset.tower!);
      c.classList.toggle('poor', g.res.credits < d.tiers[0].cost);
      c.classList.toggle('on', this.view.placing === d.id);
    }
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('#troop-bar .troop'))) {
      const id = $('.deploy', b).dataset.unit!, d = unitById(id), tier = g.unitTier(id), nt = d.tiers[tier + 1];
      const cd = g.deployCd[id] ?? 0, n = g.squadCount(id);
      $('.deploy', b).classList.toggle('poor', !d.free && !g.canDeploy(id));
      $('.deploy', b).classList.toggle('on', this.view.deploying === id);
      $('.tname', b).textContent = d.free ? `${d.tiers[tier].name} ${n ? '✓ on field' : '(next match)'}` : `${d.tiers[tier].name} (${n}/${d.maxSquads})`;
      $('.cd', b).style.height = `${(cd / d.cooldown) * 100}%`;
      const r = $<HTMLButtonElement>('.research', b);
      const need = g.researchTech(id), techLock = !!nt && g.tech < need;
      r.innerHTML = nt ? `⬆ ${nt.name}<br><b>¢${nt.cost}</b>${techLock ? ` <span class="lock">⚛${need}</span>` : ''}` : '★ Max';
      r.disabled = !nt || g.res.credits < nt.cost || techLock;
      r.title = nt ? `Research ${nt.name}: ${nt.blurb}\n${unitLine(nt)}${techLock ? `\nRequires Tech ${need} (Reactors)` : ''}` : '';
      const blk = g.fieldBlock(id);
      if (d.free) { $('.deploy', b).title = `${d.desc}\nYou get one free at the start of every match — no need to buy it.`; continue; }
      $('.deploy', b).title = `${d.desc}\nPop ${d.population}${d.tech ? ` · Tech ${d.tech}` : ''}${blk ? `\n⛔ ${blk}` : ''}`;
      $('.deploy', b).classList.toggle('locked', !!blk && g.tech < d.tech);
    }
    const farms = g.farms().length, workers = g.workers().length;
    const ob = $<HTMLButtonElement>('#btn-organize');
    ob.classList.toggle('ready', farms >= 2 && workers > 0);
    ob.title = `Farms: ${farms} · Farmhands: ${workers}. A Farmhand walks over and packs the farms into a tight grid near their centre, freeing build space.`;
    $('#mode-hint').textContent = this.view.placing ? `Placing ${towerById(this.view.placing).name}: click open ground — green = OK, red = blocked (Shift = keep placing, Esc/right-click = cancel)`
      : this.view.deploying ? `Deploy ${unitById(this.view.deploying).name}: click where ${unitById(this.view.deploying).flies ? 'it should fly' : 'the drop pod should land'}`
      : this.view.power === 'mac' ? 'Orbital Barrage: click a lane — the strike runs along the road (Esc cancels)'
      : this.view.power === 'heal' ? 'Heal Drop: click to drop a medical canister on your troops / towers / base'
      : this.view.rallyFor ? 'Click to set the Barracks rally point'
      : this.view.patrolMode ? `Patrol: tap points (${this.view.patrolPts.length}) then press 🔁 Patrol / P to start the loop`
      : this.view.queueMode ? 'Queue: each tap adds a waypoint (Shift-click on desktop)'
      : this.view.boxMode ? 'Box-select: drag a box around troops' : '';
    const orbs = $('#orbs'); if (orbs) orbs.textContent = `${g.stats.orbs}`;
    const bm = $('#btn-box'); if (bm) bm.classList.toggle('on', this.view.boxMode);
    const au = $('#btn-autoarmy'); if (au) {
      const on = !!g.autoArmy[g.localPid], compact = document.body.classList.contains('hud-compact');
      au.classList.toggle('on', on); au.title = on ? 'Auto Army ON' : 'Auto Army OFF';
      const lab = au.querySelector('.btn-lab');
      if (compact) { if (au.childNodes[0] && au.childNodes[0].nodeType === 3) au.childNodes[0].textContent = '🤖 '; if (lab) lab.textContent = on ? 'ON' : 'OFF'; }
      else { const t = on ? '🤖 Auto: ON' : '🤖 Auto: OFF'; if (lab) { if (au.childNodes[0] && au.childNodes[0].nodeType === 3) au.childNodes[0].textContent = '🤖 '; lab.textContent = on ? 'Auto: ON' : 'Auto: OFF'; } else if (au.textContent !== t) au.textContent = t; }
    }
    this.abilityBar();
    this.selPanel();
    this.syncPossessFab();
  }

  toast(text: string, color?: string) {
    const t = h('div', 'toast', text); if (color) t.style.borderColor = color;
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3200);
  }
  private gameOver(won: boolean) {
    if (this.g.overrun) return; // t78: Overrun draws its own end screen
    const o = $('#gameover'), g = this.g;
    o.innerHTML = `<div class="panel"><h1>${won ? '🏆 Frontier Holds!' : '💥 The line broke'}</h1>
      <p class="go-diff">${g.diff.icon} ${g.diff.name} · ${g.map.name}</p>
      <p>Waves cleared: ${g.waves.freeplay ? `Freeplay ${g.waves.index}` : `${g.waves.index}/${g.waves.total}`} · Kills: ${g.stats.kills} · HQ: ${g.lives} · Hypnotized: ${g.stats.hypno} · Bosses felled: ${g.stats.bossKills}</p>
      <div class="row go-btns">${won ? '<button class="btn big go" id="btn-freeplay" title="Keep playing with endlessly scaling waves">♾ Freeplay</button>' : ''}<button class="btn big" id="btn-again">Play again</button></div>
      ${won ? '<p class="hint">Freeplay keeps your base and towers and sends endless, ever-tougher waves (bosses every 10).</p>' : ''}</div>`;
    o.classList.add('show');
    $('#btn-again', o).onclick = () => location.reload();
    const fp = o.querySelector<HTMLElement>('#btn-freeplay');
    if (fp) fp.onclick = () => { if (g.startFreeplay()) { o.classList.remove('show'); this.refresh(true); } };
  }
  /** Dynamic wave preview: icon chips for the next (or still-spawning) wave. */
  private wavePreview() {
    const el = document.getElementById('wave-preview'); if (!el) return;
    const g = this.g, w = g.waves.active ? null : g.waves.next;
    const planned = !g.waves.active ? g.waves.plan(g) : null;
    const ids = g.waves.active ? g.waves.pending() : planned ? planned.queue.map((q) => q.id) : w ? w.groups.flatMap((gr) => Array(gr.count).fill(gr.enemy) as string[]) : [];
    const m = new Map<string, number>(); for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    const sig = `${g.waves.active}|${g.waves.index}|${[...m].map(([k, v]) => k + v).join()}`;
    if (el.dataset.sig === sig) return; el.dataset.sig = sig;
    const chips = [...m].sort((a, b) => (ENEMIES[b[0]].boss ? 1 : 0) - (ENEMIES[a[0]].boss ? 1 : 0)).map(([id, n]) => {
      const d = ENEMIES[id], tags = enemyTags(id);
      const img = IMG[d.sprite] ? `<img src="${(IMG[d.sprite] as HTMLImageElement).src}" alt="">` : `<i style="background:${d.color}"></i>`;
      return `<span class="wp-chip${d.boss ? ' boss' : ''}" title="${d.name}: ${tags.map((t) => TAG_NAMES[t]).join(', ') || 'basic'}">${img}<b>${n}</b>${tags.map((t) => `<em>${t}</em>`).join('')}</span>`;
    });
    const head = g.waves.active ? `Wave ${g.waves.current} · still coming` : w ? `${g.waves.freeplay ? 'Freeplay' : 'Next'} wave ${g.waves.index + 1}${w.boss ? ' · <span class="bad">⚠ BOSS</span>' : ''}` : 'All waves cleared';
    el.innerHTML = `<span class="wp-head">${head}</span>${chips.join('')}`;
    el.hidden = !chips.length && g.waves.active;
  }
  /** Big boss HP bar (top of the battlefield) with phase pips. */
  private bossBar() {
    const el = document.getElementById('boss-bar'); if (!el) return;
    const b = this.g.enemies.filter((e) => e.alive && e.data.bossKit).sort((x, y) => y.maxHp - x.maxHp)[0];
    el.hidden = !b; if (!b) return; if (b.data.drake && !document.body.classList.contains('possess-on')) introduce(b); // t272
    const k = b.data.bossKit!, phases = k.frenzy ? 3 : 2;
    el.innerHTML = `<div class="bb-name">💀 ${b.data.name} <span>PHASE ${b.bossPhase}/${phases}${b.bossPhase === 1 ? ' · plated + shielded' : b.bossPhase === 2 ? ' · reinforcements + attacks' : ' · FRENZY'}</span></div>
      <div class="bb-bar"><i class="bb-hp" style="width:${(b.hp / b.maxHp) * 100}%"></i>${b.maxShield ? `<i class="bb-sh" style="width:${(b.shield / b.maxShield) * 100}%"></i>` : ''}<s style="left:50%"></s>${k.frenzy ? '<s style="left:20%"></s>' : ''}</div>`;
  }
  private bindBrief() {
    const chip = document.getElementById('tb-chip'), panel = document.getElementById('threat-brief');
    if (!chip || !panel) return;
    chip.onclick = (ev) => { ev.stopPropagation(); const on = panel.classList.toggle('open'); chip.classList.toggle('on', on); chip.setAttribute('aria-expanded', String(on)); };
    document.addEventListener('pointerdown', (ev) => {
      if (!panel.classList.contains('open')) return;
      const t = ev.target as Node;
      if (panel.contains(t) || chip.contains(t)) return;
      panel.classList.remove('open'); chip.classList.remove('on'); chip.setAttribute('aria-expanded', 'false');
    });
    panel.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('.tb-x')) { this.closeBrief(); return; }
      const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-ct], [data-or]');
      if (!t) return;
      if (t.dataset.ct) this.g.setContract(t.dataset.ct as ContractId);
      if (t.dataset.or) this.g.setOverloadRoute(t.dataset.or as import('../systems/Boosts').OverloadRoute);
      panel.dataset.sig = ''; this.refresh(true);
    });
  }
  /** t199: the brief never opens by itself: 📋 in the top bar opens it, ✕, a click outside or the next wave closes it. */
  private closeBrief() {
    document.getElementById('threat-brief')?.classList.remove('open');
    const c = document.getElementById('tb-chip'); c?.classList.remove('on'); c?.setAttribute('aria-expanded', 'false');
  }
  private briefWave = false;
  /** t109 Threat Brief: post-scaling counts, threat class, lane split; contracts + routing. */
  private threatBrief() {
    const el = document.getElementById('threat-brief'), chip = document.getElementById('tb-chip');
    if (!el) return;
    const g = this.g, show = g.state === 'playing' && !g.overrun && g.briefUnlocked();
    document.body.classList.toggle('tb-on', show);
    if (chip) chip.hidden = !show;
    if (!show) { el.hidden = true; return; }
    if (g.waves.active && !this.briefWave) this.closeBrief();
    this.briefWave = g.waves.active;
    const lanes = Math.max(1, g.paths.length);
    const plans: WavePlan[] = [];
    if (g.waves.active) {
      // current remaining + the wave after it
      const cur = g.waves.plan(g, g.waves.index);
      if (cur) {
        const left = new Map<string, number>();
        for (const s of g.waves.pending()) left.set(s, (left.get(s) ?? 0) + 1);
        cur.groups = cur.groups.map((gr) => ({ ...gr, count: left.get(gr.id) ?? 0 })).filter((gr) => gr.count > 0);
      }
      if (cur && cur.groups.length) plans.push(cur);
      const nxt = g.waves.plan(g, g.waves.index + 1); if (nxt) plans.push(nxt);
    } else {
      const a = g.waves.plan(g); if (a) plans.push(a);
      const b = g.waves.plan(g, g.waves.index + 1); if (b) plans.push(b);
    }
    const ctOn = g.contractsUnlocked() && !g.waves.active;
    const orOn = g.routingUnlocked() && !g.waves.active;
    const sig = `${g.waves.active}|${g.waves.index}|${g.contract}|${g.overloadRoute}|${g.overload}|${plans.map((p) => p.wave + ':' + p.groups.map((x) => x.id + x.count).join()).join('|')}|${el.classList.contains('open')}`;
    if (el.dataset.sig === sig) { el.hidden = false; return; }
    el.dataset.sig = sig;
    const wavesHtml = plans.map((p) => {
      const top = topThreats(p.groups, 3);
      const rows = top.map((gr) => {
        const tags = [gr.air ? '🪽 air' : 'ground', gr.armored ? '⛨ armored' : '', gr.shielded ? '🛡 shield' : '', gr.boss ? '💀 boss' : '', gr.cls].filter(Boolean).join(' · ');
        const split = laneSplit(gr.lanes, lanes);
        return `<div class="tb-g"><b>${gr.count} ${gr.name}</b><span class="tb-meta">${fmtHp(gr.hp)} HP each · ${tags}${split ? ' · ' + split : ''}</span></div>`;
      }).join('');
      return `<div class="tb-wave"><div class="tb-wtitle">Wave ${p.wave}${p.boss ? ' · <span class="bad">⚠ BOSS</span>' : ''}${g.waves.active && p.wave === g.waves.current ? ' · still coming' : ''}</div>${rows || '<div class="tb-meta">cleared</div>'}</div>`;
    }).join('');
    const ctHtml = (g.contractsUnlocked() ? `<div class="tb-sec">One-wave contract</div><div class="tb-row">${CONTRACTS.map((c) =>
      `<button type="button" data-ct="${c.id}" class="${g.contract === c.id ? 'on' : ''}" ${g.waves.active ? 'disabled' : ''} title="${c.tip}"><b>${c.name}</b><small>${c.short}</small></button>`).join('')}</div><div class="tb-hint">${g.waves.active ? `Locked: ${CONTRACT_BY_ID[g.contract].name} this wave.` : 'Optional. Auto Waves stays Neutral unless you pick first. Closes when the wave starts.'}</div>` : '');
    const orHtml = (g.routingUnlocked() ? `<div class="tb-sec">Overload Routing · Lv ${g.overload}</div><div class="tb-row">${OVERLOAD_ROUTES.map((r) => {
      const sky = Math.round((overloadRouteMul(g.overload, r.id, 'sky') - 1) * 100);
      const pl = Math.round((overloadRouteMul(g.overload, r.id, 'plated') - 1) * 100);
      const ru = Math.round((overloadRouteMul(g.overload, r.id, 'rush') - 1) * 100);
      return `<button type="button" data-or="${r.id}" class="${g.overloadRoute === r.id ? 'on' : ''}" ${g.waves.active ? 'disabled' : ''} title="${r.tip}"><b>${r.name}</b><small>Sky +${sky}% · Plate +${pl}% · Rush +${ru}%</small></button>`;
    }).join('')}</div><div class="tb-hint">${g.waves.active ? 'Locked during the wave.' : 'Optional. Change only between waves.'}</div>` : g.overload > 0 && g.nextWaveNum < 31 ? `<div class="tb-hint">Overload Routing unlocks at wave 31 with Core Lv 4+.</div>` : '');
    const range = plans.length ? `Waves ${plans[0].wave}${plans[1] ? '–' + plans[1].wave : ''}` : '';
    el.innerHTML = `<button type="button" class="tb-x" title="Hide the Threat Brief" aria-label="Hide the Threat Brief">‹ Back</button><div class="tb-head">Threat Brief <span class="tb-sub">${range} · post-scale counts</span></div>${wavesHtml}${ctHtml}${orHtml}`;
    el.hidden = false;
    void ctOn; void orOn;
  }
  /** Compact phone HUD (t126): one-row stats, ☰ overflow, docked powers/troops,
   *  and a landscape-phone layout when the viewport is short and narrow. */
  private compactTopbar() {
    const more = document.getElementById('hud-more')!, btn = document.getElementById('btn-more')!, sp = document.getElementById('btn-speed')!;
    const items = ['#scrap-stat', '#pop-stat', '#tech-stat', '#energy-stat', '#orbs-stat', '#crit-stat', '#ovl-stat', '#btn-auto', '#btn-pause', '[data-speed="1"]', '[data-speed="2"]', '[data-speed="4"]', '#btn-sfx', '#btn-music', '#btn-voice', '#btn-bug'].map((q) => document.querySelector<HTMLElement>('#topbar ' + q)).filter((e): e is HTMLElement => !!e);
    const marks = items.map((e) => { const c = document.createComment('hud-slot'); e.before(c); return c; });
    const powers = document.getElementById('powers')!, tray = document.getElementById('dock-tray')!, chrome = document.getElementById('dock-chrome')!;
    const bottom = document.getElementById('bottombar')!, side = document.getElementById('side')!, layout = document.getElementById('layout')!;
    const powersMark = document.createComment('powers-slot'); powers.before(powersMark);
    const sideMark = document.createComment('side-slot'); side.before(sideMark);
    const bottomMark = document.createComment('bottom-slot'); bottom.before(bottomMark);
    const close = () => { more.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('on'); };
    btn.onclick = (ev) => { ev.stopPropagation(); const open = more.hidden; more.hidden = !open; btn.setAttribute('aria-expanded', String(open)); btn.classList.toggle('on', open); };
    document.addEventListener('pointerdown', (ev) => { if (!more.hidden && !more.contains(ev.target as Node) && ev.target !== btn) close(); });
    sp.onclick = () => { const order = [1, 2, 4]; this.g.speed = order[(order.indexOf(this.g.speed) + 1) % order.length] ?? 1; };
    const mq = window.matchMedia('(max-width: 820px)');
    const land = window.matchMedia('(max-height: 500px) and (max-width: 1100px)');
    const mid = window.matchMedia('(min-width: 821px) and (max-width: 1600px) and (min-height: 501px)');
    let portraitInited = false;
    const apply = () => {
      const compact = mq.matches || land.matches, isLand = land.matches, m = mid.matches;
      btn.hidden = !compact; sp.hidden = !m; document.body.classList.toggle('hud-compact', compact); document.body.classList.toggle('hud-land', compact && isLand); document.body.classList.toggle('hud-mid', m);
      if (compact) {
        for (const e of items) more.appendChild(e);
        if (tray && chrome && layout) {
          tray.appendChild(powers);
          chrome.appendChild(side);
          chrome.appendChild(bottom);
          layout.appendChild(tray);
          layout.appendChild(chrome);
        }
        if (!isLand && !portraitInited) { document.body.classList.add('dock-collapsed'); this.syncDockBtn(); portraitInited = true; }
        if (isLand) { document.body.classList.remove('dock-collapsed'); this.syncDockBtn(); }
        this.syncFormBtn();
      } else {
        items.forEach((e, i) => marks[i].after(e)); close();
        if (powersMark.parentNode) powersMark.after(powers);
        if (sideMark.parentNode) sideMark.after(side);
        if (bottomMark.parentNode) bottomMark.after(bottom);
        this.syncFormBtn();
      }
      this.syncPossessFab();
    };
    mq.addEventListener('change', apply); land.addEventListener('change', apply); mid.addEventListener('change', apply); apply();
  }
  /** Open the matching drawer tab when the player selects a tower or squad on a phone. */
  private ensureDockForSelection(t: Tower | null, s: Squad | null, group?: Squad[]) {
    if (!document.body.classList.contains('hud-compact')) return;
    if (!(t || s || group?.length)) return;
    document.body.classList.remove('dock-collapsed');
    this.syncDockBtn();
    const id = t ? 'btn-mode-build' : 'btn-mode-troops';
    const b = document.getElementById(id);
    if (b && !b.classList.contains('on')) b.click();
  }
  private syncDockBtn() {
    const b = document.getElementById('btn-dock'); if (!b) return;
    const open = !document.body.classList.contains('dock-collapsed');
    b.textContent = open ? '▾' : '▴';
    b.setAttribute('aria-expanded', String(open));
    b.title = open ? 'Collapse the drawer' : 'Expand the drawer';
  }
  private syncFormBtn() {
    const formBtn = document.getElementById('btn-form'); if (!formBtn) return;
    const line = this.g.formation === 'line', compact = document.body.classList.contains('hud-compact');
    const lab = formBtn.querySelector('.btn-lab');
    if (formBtn.childNodes[0] && formBtn.childNodes[0].nodeType === 3) formBtn.childNodes[0].textContent = line ? '━ ' : '┃ ';
    if (lab) lab.textContent = line ? 'Line' : 'Column';
    else formBtn.textContent = compact ? (line ? '━' : '┃') : (line ? '━ Line' : '┃ Column');
  }
  private syncPossessFab() {
    const fab = document.getElementById('btn-possess'); if (!fab) return;
    const compact = document.body.classList.contains('hud-compact');
    const t = this.view.selTower, s = this.view.selSquad;
    const ok = !!(compact && ((t && t.alive && t.combat && this.mine(t)) || (s && s.alive && s.data.role !== 'worker' && this.mine(s) && s.units.some((u) => u.alive && !u.garrison))));
    fab.hidden = !ok;
  }

}


const TAG_NAMES: Record<string, string> = { '⛏': 'digs under your towers and comes up where the ground cracks: blow it out with explosions', '⚡': 'fast', '⛨': 'armored', '🪽': 'flying', '🛡': 'shielded', '💀': 'boss', '🐘': 'heavy', '💨': 'thick smoke that hides bugs from your towers: shoot him first, or blow it away with explosions', '💚': 'heals the hive around it: take it out first', '🛞': 'armoured in front, rolls in a straight line: hit it from the side or while it sits dazed' };
function enemyTags(id: string): string[] {
  const d = ENEMIES[id], t: string[] = [];
  if (d.boss) t.push('💀');
  if (d.speed >= 70) t.push('⚡');
  if ((d.armored ?? 0) > 0 || d.bossKit) t.push('⛨');
  if (d.flying || d.air) t.push('🪽');
  if (d.shield) t.push('🛡');
  if (d.smoker) t.push('💨');
  if (d.mender) t.push('💚'); if (d.roller) t.push('🛞'); if (d.prowler) t.push('🩸'); if (d.digger) t.push('⛏');
  return t;
}
function describeWave(w: { groups: { enemy: string; count: number }[] }) {
  const m = new Map<string, number>();
  for (const g of w.groups) m.set(g.enemy, (m.get(g.enemy) ?? 0) + g.count);
  return [...m].map(([k, v]) => `${v} ${k}`).join(', ');
}
function describePlan(p: WavePlan) {
  const m = new Map<string, number>();
  for (const g of p.groups) m.set(g.id, (m.get(g.id) ?? 0) + g.count);
  return [...m].map(([k, v]) => `${v} ${k}`).join(', ');
}

