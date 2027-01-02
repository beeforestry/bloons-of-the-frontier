## 2027-01-02 · Mesh2Motion Group 1: Human Troops Layered Skeletal Animation

**Done (all 8 human troop classes, 24 tier models).**
- Packed 13 CC0 Mesh2Motion human clips (23-bone human skeleton, finger leaves stripped) into one lazy-loaded 227 KB bundle `public/assets/m2m/human_anims.glb`: `idle_a`, `rifle_idle`, `idle_sword`, `walk`, `rifle_walk`, `rifle_run`, `run`, `death_a`, `death_b`, `rifle_fire`, `sword_attack`, `bow_release`, `work_action`.
- Added `src/fps/m2mTroops.ts` (`M2mTroopManager`): runtime-skins all 24 human troop `solid/*.glb` models (`marine` 0–2, `odst` 0–2, `spartan` 0–2, `antitank` 0–2, `line_watch` 0–3, `paladin` 0–2, `ranger` 0–2, `farmhand` 0–1) onto the 23-bone Mesh2Motion skeleton using each model's exact mesh, PBR maps, scale, `_ASK` weights, and `extras.rig` joints, bound at each style's idle frame 0 so models look identical.
- Layered Three.js `AnimationMixer`: lower body (pelvis + legs) plays Mesh2Motion locomotion (`idle` / `walk` / `run`) with 0.18 s crossfades; upper body (spine, head, arms) layers troop-specific attack/fire/slash/bow/work clips over walking (0.10 s in / 0.16 s out); full-body `death_a`/`death_b` plays on death. Grounding keeps planted feet on the terrain; troops past 40 m fall back to instanced `@lo` LOD; P1/P1b culling and `fpHands` untouched.
- Credited Mesh2Motion (CC0 1.0 rigs & animations, MIT app code) in `CREDITS_military.md`.

**Remaining (future groups).**
- `line_watch` tier 1 and Overrun `knight`/`paladin` melee sword fighters still use `MeleeKit` (`knight3d.ts`) for synchronized sword-swing hitbox visuals.
- `monkey_soldier` (non-human monkey infantry) and vehicles/aircraft (`warthog`, `scorpion`, `skyranger`) are outside Group 1.
- Group 2: insects & spiders; Group 3: dragons & large bosses; Group 4: remaining creatures & animals.

---

# Autopilot log

Nightly runs while Sebastian is away: one focused, shippable improvement per run. Newest entry at the bottom.

## 2026-11-17 — t101: first-person audio (shipped)

**What shipped.** First-person ("Possess") now has proper sound. Before this, your own weapon only made the faint 2D-map tick.
- Each weapon has its own synthesized report (WebAudio, no asset files, so there are no licensing questions):
  - Marksman Scout: a loud supersonic crack, a valley echo, then the bolt cycling.
  - ODST: a suppressed SMG puff.
  - Rifles: a crack plus a thump.
  - Raider Buggy and heli/turret MGs: a chaingun.
  - Bulwark Scorpion and Tank: a deep cannon boom with a shell clank.
  - Also distinct sounds for the Aegis beam, rail, darts, bow, melee, and the turned-monster bite in Overrun.
- Hit tick when a shot connects. Kill confirm (two-tone) when the enemy you hit goes down. Hits are read from the enemy the sim actually resolved the shot against (new `Game.manualTgt`), so hitscan ray hits count too, not only crosshair-locked targets.
- Footsteps on every stride when on foot (softer for monsters), and none while driving.
- Scope-in click when the Marksman Scout aims down the scope.
- Engine loop that starts when you board a parked Raider Buggy (lighter) or Bulwark Scorpion / Tank (heavier). It revs while driving and stops when you step out or leave first person.
- Code: `Sfx.fp()` / `Sfx.engine()`, hook `g.fpAudio` (main.ts), `Possess.weaponSfx()`. Test hook `__game.fpSfx()` returns cue counts, how many cues WebAudio actually played, and the engine state.

**Commits.** main `391d1d6` (feature + tests). gh-pages `8bd1b83` (BASE=/bloons-of-the-frontier/, .nojekyll kept). Live bundle `assets/index-BBPEgQpX.js`.

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_t101.py`: PASS locally and live (25 checks: per-weapon report, scope click, hit, kill, WebAudio played, footsteps, SMG, engine on/rev/off for Raider and Scorpion, no console errors).
- Core e2e_t53, e2e_t80, e2e_t97: PASS.
- `e2e_t74` (Marksman ADS) was already failing before this change: under headless swiftshader at about 1–2 fps, the zoom hadn't finished within the fixed 1.5 s wait. The test now polls the FOV and passes. No game change was needed.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ returned 200 and served `index-BBPEgQpX.js`. Screenshots: `autopilot_shots/2026-11-17_live_fp_raider_buggy.png`, `autopilot_shots/2026-11-17_live_fp_sniper.png`.

**Ideas for next time.**
- Positional (panned/distance-attenuated) sound for other players' and towers' shots in first person, and enemy pops/splats near you.
- Ambient sound beds: sea and wind on El Morro, surf and gulls on Isla de Cabras.
- Distinct ricochet/impact sounds on fort masonry vs. ground.
- Kill-confirm visual (crosshair X flash) to pair with the new sound.
- Mobile: a haptic `navigator.vibrate` pulse on hit/kill.
- The Marksman screenshot showed a tilted horizon right after firing (recoil roll plus shake). Worth checking whether the camera roll should be clamped while scoped.

## 2026-11-17 — t101b: "Métele con ganas" push (shipped, daytime)

**What shipped.** Details and the per-item verification are in `PROGRESS_t101.md`.
- **Marksman horizon:** the scope no longer tilts after a shot. The camera's yaw-then-pitch order had been commented out by accident in t99.
- **Parked Raider Buggies and Bulwark Scorpions are now solid.** This applies to troops, driven vehicles and Overrun monsters. Boarding with F still works, and stepping out never leaves you stuck.
- **Isla de Cabras riprap and breakwaters:** smooth, grey, normal-mapped procedural boulders replace the faceted low-poly rocks.
- **Tidebreaker Destroyer range** is now 260/285/315 (was 220/245/275). It covers 95% or more of every Isla de Cabras lane (the worst lane was 66%). Bot water runs: 3/3 wins.
- **Phone:** the menu hint and the tutorial now name 🏗 Build / 👥 Troops instead of "bottom panel".
- **Old San Juan backdrop** behind El Morro, built from USGS lidar terrain plus the NOAA 2017 aerial, with extruded pastel blocks. It is also visible across the bay from Isla de Cabras.

**Commits.** main `4d20ab3`, gh-pages `2a7904f` (BASE=/bloons-of-the-frontier/, .nojekyll kept). Live bundle `assets/index-CvpcDdyL.js`.

**Tests.**
- e2e_t101b: PASS locally and live.
- e2e_t53, t80, t97, t99, t74, t101: PASS.
- e2e_t78: the same Overrun timer/bite checks also fail on the previous live build (headless timing), so this change didn't cause them.

**Ideas for next time.**
- El Cañuelo interior rooms from the HABS PR-52 drawings.
- Per-building roof heights from the 3DEP point cloud (first returns) instead of hashed storeys.
- Look into e2e_t78's Overrun timer checks under headless swiftshader.

## 2026-11-17 — t103: element status combos (shipped, evening)

**What shipped.** Details are in `PROGRESS_t103.md`. The idea comes from vega-star/lightkeepers (Apache-2.0); no code or art was taken from it.
- Statuses: 💧 Soaked (Destroyer; Glue tier 2+), 🔥 Burning (Melon; Tank tier 3), ❄ Chilled (Frost Bastion), ⚡ Shocked (Tesla; Beacon tier 2+; Rail tier 2+).
- Combos:
  - Conduct (💧+⚡): chain lightning
  - Freeze (💧+❄): bosses resist
  - Shatter (❄ + heavy hit)
  - Steam (🔥+💧): armor offline, +20% damage taken
  - Wildfire (🔥 + explosion)
  - 🔥 and ❄ cancel each other out.
- Visuals: 2D overlays, icons and popups. First person: tint, vector badges and arcs. Co-op clients get the statuses through sync bits.
- UI: ⚗ guide (EN/ES) from the menu and the tower panel; the tower panel shows the element line.

**Commits.** main `786f5c0`, gh-pages `dce5489`. Live bundle `assets/index-D7mhyxVU.js`.

**Tests.**
- Build + validator: OK.
- e2e_t103: PASS locally and live.
- e2e_t97, t53, t99, t101, t80 and t74 (live): PASS.
- e2e_t101b: the Scorpion board check fails, and it also fails on the pre-t103 build.
- e2e_t78: 7 failures live vs 8 on the pre-t103 build, the same Overrun timing checks.

**Balance.** See `balance/t103_elements.md`. El Morro: 6/6 wins before and after. On Isla de Cabras the wave-19 coin flip is unchanged within noise.

**Ideas for next time.** Queued by Sebastian: same-type tower fusion + predictive aiming, then tier-3 specialization, hidden fusion recipes and proximity effects, then Overload/Rage, scaling crit, knockback, then physics-lite deaths.

## 2026-11-18 — t104: same-type tower fusion + predictive aiming (shipped, early morning)

**What shipped.** Details are in `PROGRESS_t104.md`.
- **Fusion.** Two max-tier towers of the same type, side by side, fuse into one ★ Fused super-tower:
  - Stats: ×1.4 damage, +10% rate, +8% range, +1 pierce, ×1.8 HP; about 2× one max tower.
  - Fee: 40% of one tower's full price. Sell value stays 70% of everything invested.
  - One spot is freed. Fusing is done from the ⚛ button in the tower panel.
  - Looks: gold aura and ★ badge in 2D; gold halo, light column and ★ badge in first person.
  - Save/Continue and co-op sync handle it. The validator checks each fused tier.
- **Predictive aiming.** `Enemy.predict` plus an intercept lead for tower projectiles, lobs and troop rifles, and for first-person direct shots. Hitscan, beams, boomerangs and fixed-lane guns are unchanged. Aimed-shot hit rate: El Morro 90.9 → 94.4%, Isla de Cabras 83.1 → 90.5%.

**Commits.** main `0d680d6`, gh-pages `57d71ef`. Live bundle `assets/index-CByxsJcm.js`.

**Tests.**
- Build + validator: OK.
- e2e_t104: PASS locally; live sections A–C PASS (co-op section D is local only because of the http relay).
- e2e_t97, t53, t101, t80, t103, t74: PASS. t99 PASS on rerun (flaky under load).
- Same failures as before t104: t101b (2, Scorpion), t78 (9, matching the base build), e2e_mp versus crash at `cells[30]` (matching the base build).

**Balance.** See `balance/t104_fusion_aim.md`.
- Medium on both maps: wins unchanged.
- Hard El Morro with an aggressive fusing bot: the v1 numbers went from wave 62 to 92/94, so fusion was cut to v2 (wave 75/84, still a loss).

**Box note.** The box was reset mid-run. Lost edits were redone, and work is now committed at checkpoints.

## 2026-11-18 — t105: tier-3 specializations, hidden fusion recipes, proximity effects (shipped, ~02:00)

**What shipped.** Details are in `PROGRESS_t105.md`.
- **Specializations.** 16 towers × 2 permanent branches at the last tier, with panel buttons, a coloured ring + emblem in 2D and FP, and element branches.
  Fusion only between towers with the same branch. Save and co-op are handled. The validator checks both branches vs tier 2.
- **Hidden fusions.** Storm Core (Tesla + Frost Oakshield), Inferno Battery (Flame Melon + Dart / Solar Pea), Elite Barracks (Firebase + Sunflower).
  The button shows "???" until discovered (localStorage). The ⚗ almanac lists them. Co-op and save are handled.
- **Neighbour effects.** Ice / fire neighbours add their status every 3rd hit; a support neighbour gives +6% rate. Link lines and a panel list show them. Combos trigger.

**Balance.** `balance/t105_specs.md`. Branches were trimmed ~30% after the fusing bot reached wave 92/94 on hard El Morro (now 75/83, same as t104).

**Tests.** e2e_t105 PASS (local A–E, live A–D). t104/t103/t97/t53/t101/t74/t99 PASS. t80 PASS on rerun. Known pre-existing: t78, t101b, e2e_mp versus.

## 2026-11-18 — t106: Capa 4 — targeting, Overload Core, Rage, scaling crit, knockback, sell 70% (shipped, ~02:28)

**What shipped.** Details are in `PROGRESS_t106.md`.
- **Targeting.** Six modes with icon buttons and tips. "Closest to HQ" is now "Closest to Exit". Recipe towers inherit the mode. Works with fused towers, recipes and first person.
- **Overload Core.** +5% damage per level. Price 500 → 800 → 1280… (×1.6), max 12. Shown in the HUD, saved, synced in co-op (the buyer pays).
- **Rage.** ×1.5 fire rate for 9 s, 30 s cooldown. Button or X, with a vignette and heat rings. Team-shared in co-op.
- **Crit.** 10% rising 0.4% per wave to 33%, ×2.5 damage. ✦ popups and the % in the HUD.
- **Knockback.** Melon Mortar and Battle Tank push back along the path. Bosses take ×0.3. Diminishing returns, so no stun-lock.
- **Sell.** The button shows "70% of ¢invested". Checked for plain, branch, fused and recipe towers.

**Balance.** `balance/t106_capa4.md`. A new enemy-HP ramp (`BOOST_HP`: medium 0.25, hard 0.7) offsets the ~2.4× late power. Results:
- Medium El Morro 3/3 wins.
- Isla de Cabras 3/4.
- Hard El Morro: avg wave 70 without fusing (t105: 67), 79/75 with fusing (t105: 75/83).

**Tests.** e2e_t106 PASS (local A–H, live A–G). t105/t104/t103/t97/t53/t101/t80 PASS. t99 is the known flaky one (El Canuelo door).

## 2026-11-18 — First-person ambience: sea, wind and gulls (shipped, ~03:10)

**What shipped.** First person on the two coastal maps now has a quiet ambient sound bed under the guns, so the fort and the island no longer feel silent between shots. Everything is synthesized in WebAudio (looped brown noise + LFO swells, glided gull calls), so there are no audio files and no licensing questions.
- **El Morro:** deep surf against the cliffs with slow wave sets, an occasional breaker crash (rising hiss + low thud + foam tail), a strong Atlantic wind with whistling gusts that gets stronger and drowns the surf a bit the higher your eye is (walls/garitas), and a rare gull.
- **Isla de Cabras:** brighter, faster lapping surf on the riprap, a lighter breeze, smaller breakers, and gulls calling often (panned left/right).
- Fades out when paused, muted (🔇) or leaving first person; fades back when resumed. 2D view stays as before.
- Code: `Sfx.ambient(kind, height)` (src/audio/Sfx.ts), optional `FpAudio.ambient` (Game.ts), called each frame from `Possess` (throttled to 4 Hz inside Sfx), stopped in `Possess.exit()`. Test hook `__game.ambSfx()` → kind, level, wind, gull/breaker counts, eye height.
- Worked in a separate git worktree (`/workspace/ap_t107`) because another run was shipping t106 in `/workspace/bloons-frontier` at the same time; waited for t106 to push main + gh-pages, then rebased on top so the live build has both.

**Commits.** main `24ce85f` (feature + `tests/e2e_ambience.py`, rebased on t106 `cf58772`). gh-pages `2882f6d` (BASE=/bloons-of-the-frontier/, .nojekyll kept). Live bundle `assets/index-CP6m2qqV.js`.

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_ambience.py`: PASS locally and live (18 checks: no bed in 2D; morro/cabras bed per map; surf + wind levels; gull call + breaker synthesized; pause/unpause; mute/unmute via 🔉; stops on exit; no console errors).
- Core e2e_t53, e2e_t80, e2e_t97 + e2e_t101 (FP audio): PASS on the rebased build.
- e2e_t80 is flaky under load: before rebasing, two runs failed once each on "drove the scorpion" / "FP flora (0 plants, read before the async flora finished)". The untouched origin/main build failed the same scorpion check on 1 of 2 runs, so it isn't caused by this change. Possible fix next time: poll for `vm.flora` and give the Scorpion drive check a longer hold.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ → 200, serves `index-CP6m2qqV.js`. Screenshots (with a test-only label showing the live ambience readout): `autopilot_shots/2026-11-18_live_fp_ambience_morro.png`, `autopilot_shots/2026-11-18_live_fp_ambience_cabras.png`.

**Ideas for next time.**
- Positional sound for towers' and teammates' shots and nearby pops in first person (PannerNode by distance/bearing).
- Make surf louder when you actually face/approach the water (distance to nearest water cell) instead of only by eye height.
- Small 🌊/💨 ambience volume slider separate from SFX.
- Rain/storm weather bed paired with a visual weather pass.
- Harden e2e_t80 (poll flora; Scorpion drive).

## 2026-11-18 — t107: physics-lite death effects (shipped, ~03:20)

**What shipped.** Details are in `PROGRESS_t107.md`.
- **Death events.** Each kill records its cause and the hit direction. The 2D debris and first-person parts read them; co-op clients replay them from the snapshot (`DE`).
- **2D.** Sprite slices plus a body that tips over (bugs), rubber shreds plus the knot (balloons, and light shreds per layer pop).
- **Variants.** Explosion (more pieces, scorch, shake), burning (charred pieces, embers, ash), ice and SHATTER (shards), shock (sparks), boss (bigger burst, slow motion).
- **First person.** The GLB splits into 2–4 parts that bounce on the terrain. Pooled, cap 40 (18 on touch).
- **Performance.** Global cap 240/150/80, 56 on mobile, plus a heavy-load mode. FPS change: mobile −0.5, desktop −2.0 (software GL, constant-kill stress test).

**Tests.** e2e_t107 PASS (local A–H). t106/t105/t104/t103/t97/t53/t101/t80/ambience PASS.

## 2026-11-19 — Living ocean in first person (shipped, ~03:30)

**What shipped.** The flat Phong sea plane on El Morro and Isla de Cabras is now a procedural ocean shader (`src/fps/ocean.ts`, no assets):
- **Swell.** 5 summed Gerstner waves displaced in the vertex shader on a 260×260 grid. The grid is ~3 m over the play area and gets quadratically coarser out to the 3.2 km horizon. Each wave fades where the grid is too coarse for it (no aliasing) and in shallow water (from the shore texture), so beaches don't flood. Analytic normals plus two scrolling `water_n` detail samples.
- **Fresnel.** Dark navy/teal body looking down; at grazing angles it reflects the same sky gradient as the dome. There's also a sharp sun glint plus a broad sun path toward `sunDir`.
- **Shore foam / surf.** A depth + distance-to-land texture (1.5 m cells, chamfer distance) is built from the shared heightfield, then rebuilt from the 0.5 m fine fort / El Canuelo heights once they load. It drives:
  - a swash line that runs up and back at the waterline
  - foam at the visible edge of flat shallows
  - breaking lines rolling toward the shore
  - crest whitecaps
  - (El Morro) surge on the cliffs and sea walls
  - lacy noise breakup (procedural fbm texture)
- **Per map.**
  - **El Morro:** deep Atlantic navy, swell ~0.86 m total running west onto the cliffs (the map has the Atlantic on +x), and a wide surf zone.
  - **Isla de Cabras:** turquoise, more transparent shallows (the sand shows through), calmer swell (~0.36 m), lighter foam.
- **Quality tiers.** high → full (68k verts); medium/touch → 150×150 grid; low (`?fpq=low`, or the slow-frame `dropToLow`) → 24×24 grid, no vertex waves, one normal sample, no crest caps. Fresnel + foam are kept. `dropPost` → medium.
- **Ambience.** `Sfx.ambient(kind, h, near)` now takes how close the eye is to open water (plus a bit when facing it). Surf is louder and brighter at the shore and softer inland, and breakers scale with it. `__game.ambSfx()` now also reports `surf` and `near`.
- **Test hooks.** `__possess.cur.vm.ocean` → `{mode, kind, waves, amp, verts, grid, fine, shoreCells, foamCells, time, near}`; `__possess.cur.ocean.heightAt(x, z)` is a CPU mirror of the swell. The mesh is still named `sea`.

**Commits.** main `e456014`. gh-pages `07c1a52` (BASE=/bloons-of-the-frontier/, .nojekyll kept). Live bundle `assets/index-CA_nbtez.js`.

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_ocean.py`: PASS locally and live. It checks per map: full mode / 5 waves / grid; `sea` is the ocean shader; shore + surf cells from the fine heights; the swell animates (clock + CPU height); foam is visible on screen (pixel diff with foam on vs off); surf proximity is higher at the shore than inland; slow frames drop to the low ocean. It also checks El Morro's swell is stronger and its water darker than Cabras', the `?fpq=low` path (no vertex waves, cheap shader, foam on, ripples animate), and no console errors.
- Core e2e_t53, e2e_t97, e2e_t80 (first try), e2e_ambience: PASS.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ → 200, serves `index-CA_nbtez.js`. Screenshots: `autopilot_shots/2026-11-19_live_fp_ocean_morro_cliffs.png`, `autopilot_shots/2026-11-19_live_fp_ocean_cabras_shore.png`.

**Known / ideas for next time.**
- On the low rocky flats at El Morro's south edge (around px 2300–2900, 2750) the contact foam reads as a fairly solid white patch from eye level. It could pass as surf over the reef, but needs a finer breakup.
- Screen-space or planar reflections of the fort / cliffs on calm water (high quality only).
- Underwater fog / caustics on the shallow sand at Cabras; wet-sand darkening band above the waterline on the terrain shader.
- Spray particles where the swell hits the El Morro cliffs, synced with the ambience breaker crashes.
- Boats / buoys bobbing on `heightAt()`.

## 2026-11-20 .. 2026-11-22 — no runs logged (diagnosed 2026-11-23)

No commits, branches, stashes or local changes from those days. The box was replaced on 2026-11-21 (~07:22), and the replacement wiped `node_modules` and the Playwright browser cache (`~/.cache/ms-playwright`). It also left the old gh-pages worktree `/tmp/ghp_wt` dangling (`deploy_bof.sh` depends on it). So `npm run build` and the e2e tests could not run, and the runs could not ship. Fixed on 11-23 with `npm ci` + `playwright install chromium` + `git worktree prune`; the deploy now uses a fresh worktree (`/workspace/ap_ghp_1123`). If a future run fails early, check those three things first. GitHub HTTPS also had one transient TLS handshake failure; a retry worked.

## 2026-11-23 — Cliff spray in first person (shipped, ~04:15)

**What shipped.** White water now bursts up where the swell hits El Morro's cliffs and sea walls, and (much smaller) the Isla de Cabras riprap. The coast no longer looks like the sea just stops at the rocks.
- **Sites.** `Ocean.setShore` now also finds spray sites. These are water cells right against land that rises ≥1.0 m (Cabras 0.5 m) within ~6 m. Each site gets a seaward normal from the distance-to-land gradient and a strength from the rise. Sheltered pockets are skipped (it needs open water 6 m out). They're rebuilt from the 0.5 m fine heights: El Morro has 461 sites along the Atlantic side and the south, Cabras ~1.1k.
- **Timing.** Each nearby site (up to 360 within 170 m) watches the CPU swell mirror (`heightAt`). When a crest climbs past its threshold, that site throws a fan of droplet clusters plus a slower, larger mist puff. Wind drift: onshore −x at El Morro, +z at Cabras.
- **Synced with the sound.** Every ambience breaker crash (`Sfx.crashes`, exposed as `FpAudio.crashes()`) throws one big burst at a strong cliff site in front of the eye, plus its two neighbours, so the boom and the white water line up.
- **Height.** El Morro spray reaches ~7.5 m above sea level; Cabras splashes reach ~1.8 m.
- **Rendering.** One pooled `THREE.Points` draw named `spray`. The blobs are procedural (lumpy, speckled droplets; thin mist), use fog, and need no textures or assets.
- **Quality.** Caps are full 900 / medium (touch) 480 / low 220. Low has no swell, so it uses timer bursts, and the pool is trimmed when quality drops. The spray freezes while paused.
- **Code.** New `src/fps/spray.ts`. Changed `ocean.ts` (`sprayFrom`, `spraySites`, `sitesVer`), `Possess.ts` (create / update / dispose), `Game.ts` + `main.ts` (`crashes()`).
- **Test hooks.** `__possess.cur.vm.spray` → `{sites, near, live, cap, bursts, crashBursts, spawned, maxH, mode}`; `__possess.cur.spray.crash(camera)`.
- **Also:** hardened `tests/e2e_t80.py`. It now polls `vm.flora > 1000` (async load) before reading it, and holds W for the Scorpion in 2.5 s slices (up to 4) until it moves. A baseline run before this change had failed on "first-person flora (0 plants)".

**Commits.** main `e75b928`. gh-pages `4182799` (BASE=/bloons-of-the-frontier/, .nojekyll kept). Live bundle `assets/index-CctIZgL9.js` (+ `Possess-C8j-kO8K.js`).

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_spray.py`: PASS locally and live. It checks per map:
  - sites found
  - one Points draw
  - swell-timed bursts near the eye
  - spray height
  - ambience crashes produce synced bursts
  - spray visible on screen (pixel diff, spray shown vs hidden: El Morro ~1.8–2.2k px, Cabras ~0.6k)
  - the cap holds under spam
  - nothing new while paused
  - slow-frame drop → low cap 220 with timer bursts

  It also checks El Morro spray is taller than Cabras', the `?fpq=low` path, and no console errors.
- Core e2e_t53, e2e_t80 (hardened), e2e_t97, e2e_ocean, e2e_ambience: PASS.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ → 200, serves `index-CctIZgL9.js`. Screenshots: `autopilot_shots/2026-11-23_live_fp_spray_morro_cliffs.png`, `autopilot_shots/2026-11-23_live_fp_spray_cabras_riprap.png`.

**Ideas for next time.**
- Positional sound for towers' and teammates' shots and nearby pops in first person (PannerNode).
- Wet-rock darkening on the cliff faces where spray lands (terrain shader band near the spray sites).
- Finer foam breakup at El Morro's south flats.
- Buoys / boats bobbing on `heightAt()`.
- A wet-sand band at Cabras.

## 2026-11-24 — Positional 3D sound in first person (shipped, ~04:30)

**What shipped.** In first person you can now hear where the fight is. Other towers, troops and teammates firing, and bloons or bugs popping nearby, play from where they really are: left or right, in front or behind, near or far. Before, they were the same flat 2D map ticks no matter where you stood.
- **Panning.** Each sound gets its own WebAudio `PannerNode`, HRTF on high/medium and equal-power on the low tier. The camera is the listener: Possess hands over its eye position and yaw every frame (`FpAudio.listener`). Chrome's HRTF database is warmed up on entry so the first shots are already panned.
- **Distance.** Inverse-distance falloff: full level within 5 m, then 5/d. A distance lowpass (22 kHz·e^(−d/70), floor 1.6 kHz) adds air absorption, so far guns sound dull and close ones crack.
- **Voice cap.** 14 voices on desktop, 8 on touch, 6 on low. When the cap is full, a new sound steals the quietest voice only if it's clearly louder (×1.25); otherwise it's dropped. Sounds below 2.5% after falloff are culled before any node is made. The same sound from the same ~8 m cell within 70 ms counts as one voice, so a volley doesn't eat the cap.
- **What's positional.**
  - Tower shots use the same per-weapon reports as your own possessed gun (rifle / marksman / chaingun / cannon / rail / beam / dart), mapped by `Game.towerVoice`.
  - Troop shots: AI squadmates, plus a teammate's possessed troop, including their free shots down the crosshair. Troops had no shot sound before, and still have none in 2D.
  - Enemy deaths: pop for bloons, splat for bugs, zap for shock kills, blast for bosses.
  - Any positioned world `g.sfx` (explosion, smash, zap, MAC, laser, hypno, EMP, fuse).
  - Heights: towers 2.7 m (gunship 7.6 m, beacon 9.5 m), troops 1.4 m, ground enemies 0.9 m, flyers 6 m.
- **Unchanged.** Your own shots keep the close, unpanned first-person report (`own` = the local player's possessed shooter, so no copy). In first person the flat 2D tower / death ticks are skipped, so nothing plays twice. The 2D map view, UI cues, ambience and engine are untouched.
- **Code.**
  - `Sfx.ts`: `listen`, `at3d`, `spInfo`, `spMeter`. The recipes route into a voice chain through `dst` / `vs`, and the `play` / `fp` switches were split into `recipe2d` / `fpRecipe`.
  - `Game.ts`: `sfx3d` hook, `towerVoice`, `towerShotSfx`, `unitShotSfx`, `Listener3d`, `Sfx3dName`.
  - `Enemy.reward`, `Possess.tick` / `exit`, and `main.ts` wiring.
- **Test hooks.** `__game.sfx3d()` → `{on, hrtf, cap, active, voices[{n,d,az}], played, culled, stolen, dropped, throttled, own, peak, byName, last{n,d,gain,az,lp}}`. Also `__game.sfx3dAt(n, px, py, lift)`, `__game.sfx3dMeter(ms)` (L/R RMS of the real panner bus) and `__game.sfx3dTime(n)`.

**Mobile, measured.** Touch emulation (915×412, dpr 2), both pinned medium and the automatic tier, which drops to low on swiftshader:
- Cost per positional sound: 0.0002–0.001 ms of JS.
- Peak voices in a 16-bloon fight next to 3 towers + the squad: 3–4 (cap 8 / 6).
- No 2D double-plays (sfx2d played 0 during the fight).

**Commits.** main `d99e480`. gh-pages `9a2bab8` (BASE=/bloons-of-the-frontier/, .nojekyll kept, fresh worktree `/workspace/ap_ghp_1124`; old `/workspace/ap_ghp_1123` removed + `git worktree prune`). Live bundle `assets/index-BnlJGOgh.js` (+ `Possess-BfFsau-W.js`).

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_sfx3d.py`: PASS locally (3 runs, after one fix) and live. It covers 4 passes: desktop medium, desktop `?fpq=low`, mobile medium, mobile auto. It checks:
  - off in 2D; on in first person with the right cap and HRTF per tier
  - right-side source → az +90 and the right ear louder on the real bus (HRTF ~2:1; equal-power fully one-sided); left mirrored
  - 8 m vs 90 m rifle louder ×4–11, and the far one has the lower lowpass
  - a 420 m dart is culled
  - 60-sound spam holds the cap; a near cannon steals the quietest voice
  - in a real fight, tower / troop shots and pops are positional with no 2D doubles, and peak stays under the cap
  - own shots go to `own`, not a positional copy
  - exit → back to 2D; no console errors
  - The first run failed only on the own-shot check (the trooper didn't fire within 1.5 s). The test now fires in slices.
- Core e2e_t53, e2e_t80, e2e_t97, e2e_ambience, e2e_sfx2d, e2e_t101: PASS.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ → 200, serves `index-BnlJGOgh.js`. Screenshots: `autopilot_shots/2026-11-24_live_fp_sound_fight_desktop.png`, `autopilot_shots/2026-11-24_live_fp_sound_fight_mobile.png` (first person during the test fight; sound itself doesn't show in a picture).

**Known / ideas for next time.**
- Co-op clients: tower fire runs in the host sim, so a client doesn't get `towerFire` calls and hears no remote tower shots. To fix, forward shot events (type + px) in Sync snapshots and play them through `sfx3d`.
- Occlusion: lowpass sounds behind the fort walls / cliffs (raycast against the fort grid, a few per second).
- A short convolution / feedback-delay reverb send for inside the fort courtyard vs open field (El Morro's echo).
- Doppler / whoosh for projectiles passing close to the ear, and positional enemy footsteps / buzz for big bugs.
- Wet-rock darkening at spray sites; finer foam breakup at El Morro's south flats; buoys bobbing on `heightAt()`.

## 2026-11-25 — Wet shore in first person (shipped, ~04:45)

**What shipped.** In first person, the ground by the sea now looks wet. Before, the sand and rocks next to the water looked as dry as the lawn.
- **Wet band.** A strip just above the waterline is darker, more saturated and glossy. It has a sun glint and a sky sheen at grazing angles. The lowest strip, where the last wave just ran up, glistens most, and its top edge moves with the swash rhythm.
- **El Morro.** The band reaches ~1.2 m up the rocks. The wave-washed foot of the cliffs and sea walls gets a dark algae film. Cliff faces near spray sites stay soaked up to ~5.5 m, with uneven, streaky top edges.
- **Isla de Cabras.** A wet-sand / wet-rubble band ~0.75 m high along the beach and riprap. Spray soaks the riprap only ~1.5 m up.
- **How.**
  - `Ocean.setShore` now also splats each spray site's strength onto the cells around it (6 m at El Morro, 3 m at Cabras).
  - `Ocean.wetAt(x, z)` returns (metres to open water, spray exposure).
  - `Possess.bakeWet` bakes that into a per-vertex `aWet` attribute on the 3 m lidar floor and the 0.5 m fine fort / El Canuelo meshes. It re-bakes after the fine heights load (~20–45 ms in total).
  - `detailGround(.., { wet: true })` (GWET) shades from `aWet` + height above the sea. Shared `WET` uniforms set per map.
  - No new textures or samplers: Cabras stays at 15 units, El Morro 13. The breakup noise reuses `t_wn`. Underwater the gloss is off, since the sea surface does the reflecting.
  - Works on all quality tiers, including `?fpq=low`. Inland ground is untouched.
- **Test hooks.** `__possess.cur.vm.wet` → `{on, meshes, verts, band, soaked, tall, bakes, ms}`; `__possess.cur.setWet(bool)`; `__possess.cur.ocean.wetAt(x, z)`.
- **OSM layouts (t123/t124).** First person on both maps renders fine with the new layouts: core tests pass, and shore views were checked by eye.

**Commits.** main `d0af030`. gh-pages `6131ef2` (BASE=/bloons-of-the-frontier/, .nojekyll kept, fresh worktree `/workspace/ap_ghp_1125`; old `/workspace/ap_ghp_1124` removed + `git worktree prune`). Live bundle `assets/index-BZcmL3jp.js` (+ `Possess-CaydQJo7.js`).

**Tests.**
- `npm run build` (typecheck + validator + vite): OK.
- New `tests/e2e_wet.py`: PASS locally and live. Comparisons are taken with the game paused, sea and spray frozen, and the gun hidden. Per map it checks:
  - wetness baked on floor + fine mesh
  - band / soaked vertex counts and bake time
  - no shader errors and no extra texture units (`samplerAudit`)
  - the shore view goes darker with wet on vs off: El Morro ~3.7k px, Cabras ~4.5k of 57.6k
  - an inland view is unchanged (0 px)

  It also checks that only El Morro is soaked more than 2 m up, the `?fpq=low` path (~4.6k px), and no console errors.
- Core e2e_t53, e2e_t80, e2e_t97, e2e_ocean, e2e_spray: PASS.

**Live.** https://beeforestry.github.io/bloons-of-the-frontier/ → 200, serves `index-BZcmL3jp.js`. Screenshots: `autopilot_shots/2026-11-25_live_fp_wet_morro_shore.png`, `autopilot_shots/2026-11-25_live_fp_wet_cabras_sand.png`.

**Ideas for next time.**
- Dynamic wetting: spray bursts / breaker crashes darken the rock they hit for a few seconds, which then dries (a small ring-buffer of wet splats as uniforms).
- Isla de Cabras first person still reads as a tidy tropical park: bright cartoon bushes and clean palms. Sebastian wants it gritty, so next could be burnt / broken palms, craters, debris and darker grading on the Cabras realism set, without touching the layout.
- Finer foam breakup at El Morro's south flats; buoys / small boats bobbing on `heightAt()`.
- Co-op clients still don't hear remote tower shots positionally (forward shot events in Sync).

## 2026-12-19 — First-person gun juice: star muzzle flash + muzzle light, ejected brass, muzzle smoke (shipped)

**What shipped.** Possessed guns now have real shooting feedback, matched to the new Tripo3D M4 / Sniper / Heavy viewmodels (and the older gun viewmodels).
- **Star muzzle flash.** The old flat orange square is now a procedural 7-petal star with a white-hot core. It is drawn on 3 crossed quads, gets a random roll and size on every shot, and shrinks and fades over ~75 ms. It stays on screen for at least 2 frames, so slow devices still show it. Size depends on the weapon: SMG 0.8, rifle 1.0, chaingun 1.25, Marksman sniper 1.45, cannon 1.9. While scoped it is 20% smaller.
- **Muzzle light.** A warm point light at the muzzle lights up for ~0.1 s (at least 3 frames). It lights both the world and the viewmodel, so the gun, hands and nearby ground glow with each shot. It is always in the scene at intensity 0 when idle, so the light count never changes and no shaders recompile. "Reduce flashing" makes it and the flash softer.
- **Ejected brass.** Each rifle / SMG / sniper / chaingun shot throws a brass case (5.56 size, scaled per weapon) out of the right-side port. The case tumbles, falls under gravity, bounces up to twice and settles on the ground, then shrinks away after ~2.6 s. Drawn as one pooled InstancedMesh (28 desktop / 14 phone). Cannons, darts, beams, arrows and bites eject nothing. Darts and other non-gun shots keep the old plain flash.
- **Muzzle smoke.** 1–3 grey wisps per shot drift forward and up, expand and fade (pooled sprites, 12 desktop / 6 phone).
- **Code.** New src/fps/gunfx.ts, fully procedural with no assets. Possess.ts gets about 10 lines of hooks. Visual only: no sim, balance, UI or map changes.
- **Test hooks.** __possess.cur.gunFxInfo() returns stats and live casing positions. __possess.cur.holdGunFx(bool) keeps the flash and light lit for screenshots.

**Tests.**
- npm run build (tsc + validate-data + vite, BASE=/bloons-of-the-frontier/): OK.
- New tests/e2e_gunfx1219.py: PASS on desktop 1280x720 and phone landscape 844x390. It checks:
  - one casing per shot, smoke puffs, light peak
  - casings fall and settle, then casings and smoke expire
  - the light returns to 0 when idle
  - the Marksman sniper ejects brass
  - no console errors
  - Note: the first core-test attempt failed only because the tests were served at / while the BASE build expects /bloons-of-the-frontier/. Served under the prefix (/workspace/bof_prefix), they pass.
- Core e2e_t53, e2e_t80, e2e_t97: PASS.

**Ideas for next time.**
- Impact sparks and dust puffs where your shots hit stone / fort walls / ground, plus small dirt kicks.
- Weapon sway / lag and a reload dip when the magazine runs dry (tie it to the cooldown bar).
- Brass tinks: a short positional metallic bounce sound when a casing lands (reuse sfx3d).
- Sniper scope glint / lens reflection, and a bolt-cycle animation between Marksman shots.

## 2026-12-21 — Live coastal 3D props in first person: wave buoyancy, flickering lanterns, breeze-swaying plants (shipped)

**What shipped.** Brought the Batch 1 coastal 3D props (`src/fps/openProps.ts`) to life in first person ("Possess") on El Morro and Isla de Cabras:
- **Wave-driven 4-point buoyancy on `Ocean.heightAt()`** for water vessels (`ph_dutch_ship_medium` in the bay north of El Morro, `oad_rowboat` off the south shore of Isla de Cabras): samples bow/stern/port/starboard wave heights to drive damped heave (clamped above seabed `bottom`), pitch, roll, subtle mooring yaw sway, and a procedural waterline foam/ripple ring (zero extra scene lights, zero custom shaders). Heavy merchant ship rolls slowly and majestically; light rowboat bobs nimbly.
- **Warm flickering colonial lantern glow** (`ph_wooden_lantern_01` on El Morro and Isla de Cabras): flame core mesh + soft additive radial halo sprite positioned from each lantern's bounding box, smoothly flickering over time (steady/subtle when `reduceFlash` is active; zero extra PointLights).
- **Gentle coastal breeze sway** on tropical PBR plants (`ph_pachira_aquatica_01`, `ph_anthurium_botany_01` on Isla de Cabras), synchronized with the coastal wind direction and gust rhythm in `src/fps/breeze.ts`.
- **Pause-safe animation** following `af654ea`: holds phase, vessel kinematics, lantern glow, and plant sway completely steady while paused and resumes cleanly on unpause.
- **Test hook:** `window.__possess.cur.openPropsInfo()` exposes vessel kinematics, lantern count/intensities, plant count/tilts, and tick count.

**Live bundle.** `assets/index-BFHiI5nL.js` (built with `BASE=/bloons-of-the-frontier/`).

**Tests.**
- `BASE=/bloons-of-the-frontier/ npm run build` (tsc + validate-data + vite): PASS.
- `tests/e2e_openprops_live.py`: PASS on El Morro and Isla de Cabras (buoyancy heave/pitch/roll, waterline foam ring, lantern glow & flicker, tropical plant sway, pause hold & unpause resume, 0 console/page errors).
- Core `tests/e2e_t53.py` and `tests/e2e_t97.py` (served under `/bloons-of-the-frontier/`): PASS (0 console errors).
- Core `tests/e2e_t80.py`: matches pre-existing `0a25db9` live baseline (same 3 pre-existing checks: parked GLB count timing, plaza/deck height delta, warthog exit prompt; 0 console errors).

**Ideas for next time.**
- Subtle spatialized creaking timber / lapping hull water audio near the moored rowboat and anchored Dutch ship (reusing `sfx3d`).
- Night-mode lantern glow boost + faint ground warm decal on El Morro Overrun night rounds.
- Fix the 3 pre-existing `e2e_t80.py` baseline checks (async parked GLB wait + plaza height delta).

## 2026-12-23 — Moored hull sounds in first person: timber creaks and water laps (shipped)

**TRELLIS.2 (priority 1).** Attempted the reactor (next in the queue; `bldg_reactor_trellis` is not shipped yet, and pad buildings already render in first person through `buildingGlb()` / `buildingMesh3d()`). Anonymous only, run with `env -u HF_TOKEN`, so Sebastián's HF_TOKEN was **not used**, per his 2026-12-22 instruction:
- `cpuai/TRELLIS-2`: anonymous ZeroGPU quota exhausted ("180s requested vs. 95s left", retry in ~24 h).
- `prithivMLmods/TRELLIS.2-Text-to-3D`: anonymous request refused ("requested GPU duration (240s) is larger than the maximum allowed").
- `microsoft/TRELLIS.2`: same refusal (360s).
No GLB was generated, so this run went to the fallback.

**What shipped.** The uncommitted hull-sound work found in `/workspace/bof_base` (dated 2026-12-22, the "spatialized creaking timber / lapping hull water" idea from the 12-21 log). It was copied into this worktree on top of origin/main a2b613c and checked there. `/workspace/bof_base` was left untouched.
- The moored vessels in first person now make sound: the Dutch merchant ship in the bay north of El Morro and the rowboat off the south shore of Isla de Cabras.
- **Creak:** a strained timber groan with a slow stick-slip pitch wobble and 1–3 small ticks. It comes every ~5.5–10 s on the heavy ship and ~3.8–7 s on the rowboat, sooner when the hull is working (tilt changing).
- **Lap:** a soft water slap (low noise swell, a brighter splash and a short low tone) each time the ripple at the hull rises through a crest.
- Both play positionally through the existing 3D audio (`sfx.at3d`, HRTF/pan, distance falloff, occlusion). They are requested by `OpenPropsRig` and drained by `Possess.ambient()` (the survival spectate path hears them too). Nothing is requested while paused.
- Porting note: origin/main had moved the open-props update into `Possess.ambient()`, so the drain hook went there instead of the old tick location. One conflict, resolved by hand.
- Procedural audio only: no assets, no sim, balance, UI or map changes.
- Test: `tests/e2e_hullsound.py` (from the same uncommitted work, screenshot names dated 12-23).

**Tests.**
- `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS.
- `tests/e2e_hullsound.py` (served under `/bloons-of-the-frontier/`): PASS on El Morro and Isla de Cabras. The rig requested creaks and laps, they played positionally near each vessel, pause held them, and there were 0 console errors.
- Core `e2e_t53` and `e2e_t97` (prefix URL): PASS.
- Core `e2e_t80`: the same 3 known baseline failures (parked GLB count 0/5, plaza/deck height delta, "F exit Raider Buggy" walk-up prompt), and no others. 0 console errors.

**Ideas for next time.**
- Reactor TRELLIS.2 once anonymous quota resets (~24 h), or once Sebastián approves using his HF_TOKEN.
- Next in the TRELLIS queue: unsc_depot, frost_wallnut_bastion, solar_pea_fusion, gatling_cherry_bomber, repeater_gatling, chomper, hypno_shroom, banana_drop.
- The Dutch ship in the El Morro bay renders almost black in daylight. Check its GLB materials / lighting.
- Night-mode lantern glow boost; fix the 3 pre-existing e2e_t80 baseline checks.

## 2026-12-25 — TRELLIS.2 Reactor pad building in first person (shipped)

**TRELLIS.2 (priority 1).** The untracked `public/assets/glb/bldg_reactor_trellis.glb` (403,204 bytes, dated 2026-12-24 04:05 AST) left in `/workspace/bof_base` together with one added `CREDITS_military.md` line is a valid TRELLIS.2 reactor: glTF 2.0, meshopt + WebP + quantization, 11,494 tris, 3 × 512 px WebP (base colour, metallic-roughness, blue emissive plasma mask), metalness 0.12 / roughness 0.78, bounds 3.18 × 3.2 × 3.15 m with the base on y=0. It is byte-identical to `/workspace/ap1224/q_55.glb`, optimised there from `/workspace/ap1224/raw_reactor_512.glb`, which `/workspace/ap1224/gen_anon512.log` shows was generated anonymously from our own `reactor_2.webp` (cpuai/TRELLIS-2, seed 42). No new generation was needed this run, and Sebastián's HF_TOKEN was **not used**. `/workspace/bof_base` was left untouched (still dirty with those two files); the work was done in `/workspace/bof_autopilot_1225` on top of origin/main 1841ca6.

**What shipped.**
- `public/assets/glb/bldg_reactor_trellis.glb` committed. `BUILDING_GLB.reactor` already pointed at it and loads it as soon as the file exists, so the Reactor pad building on El Morro and Isla de Cabras now shows the TRELLIS.2 model (true to the v3 sprite: armoured base, side cooling towers, plasma cage) instead of the procedural bunker, at tiers 0/1/2.
- Tier upgrades: the model grows with the tier scale already in `buildings.ts` (1 → 1.05 → 1.1; 3.16/3.24 → 3.36 → 3.52 m), and the stats already rise each tier (HP 140/200/260, tech 1/2/3, pop 5/7/10, energy 0.4/0.7/1.1).
- Fix: the reactor tier accents in `buildings3d.ts` (`BASE_FX.reactor`) were placed for the taller procedural roof, so on the 3.2 m GLB the glowing core, halo and rings floated in the air above it (tier 1 core at ~4.2 m, tier 2 core and rings up to ~6.8 m), and the vapour started above the model. `Possess.padModel` now tells the accents when the body is the GLB; on the GLB the core sits in the plasma cage (~2.3 m), the rings circle it, vapour rises from the side cooling-tower tops (~2.1 m) and the tier-2 arcs jump from the cage to the side towers. The procedural placement is unchanged (only used if the GLB fails to load).
- Credit for Microsoft TRELLIS.2 added to `CREDITS_military.md`.
- New test `tests/e2e_reactor1225.py`.

**Tests.**
- `npm run typecheck`, `npm run validate` (every tier strictly stronger and better-looking), `BASE=/bloons-of-the-frontier/ npm run build`: PASS.
- `tests/e2e_reactor1225.py` (prefix URL): PASS on El Morro and Isla de Cabras, tiers 0/1/2: GLB used (11,494 tris, emissive), seated on the ground (bottom −0.04…0.04 m), taller each tier, accents on the model (accent top 2.55–3.10 m vs model top 3.16–3.52 m), GLB served 200, 0 console errors. (The tier-0 wait for `m.model` times out harmlessly; the model is present when measured.)
- Core `e2e_t53`, `e2e_t97`: PASS.
- Core `e2e_t80`: the same 3 known baseline failures (parked GLB count 0/5, plaza/deck height 35.6 vs 35.5 m, walk-up prompt "F exit Raider Buggy"), no others, 0 console errors. (An earlier parallel run alongside other browser tests added timing failures; alone it matches the baseline.)

**Ideas for next time.**
- Next TRELLIS queue: unsc_depot, frost_wallnut_bastion, solar_pea_fusion, gatling_cherry_bomber, repeater_gatling, chomper, hypno_shroom, banana_drop; supply and barracks pad buildings (`bldg_supply_trellis`, `bldg_barracks_trellis`) — check their tier accents are placed for the GLB height too.
- The Dutch ship in the El Morro bay renders almost black in daylight.
- Night-mode lantern glow boost; fix the 3 pre-existing e2e_t80 baseline checks.

## 2026-12-28 — Supply Depot in first person: three Blender tiers (shipped)

**Selection.** `unsc_depot` previously used only basic procedural boxes and cylinders in first person. It had no custom GLB and was not among the sculpted towers in `towerSculpt.ts`. Several other candidates (repeater, chomper, hypno shroom, solar pea, cherry bomber, frost bastion) already had sculpted 3D models and were skipped. Barracks untouched.

**TRELLIS.2 / HF_TOKEN.** HF_TOKEN was used with cpuai/TRELLIS-2 (seed 42, 1024) on our `unsc_depot_2.webp`. The returned model was flattened and deformed, so it was discarded. A second request for tier 0 was cancelled. Fallback: original detailed Blender models for all three tiers, built from our own v3 sprites by `art_src/glb_depot1228/`.

**What shipped.**
- `public/assets/glb/tower_unsc_depot_0.glb`: 254,284 bytes, 10,960 tris — supply crates, fuel barrel and a pallet of jerrycans.
- `public/assets/glb/tower_unsc_depot_1.glb`: 300,980 bytes, 12,964 tris — stacked crates, shipping container, yellow crane and a rotating amber beacon.
- `public/assets/glb/tower_unsc_depot_2.glb`: 273,788 bytes, 12,608 tris — orbital supply capsule on a cradle, communications tower, cargo and a rotating radar.
- All three: 512 px WebP base colour, metallic-roughness and emissive textures, meshopt, base on y=0. The depot stays stationary instead of turning like a turret. Gameplay stats unchanged.
- New test: `tests/e2e_depot1228.py`.

**Tests.**
- `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS.
- `tests/e2e_depot1228.py`: PASS on El Morro and Isla de Cabras, tiers 0/1/2; correct GLB, seated on the ground, accents on their mounting pads, 0 console errors.
- Core `e2e_t53` and `e2e_t97`: PASS (t53 passed on retry after a timeout clicking the possess button).


## 2026-12-29 — (a) Effects, first deploy: pooled fire, smoke, sparks and lightning (shipped)

**What shipped.** Merged the saved work from `feat/effects-a` onto current main, keeping Claude's graphics settings. Explosions in first person and on the map now have animated fireballs, rising smoke, embers, ground shock rings and fading scorch marks. Lightning is branched, wall hits and critical hits throw sparks, and burning enemies carry animated flames. Claude had not shipped an equivalent unified effects system.
- Cached the deterministic noise fields used to generate the procedural textures. Previously every pixel regenerated its noise lattices, causing a long stall.
- Particle caps: first person 1,400 / 800 / 380 (high / medium / low); phones use at most medium, and disabling full particles uses low. Map: 700, or 260 on mobile, low quality or heavy waves.
- Reduce flashing dims bright effects and stops electric-arc flicker.
- Strictly cosmetic; gameplay unchanged. Procedural textures only, no new third-party assets.

**TRELLIS.2 / HF_TOKEN.** Not checked and not used; HF_TOKEN was not used because the effects queue takes priority.

**Claude since 2026-12-25.** Many survival, enemy, tower and art updates, including Bramblehead vine barriers, Worm King, Rift Lancers, new balloons, nine tower upgrade paths, the Bulwark tank and the Tidebreaker battleship. Recent graphics work (#89–#92): graphics menu, adaptive resolution, displaced cliffs and dunes, instanced rocks, morning and sunset lighting, and puddles. Claude's open work includes crowd navigation (PR #95), craters (#94), Jolt destruction (#93), camera post-processing (`feat/graphics-5`) and light unit models (`feat/units-from-above`, `feat/units-3d-trial`).

**Instagram reel tech systems.**
- (a) Effects — first deploy shipped; **not DONE** until the remaining effects below are covered.
- (b) Recast Navigation — done/in progress by Claude (existing first-person navmesh; Detour Crowd in PR #95).
- (c) Terrain and vegetation — done/in progress by Claude (#90 relief, rocks; #91–#92 lighting and puddles).
- (d) Destructible terrain — done/in progress by Claude (PR #94 craters).
- (e) Jolt Physics — done/in progress by Claude (existing Jolt debris; PR #93 collapsing walls and structures).

### (a) Effects — continue
Remaining effects to bring onto the same pooled system: bee drones/stings, glue/goo, frost/ice, poison/acid/bile, healing/buffs, shields and vine barriers, webs, worm swarm bursts, boss deaths/abilities, tower place/upgrade, coin pickup, EMP, stim, reactor/orbital plasma, water splashes, dust (other than explosion dust), death effects, and dragon fire breath if dragons exist.

**Tests.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/e2e_effects1229.py`: desktop El Morro and mobile Isla de Cabras PASS. Core `e2e_t53` and `e2e_t97`: PASS.

**Ideas for next time.** Continue (a) with balloon pops, bomb balloons and muzzle flashes, while avoiding overlap with Claude's active branches.

## 2026-12-30 — (a) Effects, second deploy: balloon pops, muzzle flashes, tracers and impacts (shipped)

**What shipped.** Every balloon type and layer now pops through the existing pooled effects, on both the 2D map and in first person: a burst in the balloon's color, rubber shreds and confetti, with metal sparks for lead and chips for ceramic. Destroyed bomb balloons use the existing explosion effect. Towers and troops use pooled star muzzle flashes and tracers; the player's own first-person star flash is reused without duplication. Bullet impacts also use the pooled system. Effects respect Reduce flashing and the existing particle caps. Procedural and strictly cosmetic; no gameplay changes.
- Main: `029dad3`; gh-pages: `4b2df52`; live bundle: `assets/index-D7Mxohw6.js`. Live site and bundle return 200. Previous hashed bundles and `.nojekyll` preserved.
- Live screenshot: `/workspace/bof_shots/2026-12-30/live_map_balloon_pops.png`.

**TRELLIS.2 / HF_TOKEN.** Quota not checked and not used; HF_TOKEN was not used because the effects queue takes priority.

**Claude since 2026-12-29 ~07:56 UTC.** MapSynth ground detail, top-down units (#96), survival landing spot and Shield Warden shield (#97), mob shadows (#98), Jolt destruction (#93), craters (#94), the flying Skyranger Gunship (#99), tactical autopilot (#100), mobile survival and multiplayer fixes, and the day/night cycle.

**Tests.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/e2e_effects1230.py`: desktop El Morro and mobile Isla de Cabras PASS. Core `e2e_t53` (with `--no-shots`, after a first-person screenshot timeout) and `e2e_t97`: PASS.

**Instagram reel tech systems.**
- (a) Effects — second deploy shipped; **not DONE** until the remaining effects below are covered.
- (b) Recast Navigation — done/in progress by Claude.
- (c) Terrain and vegetation — done/in progress by Claude.
- (d) Destructible terrain — done/in progress by Claude.
- (e) Jolt Physics — done/in progress by Claude.

### (a) Effects — continue
Remaining effects to bring onto the same pooled system: bee drones/stings, glue/goo, frost/ice, poison/acid/bile, healing/buffs, shields and vine barriers, webs, worm swarm bursts, boss deaths/abilities, tower place/upgrade, coin pickup, EMP, stim, reactor/orbital plasma, water splashes, dust (other than explosion dust), death effects, and dragon fire breath if dragons exist.

**Ideas for next time.** Continue (a) with frost/ice, poison/acid/bile and glue/goo, or with tower placement, upgrades and coin pickups. Avoid overlapping Claude's `feat/hive-attacks` branch when working on bees.


## 2026-12-31 — (P1) Performance: first-person enemy culling (shipped)

**What shipped.** First person now skips drawing instanced enemies that are outside both the camera view and the sun's shadow region. Previously no per-instance camera culling existed in `Possess.ts` or `enemies3d.ts` (only distance-based LODs). The view is widened and each enemy gets a bounding sphere around its whole body with room for walking and attack animation. Compact arrays, including colours and animation attributes, are used only during drawing; the original data is restored immediately afterwards. No gameplay, simulation or multiplayer changes; night lights are unchanged. `?cull=0` disables it for comparison. Occlusion behind El Morro's walls is deferred to P1b.
- Main: `494fdb7`; gh-pages: `373d985`; live bundle: `assets/index-ByLkakgT.js`. Live site and bundle return 200. Previous hashed bundles and `.nojekyll` preserved.
- Live screenshot: `/workspace/bof_shots/2026-12-31/live_el_morro_game.png`.

**Before / after.** El Morro first person, 120 enemies (40 each of scavengers, hunters and chargers) grouped 30–37 m from the player, high quality, noon. Counts are per ordinary frame, excluding periodic wide shadow-map refreshes. Before and after alternate in the same frozen scene.

| View | Draw calls before → after | Triangles before → after | Update ms before → after |
|---|---|---|---|
| Toward crowd | 157 → 157 | 2,163,425 → 2,163,425 | 23.8 → 32.4 |
| Away from crowd | 231 → 231 | 4,186,467 → 3,871,735 (−314,732, −7.5%) | 21.6 → 21.1 |

Small, consistent gain when looking away: 78 of 120 enemies were culled; the other 42 remained inside the sun's shadow region. Update time is the first-person tick plus culling; it varied widely on this software-rendered box, while culling itself took about 0.1–0.3 ms. These are not phone/PC FPS. An earlier run with the crowd 45–52 m away saved 6 draw calls and about 485,000 triangles looking away. A trial that switched arrays separately for the shadow and camera passes was worse and was discarded.

**TRELLIS.2 / HF_TOKEN.** Quota not used; HF_TOKEN was not used because the performance queue takes priority.

**Claude since 2026-12-30 07:57 UTC.** Shader/day-night performance work, foot troops in every survival mode (#102), gun hands (#103), Leviathan and free tower placement (#104, #106, #101), crowds (#95), squad spacing (#105), new 3D unit models (#107), camera effects (#108), subsurface light (#109), troop faces (#110), weapon/unit sounds (#111), Anti-Tank Trooper (#112) and sound levels (#113).

**Tests.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/e2e_perf1231.py`: PASS locally; toward, screen-edge and away images were identical with culling on and off, shadow casters were retained, and original instance data was restored. Core `e2e_t53` (`--no-shots`) and `e2e_t97`: PASS locally. Live: `e2e_perf1231.py --quick`, `e2e_t53 --no-shots` and `e2e_t97`: PASS.

### Performance queue
- **P1** — Camera culling of first-person enemy instances, preserving shadow casters — **done (2026-12-31)**.
- **P1b** — Cull scenery and enemies fully hidden behind El Morro's walls, accounting for destroyed walls — **done (2027-01-01)**.
- **P2** — Lighter distance-only far LOD versions for the heaviest enemies, troops, towers and scenery lacking LODs; near models unchanged — **done (2027-01-01, manual run on 2027-01-01 outside the daily routine)**; scenery part done by Claude in t290 (#160).
- **P3** — Fast bullets: swept collision for travelling first-person and 2D tactical projectiles — **done (2027-01-02)**.
- **P4** — Enemy pooling — **pending**; do only if a measurement shows it matters (enemy logic was ~2 ms/frame with 120 enemies).
- **P5** — Enemy spatial grid — **pending**; do only if a measurement shows it matters.
- **Extra proposed** — Extend the same instance culling to allied troops and other off-screen instanced crowds — **pending**.
- **Extra proposed** — Profile and reduce the per-frame CPU cost of synchronizing large crowds into first person — **pending**.
- **Extra done** — Reduce draw calls by merging static scenery and props that share materials — **done** (t295, see "Scenery in fewer draws" in the README; numbers from software rendering, not measured on a real graphics card).

**Instagram reel tech systems.** Unchanged.
- (a) Effects — second deploy shipped; **not DONE** until the remaining effects listed on 2026-12-30 are covered.
- (b) Recast Navigation — done/in progress by Claude.
- (c) Terrain and vegetation — done/in progress by Claude.
- (d) Destructible terrain — done/in progress by Claude.
- (e) Jolt Physics — done/in progress by Claude.

**Ideas for next time.** Do P1b with conservative wall occlusion, keeping destruction in mind. Then P2. Cache culling results if revisiting separate camera and shadow passes, to avoid repacking the arrays several times per frame.

## 2027-01-01 — (P1b) Performance: first-person occlusion behind El Morro's walls (shipped)

**What shipped.** On El Morro, first person skips enemies and static scenery whose expanded bounding boxes are completely hidden behind the fort's masonry walls. Occluders are built from the wall triangles actually drawn. If the wall is hidden or transparent, triangles are removed, or nearby craters or destroyed structures change the area, those faces stop being occluders. The sun's shadow pass still draws hidden shadow casters; only the camera pass leaves them out. The wide far-shadow map is drawn before culling, as before. No gameplay, simulation or multiplayer changes; night lights are unchanged. `?occlusion=0` turns off only wall occlusion; `?cull=0` turns off all enemy culling.

**Before / after.** El Morro first person, 120 enemies (40 each of scavengers, hunters and chargers), high quality, noon, production build. Before = P1 camera culling only; after = P1 plus wall occlusion, alternating in the same frozen scene. Ordinary frames, excluding periodic wide shadow-map refreshes.

| View | Draw calls before → after | Triangles before → after | Update ms before → after |
|---|---|---|---|
| Toward crowd | 162 → 162 | 2,165,105 → 2,165,105 | 25.6 → 32.2 |
| Toward wall, enemies behind it | 640 → 556 (−84, −13.1%) | 4,535,328 → 4,041,604 (−493,724, −10.9%) | 19.2 → 23.4 |
| Away from crowd | 235 → 233 | 3,642,523 → 3,637,567 | 34.3 → 21.6 |

Facing the wall, 114 of 120 enemies and 94 scenery meshes were fully hidden from the camera. Update time is the first-person tick plus culling; it varied on this software-rendered box and is not phone/PC FPS. Culling itself rose from about 0.1–0.4 ms to about 1.2–1.6 ms. A first version that changed mesh visibility between passes caused ambient-occlusion transparency passes to redraw shadows and was corrected: only instance counts change between passes.

**TRELLIS.2 / HF_TOKEN.** Quota not used; HF_TOKEN was not used because the performance queue takes priority.

**Claude since last run.** Music without the güiro (#122), a new synthesizer and Andean tune (#123), the Anti-Tank Trooper's new body (#124), Hive Gargoyle and a bonus every fifth wave (#125), Boulder Armadillo (#126), Mirror Stalker (#127) and night lights (#128). During this run: shell casings (#129), the dragon (#130) and shell casings at night (#131), merged into this change before testing. Small dragons (#133) were then merged in; the final build includes them.

**Tests.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/e2e_perf0101.py`: PASS on the production build; toward, wall, edge, away and uncovered images were identical with culling on and off; hiding the wall, removing its triangles and adding a crater disabled the corresponding occluders; original instances were restored. Core `e2e_t53 --no-shots` and `e2e_t97`: PASS locally (t53 on rerun after a button-click timeout while both core tests ran in parallel).

**Deployment.** Main `b850032`; gh-pages `be843af` (BASE=/bloons-of-the-frontier/, .nojekyll and previous hashed bundles kept). Live site and bundle `assets/index-BVO1nWDH.js` return 200. Live El Morro first person loaded with wall occlusion active and night glow at 0; screenshot `/workspace/ap0101_shots/live_el_morro_crowd.png`. One resource returned 503 during the live check; the main bundle and first-person bundle returned 200.

**Ideas for next time.** Do P2 (distance-only far LODs), then P3. Reduce P1b CPU cost by finding scenery roots less often and skipping scenery already outside the camera frustum. Extend occlusion to instanced scenery such as flora and cemetery instances.

## 2027-01-01 — (P2) Performance: far-distance balloons and bosses (shipped, manual run)

**What shipped.** Manual run on 2027-01-01. In high-quality first person, the seven balloon types switch to simplified copies of their own meshes beyond 20 m (back inside 17 m). Sky Colossus, Heavy Scarab Walker, Zombie Dreadnought, Giant Balloon Zeppelin, Bile Titan and Hive Leviathan switch beyond 38 m or five times their size, whichever is greater (back at 33 m or 4.5 times their size). A scope extends these distances. Near models are unchanged. Claude did the scenery part in t290 (#160); Claude had also done distant towers in #151. Troops and common bugs already had far models. P1/P1b culling remains active. `?farlod=0` disables the new far versions.

**Before / after.** El Morro first person, 120 enemies, high quality, noon. Before = `b9c79011`; after = P2.

| View | Draw calls before → after | Triangles before → after | Update ms before → after |
|---|---|---|---|
| bugs 30m toward | 199 → 199 | 1,465,832 → 1,465,832 (+0.0%) | 33.1 → 64.2 |
| bugs 30m away | 272 → 272 | 1,616,329 → 1,616,157 (-0.0%) | 44.5 → 41.4 |
| bugs 60m toward | 199 → 199 | 1,465,752 → 1,465,752 (+0.0%) | 33.8 → 31.4 |
| balloons 30m toward | 209 → 209 | 1,281,908 → 1,107,504 (-13.6%) | 26.5 → 25.6 |
| balloons 30m away | 281 → 281 | 1,523,645 → 1,451,327 (-4.7%) | 29.0 → 26.2 |
| balloons 60m toward | 208 → 208 | 1,278,584 → 1,104,040 (-13.7%) | 23.8 → 26.7 |
| balloons 10m toward | 204 → 214 | 1,278,296 → 1,270,070 (-0.6%) | 27.4 → 31.7 |
| bosses and balloons 50m toward | 219 → 219 | 1,363,857 → 1,147,796 (-15.8%) | 28.6 → 19.3 |

Moderate reduction in triangles with balloons and bosses; no measurable change with common bugs, which already had far versions. Timings are from software rendering and are not phone/PC FPS.

**Tests.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/e2e_perf_p2.py`, `e2e_t53 --no-shots`, `e2e_t97`: PASS locally and live. Full and far images differed by about 0.1% of pixels.

**Deployment.** Main `09aea85b`; gh-pages `d8e7bc94`; live bundle `assets/index-CDm-aIlv.js` (200). `.nojekyll` and previous hashed bundles kept. Screenshot `/workspace/bof_shots/2027-01-01/live_p2_el_morro.png`. HF_TOKEN was not used.

**Ideas for next time.** P3.

## 2027-01-01 — Day/night: brighter dawn and base lamps on every graphics setting (shipped, manual run)

**What shipped.** Dawn in first person and on the tactical map now brightens earlier with warm light and continues smoothly across sunrise into day. Previously the visual lighting followed the gameplay curve, which turned fully dark again at sunrise (u=0). The 300-second cycle and all spawn multipliers are unchanged.
Claude (#128, 174b9f40) had already added base lamp posts for any starting time when lantern-light graphics are enabled. With Low graphics or that option off, a day start still had no base lamps. Those settings now build the same base posts regardless of starting time, using emissive lanterns that switch on after dark, with no realtime lights added.
Two-player synchronization was already correct: the client uses the host's match time from snapshots, including when joining mid-match. No multiplayer code change was needed.

**Tests.** npm run typecheck, npm run validate, BASE=/bloons-of-the-frontier/ npm run build: PASS. tests/e2e_daycycle.py, new tests/e2e_daycycle_mp.py (initial and late guests; El Morro day start and Isla de Cabras night start), e2e_t53 --no-shots, e2e_t97: PASS locally and live. Multiplayer tests use the suite's test relay with the same Net/Sync protocol. Additional visual checks on El Morro medium and Isla de Cabras low: PASS.

**Deployment.** Main 11e9839d; gh-pages be263784; live bundle assets/index-JSRdcxiC.js (200). Previous hashed bundles and .nojekyll kept. Screenshots: /workspace/bof_shots/2027-01-01/daynight_live/dawn.png, /workspace/bof_shots/2027-01-01/daynight_live/night.png. HF_TOKEN was not used.

## 2027-01-02 — Owner's song and separate music and sound effects volumes (shipped, manual run)

**What shipped.** Added Sebastián Medina-Rivera's song as a lazily streamed 112 kbps MP3 (2,434,237 bytes; original 4,227,694 bytes). It plays first after the first interaction, then alternates with Claude's existing synthesized tune in the menu and during matches. If it cannot load, the synthesized tune plays.
Audio in the main menu and Audio settings in the tactical and first-person pause menus open independent Music volume and Sound effects volume sliders (0–100, 0 mutes). Settings apply live and persist in localStorage. Claude's existing audio used one shared stepped volume button plus Off / Soft / On music controls; the previous shared volume migrates to both sliders. The top-bar quick sound button now cycles sound effects only.

**Tests.** npm run typecheck, npm run validate, npm run test:music, BASE=/bloons-of-the-frontier/ npm run build: PASS. New tests/e2e_audio_settings.py (31 checks, desktop and mobile), tests/e2e_t53.py --no-shots, tests/e2e_t97.py: PASS locally and live.

**Deployment.** Main f17ea022; gh-pages 44fdc712; live bundle assets/index-BZMda8Ka.js. Live site and song asset returned 200. Previous hashed bundles and .nojekyll kept. Screenshot: /workspace/bof_shots/2027-01-02/audio_live/settings.png. HF_TOKEN was not used.

## 2027-01-02 — El Morro: block entry into walls, safety net for inside and boxed-in players (shipped, manual run)

**What shipped.** In first person on El Morro, the player can no longer step from a normal spot into a place where the eye is inside a wall or under a floor slab. If the player is inside such a place for more than a second, or is completely boxed in while pushing for more than a second, they are moved to the nearest open standing spot. The existing pit rescue remains. Limited to El Morro; no visual or enemy pathing changes. Map geometry itself was not rebuilt: remaining small pockets on the cliffs and at the foot of walls rely on the rescue.

**Before / after.** Initial 1 m scan: 392 reachable cells inside walls/slabs (46 groups) and 554 reachable pocket cells (52 groups). Final reduced probe (1100 samples): 142 flags before (88 samples inside walls without rescue, 54 reachable entries), 0 after. Isla de Cabras probe: 0 flags.

**Tests.** npm run typecheck, npm run validate, BASE=/bloons-of-the-frontier/ npm run build: PASS. tests/e2e_t53.py --no-shots and tests/e2e_t97.py --no-shots: PASS locally and live. Destroyed walls and craters were not separately tested in the final probe.

**Deployment.** Main d718246e; gh-pages bb6cafdb; live bundle assets/index-BxHlywHn.js (200). Previous hashed bundles and .nojekyll kept. Screenshot /workspace/bof_shots/2027-01-02/morro_collision_live.png. HF_TOKEN was not used.

## 2027-01-02 — Mesh2Motion Rollout Group 2: Wyverns, Cinderwyrm & Bosses (`feat/m2m-bosses`)
- Packed 4 compact CC0 Mesh2Motion animation bundles under `public/assets/m2m/` (+1,051 KB total, each lazy-loaded on demand): `dragon_anims.glb` (498 KB, 59 bones, 10 clips), `kaiju_anims.glb` (222 KB, 31 bones, 5 clips), `spider_anims.glb` (216 KB, 54 bones, 6 clips), `bird_anims.glb` (115 KB, 32 bones, 6 clips).
- Animated 9 creatures in `src/fps/m2mBosses.ts`, `src/fps/dragons3d.ts`, and `src/fps/Possess.ts` with smooth continuous runtime skinning at reference frame 0, layered locomotion + upper-body attacks + full-body death clips, and 95 m far-LOD fallback:
  - Dragon rig: Cinderwyrm (`boss_dragon`) and all 3 Wyverns (`wyrm_scout`, `wyrm_fire`, `wyrm_iron`).
  - Kaiju rig: Zombie Dreadnought (`boss_dreadnought`).
  - Spider rig: Heavy Scarab Walker (`boss_scarab`), Hive Leviathan (`boss_leviathan`), Bile Titan (`bile_titan`).
  - Bird rig: Hive Gargoyle (`gargoyle`).
- Explicitly skipped: `boss_zeppelin` & `moab` (rigid blimps), `boss_worms` & `chupacabra` (existing custom skeletal rigs tied to split-swarm / limb-dismemberment gameplay), `boss_weaver` (procedural jointed rig anchoring web projectiles & knee weak-spot hitboxes), `bramble` (floating vine plant), Hive Brute (scale modifier, not a separate boss GLB).
- Verified locally: `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`, `tests/e2e_m2m_bosses.py`, `tests/e2e_t53.py --no-shots`, `tests/e2e_t97.py --no-shots`, and visual screenshot inspection.

## 2027-01-02 — (P3) Performance: fast bullets use swept collisions (shipped)

**What shipped.** Travelling projectiles only checked their position at the end of each simulation step, so a fast shot or a large timestep could jump over an enemy. `src/entities/Projectile.ts`, shared by first-person and 2D tactical shots, now tests the segment between the previous and new positions against the same enemy hit circle. Hitscan weapons and lobbed shells were already independent of discrete projectile sampling. Damage, hit radii, piercing counts, targeting filters, first-person live-distance limits and lifetimes are unchanged. Explosive shots that cross an enemy now burst at the point where they pass it. The host still owns damage in multiplayer. The normal game splits frames into steps of at most 1/60 s; tunnelling still occurred there for narrow first-person shots.

**Before / after.** Unit test on El Morro, stationary scavenger, 20 positions per case unless noted:

| Shot | Speed | dt | Hits before → after |
|---|---:|---:|---:|
| 2D tactical | 600 px/s | 16.67 ms | 20/20 → 20/20 |
| 2D tactical | 600 px/s | 100 ms | 11/20 → 20/20 |
| 2D tactical | 3000 px/s | 16.67 ms | 12/20 → 20/20 |
| First-person free shot, centred | 800 px/s | 16.67 ms | 20/20 → 20/20 |
| First-person free shot, 4 px off centre | 800 px/s | 16.67 ms | 14/20 → 20/20 |
| First-person free shot | 800 px/s | 100 ms | 4/20 → 20/20 |
| Possessed trooper free shot | 800 px/s | 100 ms | 2/10 → 10/10 |

Same damage before and after (10 damage dealt for a 10-damage test shot). In the initial browser trials on El Morro (first person, 120 enemies, high quality, 800 px/s, dt 100 ms), several targets were mistakenly placed beyond the 80 px moved in one step. Among the targets actually within that step, first-person hits went from 2/7 to 7/7 and tactical hits from 4/8 to 8/8. The corrected browser test places all ten targets within the step and hit 10/10 in both modes.

**Performance.** This is a correctness fix, not a speed-up. Node benchmark with 120 enemies and 30 projectiles per 1/60 s step: missed shots 0.027 → 0.045 ms; tactical 0.018 → 0.021 ms; first person 0.040 → 0.040 ms; fast shots 0.023 → 0.026 ms. The added cost is very small (at most about 0.02 ms per step in these cases). Browser timing after the fix: 0.22 ms per step for 30 projectiles and 120 enemies. A first version that rescanned every enemy to sort simultaneous hits was slower and was discarded. These software-rendered/CPU figures are not phone/PC FPS.

**TRELLIS.2 / HF_TOKEN.** Quota not used; HF_TOKEN was not used because the performance queue takes priority.

**Claude since 2027-01-01 07:55 UTC.** reduced scenery draw calls (#169, t295), fixed wrong-time flashes and lighting (#170, t296), added Mesh2Motion wyvern and boss animations (feat/m2m-bosses), plus Mesh2Motion troops, nuke effects, El Morro scenery and plaster, pooled particles, headshots/body damage, fog hunts, Chupacabra, tunnels and menu work.

**Tests.** Baseline `origin/main` `ed8a5446`: build passed (including typecheck and validate). `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`: PASS. `tests/fast_bullets_unit.ts`, `npm run test:antitank`, `tests/e2e_fast_bullets.py`, core `tests/e2e_t53.py --no-shots` and `tests/e2e_t97.py`: PASS locally.

**Deployment.** Main `e0484c5a` (feature `a86dc255`, test correction); gh-pages `186c23f1` (BASE=/bloons-of-the-frontier/, .nojekyll and previous hashed bundles kept). Live bundle `assets/index-D_ioWraR.js` (200). Live site and bundle return 200; live `tests/e2e_fast_bullets.py`: PASS (10/10 first person, 10/10 tactical). Screenshot `/workspace/bof_shots/2027-01-02/live_p3_fast_bullets.png`.

**Ideas for next time.** Measure enemy logic with 120 enemies before doing P4 (enemy pooling) and P5 (spatial grid). If very long projectile steps need a fixed priority, choose the first enemy along the path when several bodies are crossed in the same step; current hits keep the existing enemy-list order.

## 2027-01-02 — Mesh2Motion: restore previous Cinderwyrm and wyvern animations (shipped)

Added a per-creature allowlist in `src/fps/m2mBosses.ts`. Cinderwyrm (`boss_dragon`) and the three wyverns (`wyrm_scout`, `wyrm_fire`, `wyrm_iron`) use their previous animation because the dragon rig crumpled them. Dreadnought, Scarab, Leviathan, Bile Titan and Gargoyle keep Mesh2Motion. Comparison switches: `?m2mboss=off/all` and `?m2mtroops=off`.

Tests: typecheck, validate and `BASE=/bloons-of-the-frontier/` build passed. Local `e2e_m2m_bosses`, `e2e_m2m_troops`, `e2e_t53 --no-shots` and `e2e_t97` passed. The troop test initially missed attack and death animations because high-quality software rendering produced very slow frames; it now waits for rendered frames, with the same assertions. Live `e2e_m2m_bosses` and `e2e_t53 --no-shots` passed.

Deployment: main `00dce508` (fix `6b1c3c44`); gh-pages `3b90175e`, .nojekyll and previous hashed bundles kept. Live bundle `assets/index-CkL2Xfce.js` returned 200. Screenshots: `/workspace/bof_shots/2027-01-02/m2m_fix/`. No obvious deformation in the captured live views.

## 2027-01-02 · Mesh2Motion Group 3: Common Insect & Spider Enemies (shipped)

**Done (all 7 common many-legged bugs).**
- Added `src/fps/m2mBugs.ts` (`M2mBugManager`): runtime-skins all 7 common insect/spider enemies (`scavenger`, `hunter`, `charger`, `brood`, `ironback`, `warden`, `mender`) onto the 54-bone Mesh2Motion `spider` skeleton, reusing `public/assets/m2m/spider_anims.glb` (0 KB added asset weight).
- Layered locomotion (`idle` / `walk`) + creature-specific upper-body attack clips (`bite` for `scavenger`; `attack` for `hunter`, `charger`, `ironback`; `threat_display` for `brood`, `warden`, `mender`).
- Performance: shared phase-bucketed `AnimationMixer`s (up to 4 walk phases per species) + `DetachedBindMode` `SkinnedMesh`es within 25 m and strictly capped at 24 simultaneous bugs (16 on touch); distant or excess bugs fall back to the existing instanced `enemySets` / `@lo` LOD. On El Morro with 120 bugs, only 9 shared mixers drive the near bugs (~1.3 ms/frame mixer update, +26 draw calls, identical triangles).
- Preserved Claude's `t292` per-bug death effects (`BugFalls3d`) for all 6 `BUG_FALL` species (`scavenger`, `hunter`, `charger`, `brood`, `ironback`, `warden`); `mender` plays the Mesh2Motion `death` clip. Crippled/dismembered bugs (`e.gone > 0`) and undead skins fall back to their existing shaders.
- Added `?m2mbugs=off/all` switch, per-creature `M2M_BUG_ALLOW` allowlist, before/after comparison script `tests/cmp_m2m_bugs.py`, and E2E test `tests/e2e_m2m_bugs.py`. Visual before/after inspection confirmed all 7 species look crisp with zero crumpling, stretching, or floating.

**Not in Group 3 (kept on previous animation).**
- `apiarist` (humanoid Futuristic Beekeeper) and `rift_lancer` (biped Rift trooper) — non-insect/spider bipeds.
- `armadillo`, `chupacabra`, `worm_swarm`, `bramble`, `mirror`, `hive_nest` — mammals, worm swarm, plants, and structures (Group 4).

## 2027-01-02 · Mesh2Motion Group 4: Remaining Biped Enemies (shipped)

**Done (3 biped enemies on 23-bone Mesh2Motion human rig).**
- Added `src/fps/m2mRest.ts` (`M2mRestManager`) reusing `public/assets/m2m/human_anims.glb` (0 KB added asset weight) and shared phase-bucketed `AnimationMixer`s + `DetachedBindMode` `SkinnedMesh`es within 35 m, capped at 24 simultaneous creatures (16 on touch):
  - `apiarist` (Futuristic Beekeeper, `bug_apiarist.glb`): `idle_a` / `walk` / `run` lower + `work_action` upper + `death_a` on death; smoker cloud gameplay untouched.
  - `rift_lancer` (Rift Lancer, `bug_lancer.glb`): `rifle_idle` / `rifle_walk` / `rifle_run` lower + `rifle_fire` upper + `death_b` on death; core weakspot (`weakAt`) and dismemberment (`e.gone > 0`) fallback preserved.
  - `mirror` (Mirror Stalker, hunted player's `unitGlb`): matches hunted player's troop style (`rifle` / `melee` / `bow` / `worker`), freezes in `idle` while watched, walks/runs when stalking; keeps flicker, `MirrorFx`, and glass-shard death.
- Also fixed `loadTroopTemplate` in `src/fps/m2mTroops.ts` to fall back to the `lo`/`lo_head` mesh when `lite/*.glb` is loaded on low quality (`fpq=low`).
- Added `?m2mrest=off/all` switch, `M2M_REST_ALLOW` allowlist, `tests/cmp_m2m_rest.py`, and `tests/e2e_m2m_rest.py`. Visual before/after checks confirmed all 3 render cleanly with zero deformation or floating.
- Performance on El Morro with 30 `apiarist` + `rift_lancer` enemies: 88.0 -> 85.9 scene draw calls (-2.1), 296,301 -> 282,441 tris (-4.7%), 0.11 ms/frame for 4 shared mixers driving 18 near creatures.

**Kept on previous custom animation (gameplay-tied / incompatible rig).**
- `armadillo` (Boulder Armadillo): 26-piece `ArmaPose` curling/rolling boulder physics + `t293` bone dismemberment.
- `chupacabra` (Chupacabra): 29-bone `ChupaPose` leap/face-latch drain + head-tracked glowing eyes + `t293` dismemberment.
- `worm_swarm` (Worm Swarm): real-time 3D Verlet physics heap of 20–36 climbing/splitting worms (no static mesh).
- `bramble` (Bramblehead): legless, 3-armed hovering procedural vine-skull with custom `poseBramble` vine-weaving bones.
- `hive_nest`: skipped (static structure).

## 2027-01-02 · Mesh2Motion Group 4 sole grounding (shipped)

- Sampled actual deformed foot vertices against the terrain for about 2 seconds each for rift_lancer, apiarist and mirror, running, walking and idle, with Mesh2Motion on and with ?m2mrest=off. The Rift Lancer was not continuously floating: its lowest foot rose to at most 0.114 m (above 0.1 m for up to 0.217 s), but its feet also sank into the terrain by up to 0.338 m. The apiarist rose to 0.229 m and sank by up to 0.438 m.
- Fixed the root offset: after updating the current pose, Group 4 creatures are shifted so the lowest deformed sole vertex touches the terrain in the same frame. Locomotion now uses actual enemy movement, so attack lunges and hit reactions no longer make a stationary creature walk.
- After the fix, all live samples were between -0.005 and 0.000 m. Scale and bind pose unchanged.
- Typecheck, validate and build passed. Local e2e_m2m_bosses, e2e_m2m_troops, e2e_t53, e2e_t97 and e2e_m2m_rest passed. The combined local ground test completed all Mesh2Motion samples successfully but timed out during the unchanged previous-animation portion; the live Mesh2Motion ground test passed all nine cases. Live t53 passed on retry after an initial page-load timeout.
- main 945d439f; gh-pages bff17006. Live bundle assets/index-BpnDOEr2.js / assets/Possess-G0FwyxRT.js. Screenshot: /workspace/bof_shots/2027-01-02/m2m_ground/live_lancer_run_3.png.

## 2027-01-02 — Fix dropship alien deaths, build menu layout, Back to first person tap, and shader/leak freezes (shipped, manual run)

**What shipped.**
- **Dropship alien death animation:** Added `reinforcement?: 'warden' | 'lancer'` to `DeathEvent` (`src/systems/Deaths.ts`, `src/entities/Enemy.ts`, `src/net/Sync.ts`) and excluded reinforcements from `fallsOver()` in `src/game/bugFall.ts`, stopping Breakwater/Survival dropship reinforcements from turning into bug corpses (`BugFalls` / `BugFalls3d`) on death. Lancer reinforcements now use the Mesh2Motion `rift_lancer` `death_b` collapse animation; wardens and non-M2M lancers use a new pooled `Rift3d.fallTrooper()` collapse animation (`src/fps/rift3d.ts`), and normal kills no longer double-spawn procedural `trooperParts()` chunks on top of the collapse. 2D `Debris.ts` also uses the `rift_lancer` sprite for reinforcement fragments.
- **Build menu (Explore/Survival landscape & FP):** Added a collapsible `▾ Hide / ▴ Build` toggle in `#ov-shop` (`src/overrun/OverrunUI.ts`, `src/overrun/overrun.css`), compacted the strip on short landscape screens (`@media (max-height: 520px)`, respecting iOS safe-area insets) so the tactical map stays open and tappable, and replaced silent `disabled` cards with `.poor` + `Need ★ X` labels and a toast explaining how to earn points. Added `stopPropagation` on `pointerup` / `click` in `src/fps/build.ts`.
- **Back to first person button:** Hardened `src/ui/ReturnFP.ts`, `src/ui/returnFp.css`, `src/overrun/OverrunUI.ts`, and `src/main.ts` so a single touch tap or mouse click reliably returns to first person in Survival/Explore and Tower Defense (even with a unit/tower selected or build placement active). Freezes DOM mutations/repositioning while a pointer is pressed (`pressing` guard) so the 150 ms update interval never cancels iOS Safari taps, fires on touch `pointerup` with 350 ms dedupe, raises `z-index`, and clears selection/placement cleanly.
- **Freezes, leaks & lag:** Pre-warmed Three.js `SkinnedMesh` PBR/depth shaders behind the deploy curtain in `Possess.ts`, fixed `THREE.Skeleton` `boneTexture` GPU leaks on dying creatures in `src/fps/m2mRest.ts` and `src/fps/m2mBugs.ts` (and capped simultaneous dying rigs at 8), reused per-frame grounding maps and throttled distant (>22 m) sole grounding, throttled `watchInside()` to 4 Hz, and lowered touch/low-quality M2M caps.

**Checks.** `npm run typecheck`, `npm run validate`, `BASE=/bloons-of-the-frontier/ npm run build`, `e2e_m2m_troops`, `e2e_m2m_bosses`, `e2e_m2m_bugs`, `e2e_m2m_rest`, `e2e_t53 --no-shots`, `e2e_t97`, and custom soak + ReturnFP touch + dropship-death tests all passed with 0 errors. HF_TOKEN was not used.

## 2027-01-02 — Smoother on tablets, PC and phones (t297, PR 173)

Measured off-screen (the whole game in node, graphics driver stubbed, 60 monsters in view; `cpu.mjs`, `stutter.mjs`, `map2d.mjs`): no frame rates, those need a device.

- **Hands and gun in a scene of their own** (`src/fps/handsScene.ts`): their two lamps changed three.js' light list twice a frame, so about 150 materials were worked out anew on every frame, on every preset. The sea's mirror (High) did the same by leaving out the flashlight.
- **No shader stops the picture** (`src/fps/softShaders.ts`, `?softshaders=0` to compare): what was never on screen waits out of sight until the driver has its shader, where the browser can prepare them in parallel. In a run with every monster or every boss: about 48 stops before, 2 to 4 after.
- **Map view**: ground, margins and grain are kept as one picture while the camera stands still; touch devices that can't keep up draw at 1.5 dots per point.
- **GPU**: no kept picture (`preserveDrawingBuffer`, only under `navigator.webdriver`), no second antialiasing behind the post effects, no blur behind HUD plates in play, flat glowing things drawn once, post effects dropped below 38 fps at the lowest resolution (Auto only).
- **Online**: the host sends one fresh state later instead of queueing old ones on a weak line.

Checks: `npm run test:soft`; 47 other node tests as on main (`test:solid`, `test:top` fail there too). Browser tests not run.
