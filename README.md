# Borikén Defense

Formerly "Balloons of the Frontier". The repository, the web address and the keys under which saves, settings and online rooms are kept (`bof.*`, `bof-frontier-`) keep the old name on purpose, so links, saves and matches go on working.

**▶ Play:** https://beeforestry.github.io/bloons-of-the-frontier/

![combat](docs/media/combat.jpg)

Tower defense + light RTS in the browser. Three factions (Primates, Flora, UNSC/Frontier) hold the line against
layered bloons and an original bug hive. You build towers, deploy Halo-Wars-style troop squads, buff them with Cover
towers, farm Credits, and use a Farmhand worker to **Organize Farms** into a tight block.

**Stack:** Vite 5, TypeScript (strict), plain Canvas 2D for the map, DOM/CSS for the UI. There is no runtime dependency.
`npm run build` writes a static `dist/` that works from any path (`base: './'`), so it can be dropped into any static host. Serve it over http(s), e.g. `npx serve dist` or `python3 -m http.server -d dist`. For a double-click build, `npm run single` packs everything (JS, CSS, art, fonts) into one self-contained HTML that runs from `file://`.
GitHub Pages: the live site is served from the `gh-pages` branch (a `BASE=/bloons-of-the-frontier/ npm run build` of `dist/`). An Actions workflow that does this on every push is ready in `docs/pages-workflow.yml`: move it to `.github/workflows/` to switch Pages to "GitHub Actions" (pushing workflow files needs a token with the `workflow` scope).

## Title screen and main menu (t277, t281, t284, t288)

- One clean daytime picture with a battle in it: a monkey in a straw pava on El Cañuelo's old wall with a lantern and a balloon, the Anti-Tank Trooper small on a rocky point behind it, and El Morro across the water with troops on its walls. Two bosses climb the walls (Scarab Walker, Dreadnought) and the Leviathan and Bile Titans swim in the deep bay, placed so that a phone and a computer each see them clear of the monkey and the boards. One dragon flies a round over the bay (`src/ui/menuDragon.ts`, a small 3D model; no fire). Keep it uncluttered, and nothing stands on the water. The name hangs in the sky and the buttons are painted boards on ropes.
- `index.html` (`#menu`), `src/ui/mainMenu.ts` (title, glitter on the sea, drifting clouds, petals, balloons to pop), `src/ui/menuBattle.ts` (the shots, shells, flak and rockets on one canvas; its places come from the `_points.json` that `coast.py` writes), `src/ui/menu.css` (all its looks; `--wt` is where the wall's top edge stands on the screen). Without WebGL, on a slow device or with reduced motion it is a still picture.
- Art: `sh art_src/menu/all.sh <folder>` makes it from the game's own models. A changed picture needs a new file name.
- The title shows once per visit, never on an invitation or direct link; `?title` always shows it. Test: `npm run test:title`.

## Run
```bash
npm install
npm run dev            # http://localhost:5173  (?map=morro|tropical skips the menu)
npm run build          # typecheck + upgrade-rule validation + static build -> dist/
npm run preview        # serve dist/
npm run test:e2e       # headless Playwright playtest (screenshots -> screenshots/)
npm run test:pad       # controller e2e (Node Playwright, needs a build first)
npx tsx scripts/validate-selftest.ts   # proves the validator catches a bad upgrade
```

## Controls
- **Towers:** click a faction tab, click a card, then click a highlighted cell. Shift keeps placing. Esc or right-click cancels.
- **Selected tower:** click a tower to open its panel: **Upgrade** (shows stat deltas), **Sell** (70% refund),
  **Target** (First / Last / Strong / Close) and **Eject troops** on Cover towers. Hotkeys: U, S, T.
- **Troops:** click a squad in the bottom bar, then click the map. A drop pod lands there and that spot is the squad's rally point.
  Click a squad to select it, then click or right-click the map to move its rally point. Use **Garrison** to walk the squad into the nearest Cover tower.
  **⬆ Research** upgrades every squad of that type.
- **Organize Farms** (button or O): a Sprout Farmhand walks to your farms and slides them into a tight grid.
- **Pickups:** farms and some bugs drop credit crates. Farmhands collect them at 100%. A click also collects at 100%.
  Crates left alone auto-collect at 60% after 14 s.
- **Waves:** Space or ▶ starts the next wave. Auto starts each wave by itself. Speed can be set to 1×, 2× or 4×, and ⏸ pauses.

- **Call early:** once a wave has finished spawning, the ▶ button turns into **⏭ Call Early +¢N** (Space or Ⓨ).
  It sends the next wave right away. You get the current wave's clear bonus now, plus 25% of it as an early bonus, and the
  last enemies stay on the road. Not offered before the final wave. Auto and the co-op timer still wait for a full clear.

- **Drag to place (BTD6 style):** press a tower card and drag it onto the map. The ghost and range ring follow the pointer, and releasing
  on open ground builds the tower (Shift keeps placing). Drag back onto the panel to cancel. A plain click on a card still works.
- **Pops:** every combat tower counts the layers and bugs it popped (💥 in the tower panel, kept through fusions).
- **Upgrade hotkeys:** `,` `.` `/` buy the next step of the selected tower's three paths; `U` goes on with the path you started.

## One survival game: Overrun (t302)
- **Hive Rounds** and **Breakwater (Last Signal)** are off the menu, out of the online room's choices, and old links to the mission open Overrun on the same map. Hive Rounds was nearly the same game; what only it had is in Overrun now.
- **Buy stations** (Ironhide, Quickhand, Fleetfoot, Second Wind, Weapon Forge, Hive Cache) stand on both maps in every Overrun match, at a quarter of the prices below (`SURV.stationK`), because hits pay nothing there. El Morro has no gates: the whole fort is open. AI squadmates shop there once their first towers stand.
- **Fog Hunt**, without a time limit: after 4 minutes and every 7 after that, 50 s long (`HUNT_FOG.at/again/lasts`). Bosses and surges wait, and when it lifts everybody on the team gets a perk. Guests get it with the snapshot (`fg`).
- The rules of the two retired games are still in the code (`hiveRounds`, `rounds`) and under test; tests start them with `tests/old_modes.mjs`. What later sections say about them describes those rules. Tests: `npm run test:fog`, `tests/e2e_launcher.py`.

## Hive Rounds (off the menu since t302)
Endless round-based survival in first person:
- **Rounds:** each round sends a fixed number of hive bugs, and the round ends when all of them are dead. A breather of about 12 s follows,
  then the next, tougher round. Every 5th round is a **Skitter Swarm**: fast scavengers only, and clearing it refills health and pays +500 ★.
  The round counter sits bottom-left, with a big banner at the start and end of each round.
- **Points:** +10 ★ per hit (rate-limited per bug) and +50 ★ plus the bug's own value per kill. Towers from the tactical map cost ×4 here.
- **Buy stations** stand around the spawn (glowing columns in 3D, also marked on the tactical map). Walk up and press **F** / gamepad **Ⓨ**:

| Station | Cost | Effect |
|---|---|---|
| 🛡 Ironhide Tonic | 2,500 | +60% max health |
| ⚡ Quickhand Brew | 2,000 | +35% fire rate |
| 👟 Fleetfoot Fizz | 1,500 | +25% move speed |
| ❤ Second Wind | 1,500 | get back up once when you go down (bugs nearby reel) |
| 🔥 Weapon Forge | 5,000 / 9,000 | ×1.8, then ×2.6 damage |
| 🎁 Hive Cache | 950 | random: a perk, Fury (×2 damage for 45 s), a full heal + 750 ★, or a dud |

- Game over when the last survivor falls (in co-op, fallen players still rise as monsters). The end screen shows the round reached,
  and the best round is saved on this browser. Tuning: `RND`, `OV_STATIONS`, `FORGE`, `PERK_FX` in `src/overrun/data.ts`.
  Test: `npm run test:rounds`.

### Fog Hunt: every sixth round (t291)
On rounds 6, 12, 18 and so on a thick fog rolls in and one kind of mob comes out of it: Hunters, then Chupacabras, then Boulder Armadillos, then again. Nobody (towers, troops, AI squadmates, people) makes out a bug further off than 18 m, and red eyes glow out to 34 m. There is no boss, swarm, raid or worm on that round; a Hive Leviathan that was due comes one round later. Whoever is on the team when it is cleared, standing or down, gets a perk they haven't got yet, for nothing (with all four: 2,000 ★).
- All numbers and the kinds are in `src/game/fogRound.ts` (`HUNT_FOG`). It hides bugs by the same rule as the Beekeeper's smoke (`Enemy.veil`, `src/game/veil.ts`), so whoever aims needs nothing new. The host tells guests only which kind it is (`rd` in the Overrun snapshot); a saved match starts that round again.
- **Map**: `src/render/fogMap.ts`, a small sheet of drifting fog with a clearing round the team, the towers and the stations. **First person**: `src/fps/fog3d.ts` closes in the scene's own haze and gives back exactly what it took. Both are made in code, nothing to download. Players on the hive's side see through most of it.
- Check: `npm run test:fog`.

## First-person feel (CoD-style, all procedural)
- **Weapon:** the gun lags a little behind fast turns, bobs in a figure-8 as you walk, and kicks back with per-weapon spring recoil
  plus a small camera jolt, then settles. It also raises into view when you spawn or board a vehicle, and the view jolts when you get hit.
- **Sprint:** Shift (gamepad L3 toggles) gives ×1.45 speed on foot, with the gun lowered and a wider FOV. You can't fire while sprinting,
  and pulling the trigger drops out of the sprint.
- **Aim down sights:** right-click / LT on any troop weapon zooms to 54° FOV with the gun low and centred and the crosshair hidden.
  The Marksman keeps its scope.
- **Crosshair:** four ticks that spread while moving, sprinting and firing, an X hitmarker on hits, and a red X on kills.
- **Perk drink (Hive Rounds):** buying a perk lowers the gun and you drink a bottle in the station's colour.
- **Enemies:** bugs turn smoothly. On a hit they flash red and give way to the side the shot pushed them (t303, below), and bloons squash. Bugs lunge and dip when they bite,
  bob and rock in step with their legs, and in Overrun they rise out of the ground in a puff of dust.
- **Combat effects** (`src/fps/fx.ts`): a layered muzzle flash (star, glow and side blades, different every shot) with a light pop on the
  ground, brass casings flying out of the gun, bullet holes that fade on the ground with a puff of dust (a splash on water),
  and an ichor spray in the bug's colour when you hit one.
- **Damage feedback:** the screen edges flash red when you're hit and pulse red at low health, and a red arc points toward the attacker.
- **Hands and gun:** jointed gloves (`src/fps/fpHands.ts`) with a palm, stitched seams, finger pads, a knuckle guard, a strapped cuff and a creased sleeve.
  Every finger is closed onto the real shape of that weapon (`src/fps/handPoses.ts`, made by `art_src/fp_hands/fit.py`), the trigger finger pulls, and in a reload
  the left hand takes the magazine out, brings the next one and slaps the bolt catch (`src/fps/gripHands.ts`). Soldiers wear the tactical pair; Rangers, musketeers and
  the scanned guns plain leather. Phones and low quality load `fp_hand_lite` (2.9k instead of 10k triangles a hand). `?hands=old` shows the hands made of tubes,
  `?hands=full` the big ones on any device. Test: `npm run test:hands`. The held gun's materials get a texture-driven lift, so the gun no longer reads as a black silhouette.
- Tuning: `WEAPON_FEEL`, `recoilProfile`, `ENEMY_FEEL` in `src/fps/weaponFeel.ts`. Test: `npm run test:feel`.

### Combat feel polish (AAA pass)
- **Reload motion:** on R / RB / ↻ the gun comes up and leans over (without jointed hands: rolls onto its side and dips), jerks down as the left hand pulls the
  magazine out, jolts up as the new one goes in, racks back, then settles (driven by the magazine timer, so Fast Hands speeds it up).
- **Kill confirm:** when the enemy you hit dies, a ~40 ms hitstop freezes the gun and local effects, the view
  punches in ~2° of FOV (more for bosses and Brutes), and the camera gets a light thump.
- **Drops and landing:** stepping off a ledge or wall top no longer snaps the eye down. You fall with gravity and the
  view and gun dip when you land. Stairs, teleports, vehicles and towers are not affected.
- **Smoother aim:** the aim-down-sights pose and FOV follow an eased curve instead of a straight ramp.
- **Wall sparks:** shots that hit stone throw hot streaks that bounce and fade, on top of the bullet hole and dust.
- **Barrel smoke:** sustained fire heats the barrel. A hot barrel sheds grey wisps from the muzzle and keeps
  smoking briefly after you let go.
- **Accessibility and cost:** the camera thump and landing dip follow the screen-shake setting (none when Off). With
  '⚡ Reduce flashing', sparks are fewer, dimmer and not additive. Sparks and smoke are pooled, with smaller caps
  on phones and on medium/low quality.
- Code: `src/fps/viewmodelAnim.ts` (`COMBAT_FEEL`, `CombatFeel`, `reloadPose`) and `src/fps/impactFx.ts` (`Sparks`,
  `MuzzleSmoke`). Tests: `npx tsx tests/unit_viewmodelAnim.ts`, `npm run test:feel` (36 checks),
  `node tests/shots_feel.mjs` (fires into an El Morro wall and saves screenshots).

## Music (recorded song and synthesized tune)
- **The tune:** "Palomitas de la Cordillera", an original instrumental written for this game (E minor and G major, 125 BPM): dry, bouncing
  synthesizer pops over a huayno's gallop, with quena, two zampoñas that take turns left and right, charango, bombo and a plucked synth bass. A
  4-bar intro, then a 96-bar loop of 3 min 4 s. The notes are in `src/audio/music/tune.ts` as text, the instruments in `instruments.ts` (about 65
  short clips, 7 MB of memory, made on the device after the first tap), the mix in `band.ts`. No noise instruments (güiro, maracas, snare,
  cymbals): they sounded scratchy. The two earlier tunes, a cumbia and its adventure version, are in the git history (PRs 118 and 122).
- **Recorded song:** `public/assets/music/sebastian-song.mp3`. Music provided by Sebastián Medina-Rivera (project owner). It plays first after the first tap or key, streamed lazily, then alternates with one full cycle of "Palomitas de la Cordillera", in the menu and during matches. If the recording cannot load, the synthesized tune plays instead.
- **Separate volumes:** **Audio** in the main menu and **Audio settings** in both pause menus open **Music volume** and **Sound effects volume** sliders (0–100, 0 = muted). They apply immediately and are saved as `bof.musicVolume` and `bof.sfxVolume`; the previous shared setting provides the initial values.
- **When it plays:** from the first tap or key, in the menu, on the map and in first person, with an audio clock of its own (`index.ts`). It is
  scheduled about three seconds ahead, so a slow frame doesn't break it, and it stops while the tab is hidden and goes on from the same note.
- **Under the game:** the Music volume slider turns it down and mutes it; the quick sound button in the top bar cycles the sound effects volume. It drops by up to 5 dB while a battle is loud, and is softer in first
  person, while paused and after the match ends.
- **On, Soft or Off:** the ♫ button in the top bar, the pause menus and the main menu's Audio settings. Saved as `bof.music`.
- **Checks:** `npm run test:music`.

## Audio mix (all procedural WebAudio, no sound files)
- **Buses** (`src/audio/mix.ts`): your own gun and steps, world sounds (positional shots, pops and blasts), the vehicle engine,
  the ambience bed and UI ticks each get their own gain bus. Everything goes through the volume button's master gain, then a
  brick-wall limiter (-2 dB, 20:1) with a trim that cancels the compressor's makeup gain. Normal levels stay as they were, and
  stacked explosions can't clip.
- **Ducking:** close blasts (explosion, MAC, smash, boss, enemy cannon) and your own heavy shots (cannon, Marksman, rail, plus a
  little for rifle and chaingun fire and kill confirms) briefly dip the ambience, then let it back in over about 0.3 to 0.9 s.
- **Space** (`src/audio/space.ts`): in first person, 8 horizontal rays and 3 upward rays through the hitscan BVH measure walls
  and roof. The rays are spread over frames: a full probe every 0.5 s on desktop, every 1 s on touch, none on the low tier. In a narrow stone passage or under a roof (the Sally
  Port tunnel, casemates), shots get a generated convolution room tail and the sea and wind outside go dull and quieter. On open ground a faint delayed valley echo replaces the room.
- **Positional sounds:** a wall between you and a sound makes it quieter and dull (a budgeted line-of-sight ray, at most 4 per
  100 ms, or 3 on touch). Shots more than 20 m away start late, at the speed of sound (capped at 0.25 s). Every shot varies its level by ±0.8 dB
  on top of the existing pitch jitter, so full auto doesn't sound like a loop.
- **Low health:** below 35% hp the world fades under a lowpass that closes as you weaken. UI ticks stay clear.
- **Ambience:** El Morro keeps its surf, wind, gulls and breakers. Isla de Cabras adds an insect buzz in the scrub, coquí frog calls
  and songbird trills, which get quieter near the shoreline.
- **Toggles and cost:** the 🔉 button still sets the volume and mutes. `?mix=0` turns off reverb, echo, occlusion and the distance delay
  for A/B testing. The low quality tier disconnects the reverb and echo and skips occlusion. Touch devices use a shorter room impulse
  (0.9 s instead of 1.5 s). The audio context still starts only on the first click or key press.
- Debug: `__game.mix()` reports the graph state. Test: `npm run test:mix`.

## Combat you can feel: fight music, your ears, hits that push (t303)
First person only. Everything is made in code, and no rule reads any of it: damage, speed and attacks are what they were.
- **Fight music** (`src/audio/music/fight.ts`): an original eight-bar piece for the same instruments as the menu tune. `src/fps/dangerSense.ts` adds up
  four times a second what can hurt you by how near it is. A pack around you or a boss starts it, three bugs don't. Every bar takes one of three
  layers, as the danger asks. Meanwhile the song or tune waits, and about eight seconds after the last threat it goes on from where it stopped. It
  follows the Music volume and On / Soft / Off. `HEAT` and `SENSE` hold the numbers.
- **Your ears** (`src/audio/hearing.ts`): a blast that hurts you dulls the world for a second or two, with a very faint ring after the worst ones (at most
  one in 8 s). A blast that leaves you unhurt does nothing, whoever set it off, except a nuke, an orbital strike or a collapse close by. Below 30% health you hear your heart,
  faster and louder towards the end, softer if it goes on. All of it follows the Sound effects volume.
- **Hits that push** (`src/fps/hitReact.ts`): walking monsters lean away from where the shot came from. A head shot snaps them back, a leg shot makes them
  stumble towards you, an arm shot turns them, a blast lifts them. How far depends on the share of health lost and their size (bosses only rock).
  Under steady fire they brace. Much damage in a short time makes them stagger and cry out, and you can hear where. Balloons, worms, dragons, the
  Chupacabra and the Armadillo keep their own movements.
- **Co-op**: danger and ears follow your own body, so a friend's fight or grenade doesn't touch yours. `Enemy.blow` notes the last hit on guests too.
- **Checks:** `npm run test:combatfeel` (logic and music, in node), `npm run test:combatfeel3d` (in the game), `tests/e2e_combat_feel_mp.py` (host and guest).

## Photoreal pass (t130, free CC0 assets from Poly Haven)
- **Sky:** a photographed partly cloudy sky (Poly Haven pure-sky HDRI) replaces the gradient dome. The environment light comes from the
  same sky, and the sun light sits where the photo's sun is (48° up, near-white midday light). War maps keep their smoky sky.
- **El Morro:** the walls use a scanned coral-stone fort wall with soft rain streaks and patches of ochre lime wash (was streaky
  procedural plaster). The Plaza de Armas walls are painted ochre plaster. The lawns are greened back up, because the 2017 aerial was flown
  right after Hurricane Maria. The HQ is a Spanish colonial guardhouse with a bell gable and the pads are plastered huts (was a cartoon keep).
- **Plants (El Morro, Isla de Cabras):** palms replace the cartoon broadleaf trees, and bushes and ferns are photo-scanned plants
  (calathea, two shrubs, a fern) with alpha-masked leaves and LODs.
- **Props:** supply and fuel caches and barriers use scanned wooden crates, ammo cans, steel drums, jerrycans and concrete barriers.
- **Infantry gun:** on foot, troops hold the scanned Poly Haven rifle (pistol for pistol troops).
- Sources and authors: `CREDITS_military.md` (t130). Converters: `art_src/tools/sky_t130.py`, `ph_flora_t130.mjs`, `ph_props_t130.mjs`.

## Anti-tiling for terrain and walls
Large tiled surfaces in first person (ground, fort walls, cliffs, deck floors, boundary walls, garitas) are sampled through
`src/fps/antiTile.ts`, so the same texture no longer repeats in a visible grid. The approach is inspired by Repetitionless and
MicroSplat. It needs no new art and no extra texture samplers (the fort shader is already at 15 of 16):
- **Cell variation:** a triangle (hex) cell grid lies over texture space. Each cell samples with its own random offset and
  ±10 % scale, and with random rotation for textures that have no direction (grass, sand, dirt, rock, earth, concrete). The
  three cells are blended with sharpened weights and a variance-preserving step (the texture's last mip is its mean), so the
  result keeps its contrast instead of going mushy.
- **Triplanar:** `ntTri()` projects from X, Y and Z, blends by the world normal and skips axes with under 3 % weight. It is
  used for steep ground and for the rock under the sea bastions, so cliffs and banks don't stretch.
- **Distance blend:** past about 45 m a sparser tap of the same texture fades in (up to 30 % at 90 m), so the grid stops
  reading at range.
- **Macro and micro noise:** `ntMacro()` is ALU-only value noise at 30, 9 and 2 m that varies brightness by about ±9 %.
- **Detail relief (high quality only):** the Lambert materials had no normal maps, so stone looked flat in low sun. Texture
  luminance now serves as height ("darker crevices lower"). `ntSlope(t)` takes two forward-difference taps at the dominant
  cell's varied UVs, as three's bump map does, so the relief is per pixel and matches the varied albedo. `NT_BUMP`, inserted
  after `normal_fragment_maps`, bends the lighting normal in world units, so the relief fades with distance by itself.
  `?bump=0` turns it off and `?bump=0.03` sets the strength in metres (default 0.018). Walls use the masonry tap, cliffs the
  triplanar rock, and floors and ground their dominant layers. Water and the painted map's lane edges stay flat.

**Quality** is one shared uniform, so changing it needs no shader recompile. It follows the first-person tier:
- high = 3 taps
- medium = 2 taps (the noise-indexed offset blend from Inigo Quilez's "texture repetition", technique 3)
- low = plain lookups and no macro noise (phones on low, and the automatic slow-frame downgrade)
- relief is on only at high, because it costs 2–3 extra taps per layer

Layers with no weight are not sampled. `?tile=0|1|2` pins the level for A/B comparisons, and
`node tests/shots_antitile.mjs` saves before and after shots to `screenshots/antitile/` and fails on shader compile errors.

**How to assign it:**
- **Main terrain:** `detailGround(mat, opts)` in `src/fps/groundTex.ts` already uses it for every splat layer (grass, sand,
  dirt and cobble planar; rock triplanar on slopes). Any Lambert terrain material passed through `detailGround` gets it,
  as in Possess's lidar ground, the skirt, Cabras and the TD floors.
- **Fort walls:** `fortMaterial()` in `src/fps/morro3d.ts` puts `NT_GLSL` before `WALL_GLSL`. `wallCol()` uses
  `ntTex(t, p, NT_UPRIGHT)`, which offsets and scales but doesn't rotate, so the masonry courses stay level. The cliff rock
  uses `ntTri`, and the floors use `NT_ORGANIC`. Brick paving stays a plain lookup, because shifting a brick bond per cell
  would ghost the joints.
- **Any other material with a tiled `map`:** use `antiTile(new THREE.MeshLambertMaterial({ map }), 'NT_STONES')`. It
  also works with Standard and Phong materials and chains onto an existing `onBeforeCompile`. The TD boundary walls and the
  garitas use it.
- **A hand-written shader:** add `NT_GLSL` to the fragment globals, then `Object.assign(shader.uniforms, ntUniforms())`.
  Call `ntBegin(worldPos)` once, then replace `texture2D(t, uv)` with one of:
  - `ntTex(t, uv, NT_ORGANIC | NT_STONES | NT_UPRIGHT)`
  - `ntTexG(t, uv, dFdx(uv), dFdy(uv), preset)`, with gradients taken outside branches
  - `ntTri(t, worldPos, worldNormal, metresPerTile, preset)`

  Add something like `'|nt'` to the material's `customProgramCacheKey`.
- Colliders, nav and map data are untouched: this only changes fragment colour.

## Controller
Plug in or pair any gamepad the browser supports (Xbox, PlayStation, Switch Pro, 8BitDo…) and press a button. The pad and the mouse/keyboard
can be used together: moving the mouse hides the pad cursor until the pad is touched again. A hint bar at the bottom shows
the buttons for whatever you are doing.

| | Battlefield (2D) | First person | Menus / HUD |
|---|---|---|---|
| Left stick | cursor (pans at the screen edge) | move (troops) | move focus |
| Right stick | pan the camera | look (slows a bit on a target) | |
| Ⓐ | click: select, place, collect, deploy | ability 1 / monster ability | press |
| Ⓧ | order selected troops (move / garrison), else **Upgrade** the selected tower or building | ability 2 | |
| Ⓑ | cancel placing / power, or deselect | exit first person | back / close |
| Ⓨ | Start wave / Call early | climb in / out of a vehicle | |
| LB / RB | previous / next tower card (crosses faction tabs) | | |
| LT / RT | zoom out / in around the cursor | scope (Marksman) / fire | |
| D-pad | ↑ Rage · ↓ cycle targeting · ←/→ game speed | abilities 3–6 | move focus |
| L3 / R3 | jump to the HQ / zoom out to the whole map | | |
| View / Back | **HUD focus mode**: every button (sell, branches, research, troops, powers…) with D-pad + Ⓐ | | leave HUD mode |
| Start / Menu | pause menu | pause | resume |

With a tower selected, Ⓧ jumps to its three upgrade paths: D-pad picks, Ⓐ buys, Ⓑ goes back. Picking a card, troop or power in HUD mode
drops you back on the map, ready to place. Code: `src/ui/Gamepad.ts` (polling, spatial menu navigation, hint bar), the 2D
handler in `src/main.ts`, the first-person handler in `src/fps/Possess.ts`. Test: `npm run test:pad` (a synthetic pad drives
the menu, building, upgrades, zoom, pause, early call, HUD mode and first person).

See `docs/DESIGN.md` for the architecture.

## Element combos (t103)
Some towers stamp an element status on what they hit; a second, different status on the same enemy triggers a combo.
Open **⚗ Element combos** on the main menu, or **⚗ ?** in a selected tower's panel, for the in-game guide (English + Spanish).

| Status | Towers (upgrade that unlocks it) |
|---|---|
| 💧 Soaked | Tidebreaker Destroyer |
| 🔥 Burning (damage over time) | Flame Melon Mortar; upgrades of the Arcane Scout, Solar Pea, Gatling Berry, Sunflower, Harbor Beacon |
| ❄ Chilled | Frost Oakshield Bastion; Shadow Scout (Frost Kunai) |
| ⚡ Shocked | Tesla Coil; upgrades of the Arcane Scout, Rail Lance, Harbor Beacon |

| Combo | Recipe | Effect |
|---|---|---|
| Conduct | 💧 + ⚡ | chain lightning to up to 4 enemies within 120 px (50% of the hit + 4 each) |
| Freeze | 💧 + ❄ | frozen solid 1.4 s (heavies ×0.6, bosses ×0.3), then 5 s immunity |
| Shatter | ❄ + heavy hit | +60% on that hit (+100% and the ice breaks if frozen). Heavy = explosive, rail, Marksman, tank, Snapjaw, obelisk |
| Steam | 🔥 + 💧 | fire goes out; 3 s of armor plating offline and +20% damage taken (+10% on bosses) |
| Wildfire | 🔥 + explosion | burn spreads to up to 5 enemies within 80 px |

🔥 and ❄ cancel each other out. All the tuning is in `src/systems/Elements.ts` (`ELEM_TUNE`).
The idea comes from **[Lightkeepers](https://github.com/vega-star/lightkeepers)** by vega-star (Apache-2.0), a tower-defense tech demo built around combining elements.
No code or art was taken from it; this is our own implementation.

## Tower fusion + predictive aiming (t104)
**Fusion.** Build two towers of the same type, finish the same upgrade path on both, and put them side by side (their footprints
touching, up to 40 px apart). Select either one: the panel shows **⚛ Fuse with neighbour** with the fee and the stat
changes, and a dashed gold line marks the partner. Fusing merges the partner into the selected tower and frees its spot.
- Fused tower: ×1.3 damage, +7% fire rate, +6% range, +1 pierce/chain, ×1.15 splash, ×1.6 HP, and every other stat at least
  as good (support auras, farm income ×1.8, slows capped at 75%). Visual level +1, model 15% bigger, gold glow.
- Overall about 2× one max tower (the pair's power in one spot). Fee: 40% of one tower's full price (e.g. a Dart Scout with one finished path ¢405). Sell value stays 70% of everything
  invested (both towers + fee).
- Look: gold aura with counter-rotating rings, orbiting sparks and a ★ medallion in 2D; gold halo rings, a light column and
  a ★ badge over the model in first person; the name gets "★ Fused".
- Same owner only (co-op), not path objects or single-use pods, a fused tower can't fuse again but may still finish its second path. Save/Continue and co-op
  sync keep the fused state. Data: `src/data/fusion.ts`; the validator checks that every fused tier is strictly stronger.

**Predictive aiming.** Towers with finite-speed projectiles now lead their target: `Enemy.predict(t)` walks the enemy
along its lane at its current speed (slow and surge timers included, stunned/blocked/leaping enemies stay put), and the
shot is aimed at the intercept point (4 time-of-flight iterations). Lobbed shots (Melon, Glue vial/canister) land on the
predicted point. Troop rifles lead too. Hitscan and beam weapons, boomerangs and fixed-lane guns are unchanged. In first
person, a shot with the crosshair on an enemy leads it; a free crosshair shot goes exactly where you aim.
Hit rate of the aimed (centre) shot in the `tests/aim_sim.py` sim: El Morro 90.9% → 94.4%, Isla de Cabras 83.1% → 90.5%.

## Tracks in sand and grass
- **What leaves them.** Tanks (treads), the buggy (tyres), troops and survivors (boots, bare feet for the monkeys) and the big ones of the hive: claws, the holes of pointed legs, the Worm King's furrow, the Leviathan's stomps. Small bugs, flyers and what floats leave nothing. They stay 40 to 110 s and fade slowly; a crater wipes them.
- **Where.** Grass, sand and bare earth (`src/data/trackGround.ts`, made from the map photos by `art_src/tools/track_ground.py`), and faintly a few steps onto the paving next to it.
- **Only to look at.** `src/game/tracks.ts` watches where everybody walks, on each screen by itself: nothing is sent, saved or asked by a rule. The map (`src/render/tracksFx.ts`) and first person (`src/fps/tracks3d.ts`) draw the same list with the same shapes (`src/render/trackArt.ts`, made in code, no download). For a new walker add a line to `UNIT` or `FOE`.
- **Cost.** At most 3,000 marks (1,000 on phones); one draw call in first person; on the map a budget by screen area that shrinks when the game slows down, never to none.
- Test: `npm run test:tracks`. Not tried on a real phone.

## How the Hive Gargoyle flies and falls (t267)
Drawings only; where it is and what it hits is decided in `Enemy.ts` (lanes) and `overrun/wasps.ts` (survival). `src/game/wings.ts` reads how it moves and says how it leans, pitches, beats and sweeps its wings back in a dive; the map (`Renderer.drawWing`) and first person (`src/fps/wings3d.ts`) ask the same code, so a guest sees what the host sees. Shot, burnt or shocked, it loses the wings of one side, spins to the ground and lies on its back for a few seconds; blown up or frozen, it breaks into pieces as before. Check: `npm run test:wings`.

## How the big bosses die (t282)
Drawings only: the boss is dead, paid for and out of the way the moment its health is gone. Seven of them go down their own way: the Bile Titan swells and bursts until only the hide is left, the Scarab Walker rolls onto its back and folds its legs, the Zeppelin is let go like a party balloon and flops down empty, the Sky Colossus breaks in two, the Dreadnought drops to its knees and falls on its face, the Weaver curls up like a dead spider, and the Leviathan loses one leg after another and crashes down (it crushes nobody). The Worm King, the dragons and the gargoyle have theirs elsewhere.
- `src/game/bossFall.ts` is the one place for it: `FALL` holds how long each moves and lies, its moments (dust, bile, fire, sounds) and `warp`, a function that bends the body. In Tower Defense a blimp that bursts only loses a layer, and that counts too.
- **Map**: 14 pictures in 6 headings per boss, made with the same function: `art_src/topdown/fallen.py` (`build`, `warp`, `shoot`, `pack`). After a change to a `warp`, do the last three again. They load when that boss first appears: 200 to 340 KB each, 260 to 430 KB more if you are zoomed in. `src/render/bossFallFx.ts` has what flies off.
- **First person**: `src/fps/bossFall3d.ts` bends the boss's own model with it, a few points each frame, so nothing is downloaded. `near` in `FALL` is for models built another way than the map's.
- Check: `npm run test:bossfall`.

## How the common bugs die (t292)
The same idea as the bosses', for six kinds that come by the hundred: the Scavenger goes head over heels and lies on its back, the Hunter rears and keels over on its side, the Charger ploughs into the dirt nose first, the Brood Sac bursts and caves in, the Ironback rolls onto its dome, the Shield Warden shorts out and cramps up. Drawings only: a bug is dead and paid for the moment its health is gone. Blown up or frozen it still breaks apart.
- `src/game/bugFall.ts`: `BUG_FALL` (how long, its moments, `warp`, the function that bends it) and `BUG_MAX`, how many may lie in one view (90 on the map, 22 in first person, 9 there on phones; past that they break apart as before).
- **Map**: 10 pictures in 6 headings each, made with the same function (`art_src/topdown/fallen.py`); 38 to 103 KB a bug, loaded when it first appears, 45 to 121 KB more if you are zoomed in.
- **First person**: `src/fps/bugFall3d.ts` bends the bug's own model once into ten shapes, a little each frame while the match runs; a falling bug is then one plain mesh between two of them. Nothing is downloaded. The hollow garrison on El Morro at night still breaks apart.
- Check: `npm run test:bugfall`.

- **t301**: the Mender Beetle (its glands burst and the wing cases drop), the Beekeeper (on his knees, then on his face; the tanks let go of their smoke), the Rift Lancer (one knee, then over beside his lance) and the Changa (on its back) fall too. In first person the Beekeeper and the Lancer keep the falls of `m2mRest.ts` and `rift3d.ts` near you. Each sheet is 50 to 120 KB.

## Headshots, lost limbs, crawlers (t293)
It matters where an enemy is hit. 17 kinds have a head, arms (the front limbs they attack with: claws, scythes, pincers, tusks) and legs to lose; balloons, flyers, dragons and worms have not.
- **Rules**: `src/game/limbs.ts`. `HURT` has every number, `BODY` says who has what and where. The head takes 1.6 times the harm (1.35 on a boss) and half the plating counts there; a shot there that kills bursts it. Hurt legs slow an enemy, a side that is gone costs more, and with both gone it crawls at 28% of its pace. An arm less makes its blows 35% weaker, both 70%. Bosses keep their legs and limp instead, and lose 20% and 40% of their blow with their arms. An energy shield covers all of it while it is up.
- Towers, troops and squadmates do not aim at a limb, but now and then a shot finds one, and explosions find legs (`leg`, `armed`, `skull`, `boomLeg`, `boomArm`). Raise those with care: crawlers stay in range for longer, so matches get easier fast.
- A Mender Beetle gives back one limb per pulse to somebody at full health. A monster that a person plays is slowed less and grows back what it lost after 8 seconds unhurt.
- Online the host decides; `Enemy.gone` (a few bits) goes along with every enemy and every death.
- **First person**: `src/fps/limbs3d.ts` marks each point of a model with the part it belongs to, by its own leg joints or by the lines in `BODY`; the shaders fold away what is gone and paint the stump, and the same triangles fly off. Nothing is downloaded.
- **Map**: `src/render/limbArt.ts` cuts the limbs out of the pictures while the game runs, shadows and the pictures of a fall too. It works out the joints from the same numbers as the art scripts (`art_src/topdown/foes.py`, `human.py`, `troops.py`): change a pose there and change it here as well.
- A new ground enemy: an entry in `BODY`, one in `PLANS` in limbArt.ts, and its blood in `GORE`.
- Check: `npm run test:bodydamage`.

## Early Brood, income from early attacks in 1v1 Versus (t283)
Every attack the invader sends also raises their Threat Energy income for the rest of the match: by 0.0012 a second for each point it cost at the start, less by the second, nothing when the time is up, and never more than 0.6 in all (`BROOD` in `src/net/Versus.ts`). Each card says what it would add right now. Somebody who attacks all match long can send about a quarter more than before (8 minutes), somebody who waits gets little; Hive Supply still grows the hive much faster, but hurts nobody, and barriers and paths add nothing. The defender sees the invader's gain on their name and is paid for what they shoot, as always. Only the host counts. Check: `npm run test:versus`.

## Pick a bonus (t268)
In Tower Defense, alone or in co-op, every fifth cleared wave puts three small bonuses on the table: one for the towers, one for the troops and the HQ, one for money. Whatever you take lasts for the rest of the match. Nothing waits for it, and a pick you put off stays there. In co-op the team shares it and the first to choose decides. Numbers and texts: `PICK` and `PICKS` in `src/systems/Picks.ts`; cards: `src/ui/PickBonus.ts`. Saved with the match (`pb`). Not in Versus or survival. Check: `npm run test:picks`.

## The Hive Leviathan and its feet, and towers without a limit (t258)
- **The giant.** 35 m tall, slow (1 m/s on the lanes, 2 to 3 in survival), over walls and water. Whatever is under the tip of a leg when it comes down is gone for good, nothing paid back: troops, survivors, vehicles, towers, barriers, base buildings (not the HQ), rocks; walls break. Under its belly nothing happens. Flyers and garrisoned troops are safe.
- **You can see it coming.** A mark on the ground, on the map and in first person, fills up until the foot lands (`Leviathans.marks`). AI squadmates and your autopilot step off it.
- **One gait for everything.** `src/game/leviathan.ts` (`feet`) knows where the six feet are after `Enemy.walked` metres; the first person model (`walk3d.ts`) and the map sheet (`tread` in `art_src/topdown/foes.py`) use the same places and phases. Change one, change all three. The host sends `walked` with its row.
- **When.** The last wave of every difficulty (40 % of its health on the 40 waves of Easy, 60 % on Medium: `leviK`), the last minute of a timed match, from round 12 of Hive Rounds every fourth, after ten minutes without a limit and then every five, the last round of Last Signal (it need not die there). The hour of the day never moves it. And once a match when the turrets reach `Leviathans.crowd`: 40 and one more for every 2,500 m2 of dry land (51 on Isla de Cabras, 73 on El Morro).
- **Towers.** No distance limit any more: survivors build anywhere on the map from the tactical view, 120 m ahead in first person. The only number is `TOWER_MAX` (1,200), where a match would become too heavy. A step with 500 towers takes about 3 ms (it took 21), 1,200 about 5: `Proximity` looks through columns, `pickTarget` makes one pass, guests get only the towers that changed, and first person draws the nearest 200 to 600.
- Tests: `npm run test:leviathan`, `npm run test:towers`. Not tried on a real phone.

## Skyranger Gunship (t257): a troop that flies
The gunship is no longer a tower. In Tower Defense (alone or together) it is in the troop bar: 900 credits, three ranks, orders like any squad (move, points in a
row, patrol, Hold, Auto Army, first person). `flies: true` in `src/data/units.ts` is what makes an aircraft: straight over water, walls, towers and the HQ
(`Unit.fly`, `Game.inAir`), nothing on the ground blocks, bites or steps on it; shots, acid and webs reach it, and it can't hold a road. It comes in over the edge
of the map, not in a pod. It hunts within `FLIGHT.hunt` of its post. Survival has vehicles of its own on the map, so it is not offered there.
- Pictures: `art_src/topdown/vehicles.py` `heli` (map sheets `heli_0..2`); cards `skyranger_*.webp`; first person `public/assets/military/skyranger_*.glb`, baked
  from the same model (the old plain helicopter stands in where a browser can't open AVIF). Haze grey, white and red bands, one chevron per rank.
- A save from when it was a tower brings it back as a troop at the same spot; its best upgrades decide the rank. Test: `npm run test:skyranger`.

## Upgrade paths, hidden fusions, neighbour effects
**Paths.** Every tower (farms, cover, support and the two road objects too) has three paths of three upgrades. One path can go to its
end, a second one up to its 2nd upgrade, the third stays shut: six finished builds per tower, five upgrades at most. The last step of a path
changes how the tower plays and gives it its name, a coloured ground ring and an emblem; stars at its feet show the steps in the colours of
their paths. Oakshields and Burst Berries are upgraded by clicking them on the road (map view only).
- Content: `src/data/upgrades/*.ts`, in a one-line notation (`c: 'damage*1.5 pierce+2 hot=1'`). System and rule: `src/data/paths.ts`.
  What a step adds to a hit (marks, stuns, sparks, finishing blows): `src/game/pathFx.ts`. Panel: `src/ui/upgradePanel.ts`.
- `npm run validate` checks every step from every build the rule allows (no stat down, power up, looks up), unique names, fused builds.
- `Tower.tier` (0 to 2) only picks the model: 1 from the first step, 2 with a finished path. AI squadmates follow `planNext`.
- Old saves and rooms: tier 2 comes back as two steps, the last tier as that path finished (branch B = path 2).
- The full list with prices: `npx tsx scripts/upgrades-md.ts > upgrades.md`. Test: `npm run test:paths`.

**Hidden fusions.** Two different towers of the same owner, side by side, each with any path finished, can react into a tower that is never sold
in the shop. The panel shows **⚛ Fuse with … → ???** (and a violet link line) until you have made it once on this browser
(`localStorage` `bof.recipes`); after that it shows the name. The ⚗ guide has an almanac with hints and discovered entries.

| Recipe | Result |
|---|---|
| Tesla Coil + Frost Oakshield Bastion | **Storm Core**: chain lightning ×1.35 dmg, +3 jumps, alternating ⚡ Shock / ❄ Chill, slow, keeps the Bastion cover aura |
| Flame Melon Mortar + Dart Scout or Solar Pea Fusion | **Inferno Battery**: 3-melon burning volleys, +35% rate (Burning + explosion → Wildfire) |
| Firebase Bunker + Sunflower | **Elite Barracks**: +2 garrison slots, ×1.4 aura HP, troops take −80% damage, plus a sun aura |

Cost: both towers + a fee of 30% of their average full price; sell value 70% of everything. Recipe towers can't upgrade or
fuse again. Data: `src/data/recipes.ts`; the validator checks they stay hidden and beat every parent (incl. branches) by >10%.

**Neighbour effects.** A combat tower right next to (bases within 70 px) an ❄ ice tower adds Chilled (1 s) on every 3rd hit,
next to a 🔥 fire tower adds Burning, and next to a support tower gets +6% attack speed (its own stack). Only the nearest
elemental neighbour counts, never its own element. This feeds the normal element system, so neighbours can set up combos
(a Soaking Glue Slinger beside a Frost Bastion freezes enemies). Faint animated link lines show the links (brighter when
selected), and the tower panel lists "Neighbour effects". Tuning: `PROX` in `src/systems/Proximity.ts`.

## Bulwark Battle Tank: ten looks

The tank tower changes with every upgrade: one look as built and three on each path (Siege Gun orange, Hunter Killer mint, Rolling Bunker blue).
`artLook()` in `src/data/paths.ts` picks look 0..9; map pictures are `public/assets/v3/bulwark_N.webp` (drawn by `Renderer.bulwark`), first-person
models `public/assets/glb/bulwark_N.glb` (`src/fps/bulwark3d.ts`: hull, turret, sliding gun, roof gunner). Both come from the same Blender scripts in
`art_src/glb_bulwark` (`render.py`, `post.py`, `bake.py`, `pack.mjs`). The Scorpion troop keeps its own older pictures. Test: `npm run test:tank`.

## Capa 4: targeting, Overload Core, Rage, crit, knockback (t106)

- **Targeting** (tower panel, or T to cycle): ⏩ First · ⏪ Last · 💪 Strongest · 🎯 Weakest · 📍 Closest · 🏰 Closest to Exit. Each has a tooltip and a tip line. Works with fusions, recipes, predictive aiming and first person.
- **⚙ Overload Core** (powers bar): +5% damage for all towers per level for the match. Price 500 → 800 → 1280… (×1.6), max level 12. The top bar shows the level.
- **🔥 Rage** (button or **X**): all towers fire 50% faster for 9 s, then a 30 s cooldown. Shared by the team in co-op.
- **Crit:** 10% at the start, rising 0.4% per wave to 33%. Crits deal ×2.5 and show ✦ popups. The top bar shows the current %.
- **Knockback:** Flame Melon Mortar and Battle Tank push enemies back along their road. Bosses resist, and repeated pushes weaken (no stun-lock).
- **Bullet knockback in PvP (t248):** in survival, a monster another person plays takes 40% of a bullet's shove, and shots never slide it faster than it walks. AI monsters and the horde take the full shove (`PVP_PUSH` in `src/entities/Enemy.ts`, test: `node --import tsx tests/pvp_push.ts`).
- **Sell:** always 70% of everything invested (upgrades, branch, fusion and recipe fees). The button shows both numbers.

## Death effects (t107)

Enemies break apart when they die:
- Bugs split into pieces of their art, and the body tips over in the direction of the hit.
- Balloons pop into rubber shreds, and every layer pop throws a few.
- Explosions throw more pieces and leave a scorch mark. Fire leaves charred pieces and embers, ice and SHATTER throw ice shards, and shock throws sparks.
- Bosses get a bigger burst with a short slow motion.

In first person, the enemy's 3D model breaks into 2–4 parts that bounce on the ground. Everything is pooled and capped (lower on phones), co-op clients see the same effects, and `tests/perf_t107.py` measures FPS before and after.

## Art (v3)
All sprites are one painterly, realistic 3/4-view set (`public/assets/v3`, WebP, ~1.2 MB). Each tower and troop tier has its own sprite, and every tier is
visibly more advanced. Turrets use a separate rotating head with barrel recoil, and units, bugs and bloons are animated with walk/scuttle/bob motion and painted pop/death/muzzle FX.
The pipeline is in `art_src/tools` (cutout → split → WebP + `src/render/art.manifest.json`). The large raw sheets and cutouts are git-ignored.

![art sheet](docs/media/art_sheet.jpg)
![before/after](docs/media/before_after.jpg)

## Cover, crowds and walls (t137)
- **Walls stop shots.** In first person the static world (fort, walls, buildings, terrain, cemetery, city wall: ~250k
  triangles) gets a bounding-volume hierarchy from [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)
  (MIT, Garrett Johnson). Meshes are indexed a few per frame so entering first person doesn't hitch. A bug behind a wall
  can't be picked by the crosshair, the sim's forgiving hitscan stops at the first wall, misses leave bullet holes on the
  wall itself, and the build ghost stops at walls. Test: `npm run test:los`.
- **Packs flank.** Hunting bugs each keep their own approach slot, a bend of up to ~50° off the straight line within ~3–45 m
  of their prey. A pack fans out and comes at you from several sides instead of queueing single file. This is
  Reynolds-style steering, written natively.
- **Bugs path around things.** A 2 m flow field is flooded from every survivor ~3×/s (a multi-source BFS, under a
  millisecond on El Morro). A bug whose straight line is blocked by water, a building or a closed gate follows it around.
- **The city wall is solid.** First person walks the lane at the wall's foot (it used to float on the smeared lidar ramp)
  and can't walk up through the wall. Test: `npm run test:hunt`.

three-pathfinding (MIT) was looked at and not used: it needs a hand-authored navmesh. recast-navigation builds one
(t141 below).

## Ambient occlusion (t138)
On the high quality tier (desktop), [n8ao](https://github.com/N8python/n8ao) (CC0, N8python) replaces the world render
pass. It adds contact shadows where walls meet the deck and inside embrasures, arcades and recesses. It runs at half
resolution with depth-aware upsampling and keeps MSAA on the scene. The viewmodel stays un-occluded. `?ao=0` turns it
off for A/B. Slow frames drop it together with bloom. n8ao's bundle also imports the pmndrs `postprocessing` library
for a pass we don't use, so vite aliases it to a stub (src/vendor/postprocessing-stub.ts). Test: `npm run test:ao`.

## Film look in first person (AAA lighting pass)
`src/fps/grade.ts` gives first person a graded, film-style image. Possess.ts only installs it after the world is built and swaps the
final post pass.
- **Colour grade (high + medium):** three's `CustomToneMapping` is ACES filmic plus a split tone (cool shadows, warm highlights), a mild
  filmic S-curve and saturation, tuned for each lighting mode: day, dusk (Breakwater/Hive rounds on Isla de Cabras), night (Hive Rounds on
  El Morro) and war. On medium the materials apply it as they draw, with no extra pass. On high the final pass applies it once.
- **Aerial perspective (high + medium):** the fog keeps its tuned distances, but its colour leans warm toward the sun and cool away from it.
  It is denser low down and thinner up high. Real-scale maps (El Morro, Isla de Cabras) add a faint long-range haze, so the far fort, the
  city and the sea horizon read with depth. It works by patching three's fog shader chunks, which also covers the ocean and spray shaders.
- **Lens (high):** a vignette, film grain (which also dithers sky banding) and chromatic aberration that only appears toward the screen
  edges, so the crosshair stays sharp. All of it runs in the one final pass that already did tone mapping and sRGB, replacing `OutputPass`,
  so it adds no pass. Medium gets a CSS vignette instead (composited, no GPU pass). Low gets none of this: plain ACES and stock fog.
- Slow frames: dropping post on high moves the grade into the materials and the vignette to CSS. Dropping to low restores plain ACES.
- The chunk patches are global to three.js, so they are restored when first person exits.
- Toggles: `?grade=0` (all off, the old look), `?lens=0` (no vignette, grain or CA), `?aerial=0` (stock fog).
  Test and A/B shots: `node tests/shots_look.mjs [--quick]` (images in `screenshots/look/`).

## El Morro's front gate and its bridge

- **The gate.** The plain arch on the land front is now the real classical gate (`src/fps/morroGate.ts`): two pairs of Tuscan columns on pedestals, a flat arch, an entablature with rosettes, triglyphs and dentils, a pediment, and the crowned coat of arms in white stone. Modelled after photos of the place; the photos are not shipped, geometry and stone shader are original.
- **The bridge.** A level stone bridge on seven round arches crosses the dry moat from the esplanade to the gate: thick parapets you can hop over, worn grey slabs over old brick, drains, iron grilles. Two outer arches are open to the south moat. Steps lead up to the lawn on the right, which a dark wall holds up beside the gate.
- **The tunnel** behind the gate is vaulted all the way. The deck carries on over it (`PASSAGES.roof`), above the Sally Port barricade, which only stops whoever is down in the tunnel (`overRoof` in `src/data/terrain.ts`).
- **Two heights.** `gateHeights` sets `f.h` (walking, navmesh, bots) to the deck and `f.vis` (drawn) to the moat's floor under the arches. There is no walking under the bridge, so every arch has a grille or a wall where the height field stops you: no invisible walls.
- **Lanterns.** Nine iron lanterns (`gateLamps`) come on at night: both ends of the bridge, the steps, the gate's mouth and its vault. They join `NightGlow`, and what each one lights is the gate's own triangles on the side that faces it, so the light wraps round the columns without real lights.
- **Stone.** `masonrySkin(..., { own })` puts another stone on the fort walls' lighting. All of the gate's stones share one program (`gateStone`: joints, ochre, black algae and lime per material).
- **Test.** `npm run test:reach`, `test:morro`, `test:nav`.

## Fort and island floors restored (t172)

- **Bug fixed.** Since 2026-12-20 the El Morro fort mesh and the Isla de Cabras mesh were drawn with the plain ground shader. A later change to `detailGround` (`src/fps/groundTex.ts`) moved the line that `fortMaterial` (`src/fps/morro3d.ts`) searched for, so its shading was silently never injected. The gun decks read as blurry sand with dark aerial-photo smudges, and the walls, plaza and Cabras floors lost their materials.
- **Fix.** `detailGround` now ends with a fixed `//#gdet_end` marker on its own line, and `fortMaterial` inserts its block there. If the marker ever goes missing, it logs a `fort shader:` warning.
- **Back on screen.** Worn red brick and lime-concrete gun decks, red earth in the Plaza de Armas, masonry and rock on the walls and cliffs, and the Cabras sand, riprap, asphalt, stone and brick floors.
- **Test.** `npm run test:fortshader` (`tests/e2e_fortshader.mjs`) checks both maps: the shader compiles and links with the wall + floor code, stays at 16 samplers or fewer, and logs no fallback warnings.
- **Smooth floor borders on Isla de Cabras.** The floor class per vertex used to be interpolated as a number. Between asphalt (5) and nothing (0) it passed through riprap, sand and deck, which drew thin wrong-material bands and stair-steps along road edges. Now each class (deck, sand, riprap, asphalt, worn stone, brick) has its own blurred mask (attributes `aM1` / `aM2`, built in `fortMesh`). The shader thresholds them: paved floors get a crisp, curved kerb-like edge, and sand and riprap get a soft, frayed one.
- **Turf and earth reach the kerb (medium / high).** The land layer in `src/fps/groundTex.ts` skips grey parts of the aerial photo as paving. The photo's blurred road outline is wider than the asphalt mask, which left a smooth, untextured strip along the road. `gdEdge` (set in `richMasks`, `src/fps/morro3d.ts`) turns that rule off on the verge of asphalt, worn stone and brick.
- **No grass blades on paved floors.** The 3D grass (`meadow` in `src/fps/Coastal.ts`) skips the fine grid's floor classes: Cabras deck, sand, riprap, asphalt, stone and brick, and El Morro's earth and gun decks.

## Deploy curtain and a clean horizon (t171)

- **Deploy curtain.** Entering first person shows a dark title card ("Deploying · El Morro", the squad name, a progress bar). It covers the HUD, the minimap and the touch controls. It lifts with a blur fade once the real weapon model and the fort / island set are in, so you never see the placeholder box gun or untextured walls. The weapon raises into view as it lifts. It never blocks input (`pointer-events: none`) and gives up after 9 s on slow devices. Code: `hud()` in `src/fps/Possess.ts`, styles `.ps-curtain` in `src/fps/possess.css`.
- **No cyan line across the horizon.** The range ring of the possessed unit is only drawn for short ranges (under 15 m). A wider ring floated at the player's ground height over the lower terrain and the sea, and read as a thin cyan line cutting across the fort walls.

## Debris physics, pack steering, fort navmesh (t139–t141)
- **Debris physics (t139, Jolt since t146).** [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (MIT) breaks dead
  bugs into rigid bodies that tumble down the fort's stairs and bounce off its walls. The static world (the same meshes
  the line-of-sight index uses) is built into mesh colliders a few per frame, written straight into Jolt's memory. It is
  cosmetic and local: the 2D sim and co-op never see it. Jolt's ~2 MB wasm (~0.75 MB gzipped) loads lazily as its own
  file, only on desktop medium/high quality. `?phys=0` turns it off. (t139 used Rapier; Jolt is about half the download.)
  Test: `npm run test:phys`.
- **Vehicle suspension (t147).** Parked and driven Raider Buggies and Scorpions ride a spring-damper suspension: every
  wheel (five road wheels per track on the Scorpion) casts a Jolt ray onto the world colliders, so the body pitches up
  the ramps, rolls across cambers, squats when it pulls away, dives when it brakes and leans out of turns. The driver's
  camera rides the body. Cosmetic and local, like the debris; without Jolt (phones, low quality, `?phys=0`) the wheels
  read the terrain height instead. Code: `src/fps/suspension.ts`. Test: `npm run test:susp`.
- **yuka pack steering (t140).** Each hunting bug is a [yuka](https://github.com/Mugen87/yuka) (MIT, Mugen87) Vehicle,
  steered host-side by three blended behaviours. Pursuit aims where the survivor is going, so a sprinting player gets cut
  off. Separation and a little alignment spread the pack. yuka only proposes the heading: the flanking slot bends it,
  routes override it, and the sim still does the walkable checks (src/overrun/pack.ts).
- **El Morro navmesh (t141).** [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (MIT, Isaac
  Mason) builds a navmesh from the carved fort heights in a Web Worker, in about half a second, once the first-person
  fort is ready. Bugs used to walk the straight 2D line and so slid up 20 m bastion walls. Now they take the real routes:
  ramps, stairs, the sally port. A route is followed only if it actually reaches the prey; otherwise the old
  climb-anything chase applies, so nobody can hide out of reach. The navmesh is built by whoever hosts in first person
  on El Morro. Test: `npm run test:nav`.

## Phone and controller actions in first person (t142)
On a phone, every first-person action the keyboard has now has an on-screen button. A button appears only when its
action applies:
- **🏃 Sprint** (Shift) is a toggle. It runs while you move and ends when you let go of the stick. Pushing the stick all
  the way forward also sprints.
- **🎯 Aim** (right-click) raises the sights, or the scope on a sniper tower.
- **USE** (F) appears next to a parked vehicle (🚙 Enter / 🚶 Exit) or at a Hive Rounds station (🛒 buy).
- **🛠 Build** (B) opens the tower bar. The bar turns into a compact strip under the top HUD, and FIRE turns into
  BUILD.

With a controller, the same actions map to L3 sprint, LT aim, Ⓨ use / vehicle / buy, and BACK build. The vehicle prompt
now shows Ⓨ instead of F once a pad is in use. Test: `npm run test:touch` (Pixel 7 landscape: every button, plus a check
that no control covers another).

## Survival events in timed Overrun (t143)
Before this, timed Overrun ramped up in a straight line until the clock ran out. It now has a rhythm (src/overrun/data.ts `SURV`):
- **📦 Supply drops** start about 45 s in and come every 70 s after that. A crate lands 18–40 m from a survivor, under a
  40 m light beam, with four bugs already on it. Walk up and press F / Ⓨ / USE to get a full heal, +100 ★ and one boon:
  Fury (double damage, 30 s), an airstrike on the crate, a team heal, or a free Auto MG. A crate nobody opens within
  45 s is taken by the hive.
- **⚠ Hive surges** come every ~2 minutes, with a warning first. For 24 s bugs spawn twice as fast and more of them are
  on the field at once. Every survivor gets +150 ★ for holding one. The last minute is one long Final Surge. Since t256 the match ends at a landing spot, see below.
- **🪲 Hive Brutes** lead the second surge onward and the Final Surge. A Brute is a charger, or an ironback late in the
  match, with ×7 HP, ×1.7 size and a harder bite. It has its own health bar and pays a 400 ★ bounty.

The HUD shows a surge / drop chip with the crate's distance and time left, banners, a minimap marker, and the end screen
counts surges held and drops opened. Hive Rounds is unchanged. Test: `npm run test:survival`.

## Pad buildings and tier accents in first person (t169)

- **Pad buildings**: Supply Pad, Reactor and Barracks are now drawn in first person for every built pad. They used to be a single generic hut drawn once when you possessed. The model follows the building as it changes:
  - **Construction** grows out of the pad as construction progresses.
  - **Upgrades** swap the model when one finishes (tiers 0 → 1 → 2), with more hardware each tier. Tier 1 is trimmed in cyan, tier 2 in gold.
  - **Demolished** or destroyed buildings leave the pad empty.
- **Placement**: the footprint stays inside the 3.4 m pad collider, and each building sits on the first-person ground (`standH`). On slopes (some El Morro pads), a concrete foundation runs down to the lowest corner, so nothing floats or hangs over a drop.
- **Building models**: procedural ones live in `buildingMesh3d()` in `src/fps/towers3d.ts`. `BUILDING_GLB` in `src/fps/glbModels.ts` maps each building to a GLB (`bldg_reactor_trellis`, `bldg_supply_trellis`, `bldg_barracks_trellis`).
- **Automatic GLB swap**: commit `public/assets/glb/<name>.glb` and the next build uses it. Vite lists the folder at build time (`__GLB_FILES__`), so a missing GLB is never requested. The same applies to `TOWER_GLB_NEXT` for the coming TRELLIS.2 towers: `tower_tesla_coil_trellis`, `tower_flame_melon_mortar_trellis`, `tower_unsc_firebase_trellis` and `tower_unsc_depot_trellis`.
- **Tier accents** (`src/fps/tierFx.ts`): one base model per id (GLB or procedural) plus procedural accents that grow with the tier. They are sized from the model's bounds, so they fit a GLB as well as the fallback.

  | Model | Tier 1 | Tier 2 |
  |---|---|---|
  | Arcane Obelisk | floating crystal | + four orbiting shards |
  | Tesla Coil | charged ring + arcs | + a counter-rotating gold ring, more arcs |
  | Flame Melon Mortar | iron hoop + ember glow | + a second hoop, rising embers |
  | Firebase | mast with a blinking light | + a scanning turret dome, faint shield |
  | Supply Depot (tower) | rotating beacon | + radar dish |
  | Reactor | breathing core (from tier 0) + a containment ring | 3 rings, gold core |
  | Supply Pad | beacon | + the freight lift riding up and down |
  | Barracks | mast light | + a sweeping floodlight |

  All accents freeze while the game is paused.
- **Adding accents for a new id**: add one entry to `FX` in `tierFx.ts`.
- **Materials**: large grey hulls on pads and UNSC bunkers use concrete or matte paint instead of polished metal, which read near-black on both maps.
- **Test**: `npm run build && node tests/e2e_pads3d.mjs [--map morro|tropical]`. Screenshots go to `screenshots/pads3d/`.

## Free 2D → 3D (t169)

Two routes, both free:

- **TRELLIS.2** (Microsoft, MIT): `scripts/trellis2-generate.py` + `scripts/trellis2-optimize.mjs`. It gives the best shapes, but runs on a free Hugging Face Space whose anonymous GPU quota runs out. A free Hugging Face account token in `HF_TOKEN` raises the quota.
- **`scripts/sprite-to-3d.py`**: needs no GPU, no AI model and no account. It runs offline on Pillow, NumPy and SciPy, so it always works.
  - `--mode lathe` revolves each row of the sprite's silhouette into a ring and projects the sprite onto it front and back. It suits round things: tesla coil, reactor, obelisk, barrels, potted plants.
  - `--mode inflate` puffs the silhouette up like a balloon, with the sprite on both faces. It suits irregular or flat shapes: mortar plant, signs, banners, pickups.
  - Output is a single GLB with its base on y=0, front facing +X, sized by `--height` in metres, with a JPEG texture. Typically it's 6–10k triangles and 100–350 KB.
  - The result is derived only from the sprite, so it carries the sprite's licence (our own art stays ours).

  ```
  python3 scripts/sprite-to-3d.py public/assets/v3/tesla_coil_2.webp public/assets/glb/tower_tesla_coil_trellis.glb --mode lathe --height 3.4
  ```

  Thin details such as antennas and arcs come out thicker, and hidden sides are guessed. For hero towers, prefer TRELLIS.2 when it's available; this is the always-available fallback.

## Map data credits (t123)
El Morro and Isla de Cabras use real open data: lane routes, the placement grid, first-person building volumes and the
Old San Juan backdrop come from **© OpenStreetMap contributors** (ODbL 1.0, https://www.openstreetmap.org/copyright).
The aerial imagery is NOAA NGS Emergency Response Imagery (public domain) and the terrain is the USGS 3DEP 1 m lidar
DEM (public domain). Full asset credits: CREDITS_military.md. To regenerate the OSM-derived data, see tools/osm/README.md.

## Library credits (t135)
First-person AI (Part 1) uses **recast-navigation-js** (MIT, Isaac Mason, https://github.com/isaac-mason/recast-navigation-js,
based on Recast Navigation by Mikko Mononen, zlib) to build a navmesh per map, and **Yuka** (MIT, Mugen87,
https://github.com/Mugen87/yuka) for steering (path following, offset pursuit, separation). Both load lazily with the
first-person view only. The navmesh is built from the walkable ground plus the static solids first person draws
(rocks, HQ / pads, parked vehicles, © OpenStreetMap contributors building footprints).
Part 2 (cosmetic physics and effects): first-person death chunks and debris run on **Jolt** (see the debris section
above; it replaced the earlier Rapier ragdolls, and vehicle lean is the Jolt-raycast suspension), and **Matter.js** (MIT, Liam Brummitt, https://brm.io/matter-js/) for 2D pop
shards that bounce off rocks, walls and buildings. All of it is visual only: lanes, placement and balance are unchanged.

First-person trees (t141): on El Morro and Isla de Cabras the palms and trees are grown by code from a seed
(`src/fps/proctree.ts`): trunk, branches, twigs and leaf cards, or a curved ringed trunk with arching fronds for palms.
The branching approach follows **ez-tree** (MIT, Daniel Greenheck, https://github.com/dgreenheck/ez-tree), rewritten
in compact TypeScript; ez-tree itself and its textures are not bundled. Leaf, frond, needle and palm-bark textures are
drawn at runtime on a canvas (original, CC0); broadleaf bark is the existing Poly Haven "Bark Brown 01" (CC0).

## Heavy weapons when you aim them
When you fire a weapon yourself (first person or possession), heavy calibres hit like they should. The profiles are in
`MANUAL_KIT` in `src/game/Game.ts`; the automatic tower-defense balance is unchanged.
- **Tank (Bulwark Scorpion):** ×2.6 per shell, armour-piercing, and a blast of at least 72 px that hurts the whole pack.
  The shell detonates where it lands (the bug, the crosshair's wall or max range) instead of flying on. In Survival the
  tank's class multiplier went from 0.45 to 0.7, so a shell now does ~46 to every bug in the blast (rifle ~1.5, vehicle MG ~2.4).
- **Vehicle and mounted MGs** (Raider Buggy, Autoturret, Flak, gunship chin gun): ×1.5–1.6 per round; the buggy's
  heavy MG is armour-piercing.
- **Marksman:** ×1.9 per round and +2 pierce on the Marksman Scout tower. The Breakwater Marksman rack gun passes through
  3 bugs, and the heavy DMR through 2.
- Player-aimed shells now fly straight at the bug under the crosshair. Before, they led the target along the lane path,
  which threw them sideways at bugs that roam off the lanes in Survival.
- Test: `node --import tsx tests/manual_weapons.ts`.

## Every troop in every mode
Tower Defense, co-op and Versus had every troop already; now survival (timed, unlimited, Hive Rounds and Breakwater) has every troop on foot too, played by you, by friends and by AI squadmates. Vehicles stay out of the class list, because survival has its own parked on the map. Numbers: `OV_UNITS`, `HELPER`, `OV_REACH` in `src/overrun/data.ts`, `FP_DMG` in `Game.ts`, `HAMMER` in `src/systems/Melee.ts`, `DART` in `src/data/arms.ts`. Test: `npm run test:troops`.

- **Paladin Captain:** warhammer and round shield. Blows come at 0.8 x the Knight's pace; each also hurts and shoves what stands within 1.7 m of its victim, and the overhead ends in a ground slam (3.6 m). About 15% more damage to a boss than the Knight, who fells small bugs faster. In Tower Defense a possessed paladin swings the hammer of its tier, with that tier's splash.
- **Frontier Ranger:** longbow, held to draw, let go to shoot. **Musketeer** (the Line Watch's third tier): one heavy ball, the ramrod, and C for the bayonet. **Monkey Soldier:** thrown darts, the quickest on foot. None of them has a magazine, so Fast Hands speeds up their hands and Extended Mag sends a shot through one more bug.
- **Sprout Farmhand:** it has no weapon and nothing can hurt it, so it is not a class. One follows the team and mends the towers around it.
- **Breakwater:** rifle troops take their gun from the racks; Knight, Paladin, Ranger, Musketeer and Monkey Soldier keep their own weapon.
- The hive's side has no troops, by design.

## Going down, reviving and turning (survival)
Applies to timed Overrun and Hive Rounds, alone with AI squadmates or online. Breakwater is a solo mission and is unchanged.

- **First fall:** you stay on the ground and watch your allies over their shoulder (A / D or click, LB / RB, or ‹ › on touch
  to switch) until one of them revives you or they all fall. There is no bleed-out timer.
- **Reviving:** stand within 2.8 m and press F (Ⓨ, or the Revive button on touch), then stay close for 3.5 s. The fallen
  player gets up with half health and the reviver earns 100 ★. Walking away cancels it.
- **Second fall:** you pick what to rise as: Scavenger, Hunter, Charger, Brood Sac, Beekeeper, or a boss (Bile Titan, Heavy
  Scarab Walker, Zombie Dreadnought, Zeppelin), see *Playable monsters* below. Bosses take 6 s to rise (30 s after a boss of yours was killed) and two people can be bosses at a time (see *Boss places*).
- **AI squadmates** (`src/overrun/bots.ts`) play by the player's rules: they aim with a reaction time and can miss, reload,
  walk the ramps, revive, open supply drops, and spend their own ★ on perks, stations, gates, towers and tower tiers.
- Online, a player whose device freezes while its 3D view loads is no longer dropped from the match (`Net.busy`).
- Numbers: `DOWN`, `BOSS_ABIL`, `OV_MONSTERS` in `src/overrun/data.ts`, `BOT` in `bots.ts`. Test: `npm run test:revive`.

## Survival perks, weapon mods and combat feedback
The first-person survival modes (timed Overrun, Breakwater rounds and night Hive Rounds) have a perk shop
(`src/fps/perks.ts`). Perks are paid for in match points:

| Perk | Effect | Price |
|---|---|---|
| ✋ Fast Hands | reload 45% faster | 450 ★ |
| 🎯 Hollow Point | +25% damage, armour-piercing, +10% crit chance | 800 ★ |
| 🧰 Extended Mag | +60% magazine | 400 ★ |
| 🛡 Juggernaut Plate | +50% max health | 900 ★ |
| 👟 Sprint Boost | +20% move speed | 500 ★ |
| 🔥 Incendiary / ❄ Cryo Rounds | burn for 3 s, or −35% speed for 2 s; you can own one of the two | 650 ★ |

Hive Rounds prices are ×3, because every hit pays points there.

**Where you can buy:** in Hive Rounds, during the breather or at a station; in Breakwater, between waves or at a rifle
rack; in timed Overrun, whenever no bug is within 15 m.

**Controls:**
- Keyboard: V opens the shop, 1–7 buys.
- Gamepad: LB opens the shop, D-pad picks, Ⓐ buys, Ⓑ closes.
- Phone: the 🧪 button.

**Magazines:** survivors on foot now have a magazine (30 rounds for the rifleman, 40 for the shock trooper, 60 for the
Aegis beam; per-rifle sizes in Breakwater). Reload with R, gamepad RB or the phone's ↻ button. An empty magazine
reloads on its own.

**Combat feedback:**
- A hitmarker on the reticle: white on a hit, red on a crit or a kill.
- Damage numbers rising from the bug.
- Procedural Web Audio cues for crit, buy, refusal, reload and dry fire. They play through the game's master gain, so
  the volume and mute setting applies.

Test: `npm run build && npm run test:perks`.

## More survival towers (t174)
The survivor build menu (`OV_SHOP` in src/overrun/data.ts) grows from 7 to 16 base-tier towers, and you can hold 8 at once (was 6):
- **New:** Snapjaw (chomper, 170 ★), Boomerang Monkey (180), Frost Bastion (190), Wizard Monkey (210), Ninja Monkey (220), Charmcap (250, converts a bug to your side; spores every 5 s), Flame Melon Mortar (300), Repeater Gatling (320) and Arcane Obelisk (360). Hive Rounds multiplies prices by 4 as before.
- **Picking in first person:** `1`-`9` pick towers 1-9, `0` picks the 10th, `Shift`+`1`-`6` pick the 11th to 16th; the mouse wheel and gamepad LB / RB cycle through all of them. The bar scrolls to keep the selected tower in view.
- Every new tower was placed on El Morro and Isla de Cabras through the same validation the game uses.

Test: `npm run build && node tests/e2e_build.mjs --no-shots` (33 checks).

## Acid Gunner: exponential acid + spreading puddles (t188)
The Corrosive Glue Slinger (Acid Gunner) now leaves real damage over time (`CombatStats.acid`, `Enemy.acidDotT`):
- Every hit sets an **acid burn** that ticks twice a second and **grows exponentially** each tick (x1.2 / x1.27 / x1.34 per tier) while it lasts, capped at 12x the base so a sustained stream tops out at 30 / 54 / 96 dps per target. Re-hits refresh the timer and add to the grown value; bosses take half. It ignores Ironback plating.
- **AOE:** each tick also splashes half its damage onto up to 6 bugs within 34 / 48 / 70 px and infects clean ones, so a pack catches fire together.
- **Puddles** are now real: 3 / 5.5 / 10 dps for 4.5 / 5.5 / 7.5 s, wider than before, and they re-apply the acid burn to any bug that crosses them (they used to do about 0.3 dps).
- The tower card shows the burn and its spread; survival and tower defence use the same tower.
- In survival it costs 450 ★ (was 150): the acid does about 38-47 damage per second there, more than any other shop tower. The tower-defence price is unchanged.

## Charmcap in survival, and the phone build bar (t190)
- **Charmcap** fires one spore every 5 s at every tier. It no longer stalls when full: the oldest convert wears off to make room.
- In survival it could never fire, because bugs there have 80+ HP and its base limit is 30. Survival bugs are now judged by species (base tier: Scavengers and Hunters). A converted bug leaves the round count, pays like a kill, attacks the hive and otherwise follows you.
- First person draws converted bugs, tinted pink, and shows them on the minimap. They used to be invisible.
- **Phone:** with 16 towers the build bar covered the BUILD button. It now sits clear of it (one row you swipe since t192).

## Gun towers in the survival shop (t192)
The survivor build menu grows from 16 to 21 base-tier towers (still 8 at once). Measured with a real tower and survival bugs on both maps; "pack" is the damage to 12 free-roaming bugs in 30 s (El Morro / Isla de Cabras, one run, varies between runs):

| Tower | Price | Damage per second, one pinned Hunter | Pack |
|---|---|---|---|
| Solar Pea Fusion | 140 ★ | 2.4 / 2.4 (plus a fire-rate aura) | 65 / 26 |
| Star Emperor | 260 ★ | 4.1 / 4.5, ignores plating | 392 / 339 |
| Rail Lance | 340 ★ | 6.1 / 6.1, ignores plating | 470 / 434 |
| Gatling Berry Bomber | 380 ★ | 6.5 / 7.5, splash | 854 / 936 |
| Apex Laser Scout | 700 ★ | 12.2 / 12.2 | 593 / 507 |

- **Left out:** Flak (cannot hit ground bugs, and survival has no aircraft), Destroyer (needs open water), Battle Tank (a 3x3 vehicle with few spots that fit on El Morro).
- **Keys:** `1`-`9`, `0`, `Shift`+`1`-`9`, `Shift`+`0` pick towers 1-20. The 21st has no key: use the mouse wheel, LB / RB or a tap.
- **Phone:** the build bar is always one row that you swipe, so it stays above the crosshair.

Test: `npm run build && node tests/e2e_turrets.mjs`.

## Upgrade and sell towers in first person (t193)
Survival towers used to stay at their base tier for the whole match. Look at one of **your own** towers from within 8 m and a panel offers the next step of its three paths and a sale (`src/fps/towerMenu.ts`; the host decides in `Overrun.manageTower`).
- **Price:** the shop price scaled by the tower-defence price steps (Dart Scout 120 ★, first upgrade 60). Hive Rounds multiplies it by 4 like the shop. Selling returns half of everything the tower cost and frees its slot.
- **Keys:** `U` / `I` / `K` the three paths, `X` twice sell. **Controller:** Y / D-pad up / D-pad right, D-pad down twice sells. **Phone:** tap the panel.

Tests: `npm run build && npm run test:towermenu`; two players: `python tests/e2e_tower_menu_mp.py`.

## Sunflower in 3D with TRELLIS (t194)
The Sunflower has a TRELLIS model in first person. Its upgrades add pollen (tier 2) and circling suns (tier 3) in `tierFx.ts`. `scripts/trellis-clean.mjs` tidies a raw TRELLIS file (floating specks, normals, dark colours) before `trellis2-optimize.mjs`. Six more ids are wired in `TOWER_GLB_NEXT` and switch over when their file is committed.

## Langstrom Beebox in survival (t195)
The Beebox (PR 32) joins the survival shop as the 22nd tower for 520 ★. Measured there, it does about 13 damage per second to one bug, like the 700 ★ Apex Laser, but about 40% less to a loose pack (343-395 against 555-733 in 30 s). Like the 21st, it has no number key: use the wheel, LB / RB or a tap.

## Swiping through towers in portrait (t196)
On a phone held upright, a sideways swipe now scrolls the tower strip in tower defense (it used to be blocked, or picked a tower); drag a card up to place it. In survival the strip no longer jumps back to the start whenever you earn points. The Langstrom Beebox moved to the Frontier category. Test: `npm run test:portrait`.

## Tower-defense economy (t198)
The first waves were tight, and later the money piled up: with eight farms a Medium match on Isla de Cabras earned 457,000 credits and ended with 93,000 unspent. The rules now live in `src/data/economy.ts`:
- **More money early:** the wave-clear bonus is x1.75 through wave 10, then eases back to normal by wave 16.
- **Each extra farm pays less:** your best farm pays 100%, the next ones 75%, 50%, 35%, 25% and then 15%. A fused farm takes two places. In co-op only your own farms count. Base farm pay is also about 20-25% lower. The farm's panel shows its share and about how much it pays a wave.
- **Farms and Supply Pads pay for the first 120 seconds of a wave**, so stalling a wave earns nothing more.
- **Kill rewards** stay full until wave 25, then fall evenly to 50% at wave 50.
- Starting cash, prices, scrap and survival ★ are unchanged.

| Isla de Cabras, Medium | wave 5 | wave 10 | wave 60 | unspent at the end |
|---|---|---|---|---|
| no farms, before → now | 1,546 → 2,167 | 6,330 → 7,492 | 216,128 → 175,304 | 41,758 → 16,869 |
| 8 farms, before → now | 1,585 → 2,175 | 6,427 → 8,259 | 457,123 → 266,811 | 93,063 → 50,756 |

Measured with `node scripts/econ_sim.mjs <map> <difficulty> <farms>`, which plays a whole match and prints where the credits came from. Test: `npm run build && npm run test:economy`.

## Closing the selection panel (t198)
Every tower, troop and base panel has a ✕ that stays in view while the panel scrolls. On an upright phone the panel covers the tower list, and there was no button to get back to it.

## The Threat Brief stays out of the way (t199)
From wave 19 the Threat Brief used to sit over the map all match on a computer. It no longer opens by itself. The 📋 button in the top bar opens it (wave details and contracts), like on phones; ✕, a click on the map or the next wave closes it. Test: `npm run build && npm run test:brief`.

## Solid walls in first person (t199)
On El Morro you could step through walls, drop off them, walk out to sea and reach the edge of the world: the wall check looked at one point, once per frame, and only at the ground's height. Now the sim asks `Possess.footBlocked` about every small step: the ground at three points, two rays against the walls as drawn, deep water and the map's edge. On Isla de Cabras the little fort's walls count too. In co-op the host follows where the guest really walked instead of walking a second copy. A trooper sent on top of a wall from the map steps down to the nearest open ground instead of being boxed in. Test: `npm run build && npm run test:walls`, two players: `python tests/e2e_walls_mp.py`.

## El Morro without invisible walls (t209)
You can jump down from anything and hop onto low steps; only what is drawn as a wall stops you. The vault over the sally port is back, so the north and south decks connect. In Hive Rounds, jumping the bastion wall opens that zone. AI squadmates jump down after you. Tests: `npm run test:reach` floods the fort with the walking rules and checks that every deck, yard and lawn can be reached; `node tests/e2e_walls.mjs` checks that nobody walks through or up a wall, out to sea or off the map.

## Medals, kill streaks and ranks (t212)
Every survival mode scores medals and a kill streak for each player, AI squadmates included (`src/overrun/medals.ts`; the host keeps the score and sends it with the snapshot as `md`). Kills made with your own weapon build the streak; towers and rewards count as kills but not towards it. Falling ends it, but the rewards you already hold stay.

| Kills without falling | Reward | What it does |
| --- | --- | --- |
| 7 | Recon Sweep | every monster is marked through walls for 18 s and the team hits 20% harder |
| 14 | Mortar Barrage | ten shells where you look, a ring shows where |
| 24 | Gunship | circles over you for 15 s and shoots what comes near |

**T**, a tap on the button or the right stick button calls the best one in. After 24 the count starts over. Numbers: `STREAK`, `REWARDS`, `MEDALS`.

- **Ranks** (`src/ui/profile.ts`, 50 of them): survival pays XP for kills, medals, surges or rounds held and time; Tower Defense pays 25 + 2 × wave for each wave held and 500 for winning, times 0.8 / 1 / 1.4 / 1.8 by difficulty. It is kept in this browser (`localStorage` `bof.profile`), banked while you play (`src/ui/service.ts`), so leaving early loses nothing.
- **Service record** (`src/ui/record.ts`): the rank plate on the main menu and the class screen opens it: totals, medals, and the paints, reticles and sight colours your rank has opened (`src/data/looks.ts`). They only change looks.
- The end screens show the XP, promotion and medals of the match; "Play again" restarts the same solo match.
- **H** shows or hides the controls list, which now goes away by itself; the pause menu has it too.
- El Morro's walls are drawn in courses of sandstone blocks (`ASHLAR_GLSL`), and the drawn ground no longer pokes through them as white shards.
- Tests: `npm run test:streaks`, `npm run test:ranks`, and `python tests/e2e_streaks_mp.py` for two players.

## You have to aim (t209, t211)
In first person a shot only hits what the crosshair is on. Aim assist (`AIM_ASSIST` in `Possess.ts`) widens the bodies by a hair with a mouse and a little more with a thumb or a pad, and slows the look while on target. Before, a shot that missed could still hit whoever stood along the way you faced, and on the big maps (0.125 m per map px) the 2D hit circles reached bugs up to 3 m beside the line.

- A shot at the bug under the crosshair is for that bug (`mark`); the ones beside the line are only hit if it touches them as drawn (`tight`, `Game.slim`). A miss flies on to where the crosshair meets the ground (`skim`) and hits only who it passes through on the way.
- Blades, the Tesla Coil and the Snapjaw reach what is within 40° of where you look, never behind you. Bees fly where you point and only chase what you aimed at. Mortar and glue lobs land where you point; a glaive's curve crosses the crosshair.
- Shots leave on your line of sight, not from the 2D sprite's muzzle.
- Losing the window or the pad lets go of the trigger. On the tactical map the troop AI's free auto-aim stays off; the autopilot below defends your survivor instead.
- Tests: `npm run test:aim`, `npx tsx tests/manual_weapons.ts`.

## Autopilot on the tactical map
In survival your character goes on defending itself while you look at the tactical map (`src/overrun/autopilot.ts`). It is the AI squadmates' head (`bots.ts`) on your own survivor, so it aims, reloads and is stopped by walls like a person.

- It shoots at what comes within 20 m, what is about to shoot, and whatever hurt it in the last 6 seconds, with the weapon you left in its hands. Kills and ★ are yours.
- It steps back from bugs and out of a boss's red zone or a falling bomb, stays within about 6 m of the spot where you left it and goes back there. A vehicle stays parked. On El Morro it only moves while the host is in first person: the fort's real walls are not loaded otherwise.
- It never spends ★, builds, starts a revive (one you began goes on), opens a drop or uses an ability.
- Back in first person it is yours at once: `Game.possessCtl` drops whatever the autopilot was doing. The shop panel on the map says how it is doing.
- Online the host runs it for every player on their map. A player who is a monster is played by the hive's AI meanwhile, as before.
- The numbers are in `GUARD`. Test: `npm run test:autopilot`.

## Playable monsters (t209, t211)
Survivors run at about 5 m/s, so every monster now keeps up when it runs (Shift, L3 or RUN on touch).

| Monster | Walk / run (m/s) | Q | R |
| --- | --- | --- | --- |
| Scavenger | 7.4 / 9.8 | Skitter | – |
| Hunter | 6.2 / 8.6 | Pounce | – |
| Charger | 5.2 / 7.2 | Charge | – |
| Brood Sac | 4.8 / 6.6 | Spawn brood | – |
| Beekeeper | 5 / 7 | Hive smoke | Bee swarm |
| Bile Titan (boss) | 4.8 / 7.4 | Acid burst | Hatch swarm |
| Heavy Scarab Walker (boss) | 5 / 7.2 | Hive laser | Release hunters |
| Zombie Dreadnought (boss) | 4.6 / 7.8 | Ground smash | Hurl boulder |
| Balloon Zeppelin (boss) | 8 / 12.5 | Carpet bombs | Drop the swarm |

Bosses and the Beekeeper are played in third person (`Possess.follow`): the camera hangs behind and above, comes closer when a wall is in the way, and the body turns to where it walks, or to the crosshair when it attacks. Insects stay in first person.

Bosses have 2600 (Titan), 3000 (Scarab), 4000 (Dreadnought) and 2800 (Zeppelin) health, the Hive Brute 9 × its bug's. After 5 s without being hurt they heal 2% a second (`BOSS_REGEN`), and broken legs knit once they are whole again.

In co-op the host decides every hit; the others see the same abilities, steps, bombs and boulders (`pow` event, `powers.load`).

The giants' steps hurt whoever is near, more when they run. A boulder is thrown at the nearest survivor or tower in front of it. The Zeppelin flies where you look (Space up, C down), over walls and water, and rams: the faster, the harder. Numbers: `OV_MONSTERS`, `STOMP`, `FLY`, `LOB` in `src/overrun/data.ts`; rules in `powers.ts`. Test: `npm run test:monster`.

## Bug reports without an account (t199)
**Send** in the 🐞 form (F8) used to open a GitHub page, so testers without a GitHub account could not report. It now delivers the report itself, with the picture, and says so. If there is no connection the report is kept and sent the next time the game opens. GitHub is still there as its own button. The turn-your-phone card in first person has its own report button.

### First-person graphics pass (t200)
- `src/fps/fpGuns.ts`: carbine, marksman rifle and heavy rifle modelled in code (6k triangles) in jointed gloves (`fpHands.ts`). Aiming puts the red dot on the crosshair. `?vm=tripo` shows the old models.
- `src/fps/farShadow.ts`: a second, wide sun shadow map for the fort, houses and palms on desktop (`?farsh=0` turns it off).
- High quality: thick grass lit and shadowed like the lawn. El Morro: the glacis is lawn instead of stair-stepped brick.
- Test: `node tests/e2e_graphics.mjs --map morro|tropical --q high|medium|low [--phone]`.

### Real lawns on every quality setting (t208)
- The dull brown grass of the 2017 aerial is now classed as lawn before the detail textures are picked, so it gets grass grain instead of pebbly dirt (`dryLawn` / `lawnK` in `groundTex.ts`). The coarse terrain around El Morro is greened like the fort's own mesh (`detailGround(.., { lawn: true })`).
- `meadow()` in `Coastal.ts` draws the same lit, lawn-coloured blades on every tier: 0 phones and low, 1 medium, 2 high. No blades on El Morro's paved promenade (`onPromenade`).
- Isla de Cabras: sun-bleached asphalt instead of black, and the stray asphalt blots on the lawns are gone (`dropSpecks` in `cabras3d.ts`).

### Soldiers and the Beekeeper wear their 2D art and really walk (t207)
- **Models.** `glb/<unit>_skin.glb`: a TRELLIS body painted with the unit's own sprite, two detail levels and a leg skeleton in one file (`art_src/glb_t207/bake.sh` rebuilds them, sources in `CREDITS_military.md`). The code-sculpted versions (`troops3d.ts`, `apiarist3d.ts`) stand in if a file fails to load, or with `?creatures=sculpt`. While a new tier downloads, soldiers keep the previous one.
- **Walk** (`src/fps/trooper3d.ts`). Each leg is solved in the vertex shader from a foot path: heel strike, planted sole, heel lift, swing. The planted boot stays where it is on the ground. Steps lengthen with speed (`stepLen`), from a walk to a run with both feet off the ground. `aStep.x` turns the hips towards the direction of travel while the rifle keeps its aim, and walking backwards plays the steps in reverse. `legPose` is the same maths in TypeScript for weak points and `npx tsx tests/walk_gait.ts`.

### Graphics menu (t248)
- **Where**: main menu footer, the pause menu, and the pause card in first person. Presets Auto / Low / Medium / High / Ultra, then a switch for each technique with how heavy it is. Auto = High on computers, Medium on phones (`src/ui/gfx.ts`).
- **What it drives**: normal maps, roughness / metalness maps, ground relief, 3D grass, HDRI sky light, soft sun shadows (4096 px near box on Ultra), ambient occlusion (full resolution on Ultra), bloom, sea waves and reflection, particles, ACES grade, lens, adaptive resolution. Normal and roughness maps are switched for every material at once by swapping three's shader chunks before anything compiles (`src/fps/gfxChunks.ts`).
- Changes made in a match rebuild the 3D view (the same soldier, a few seconds). A preset chosen by hand is never lowered by the game; on Auto the old step-down stays.
- **Adaptive resolution**: 10 % steps down, 6 % steps back up after a steady while, waiting longer after a step up that didn't hold. Remembered per preset for day and for night.
- **Show performance**: average FPS, 1% low, and the graphics chip's time per pass where the browser has GPU timers (`src/fps/perf.ts`; Chrome yes, Safari no).
- `?fpq=low|medium|high|ultra` pins a preset and ignores what is stored. Test: `node tests/e2e_graphics.mjs [desk] [phone]`; hook `window.__possess.cur.gfxState()`.

### Night lights (t271)
- Lamp posts by the base, the promenade's lanterns, a lantern in every bay of El Morro's arcade, lamps under Isla de Cabras' park shelters and the lighthouse's beam. They follow the match clock: a match that begins by day gets them too once night falls.
- `src/fps/nightGlow.ts`. None is a real light: what a lamp lights is drawn a second time over itself with a shader that multiplies the picture already there, so stone and sand keep their texture, and a day costs nothing. Plus a cone of lit haze, a glare that faces you and glowing glass: up to a dozen draws for all lamps together. Medium and up, phones too. Switch: "Night lights".
- Add a lamp: `glow.add({ p, body: 'post' | 'hang' | 'none' })`; give `surf` when it lights walls and not just the ground below.

### Light through leaves, balloons and wings (t260)
- Subsurface scattering for thin things: seen against the sun (or the moon) tree leaves, rubber balloons and insect wings glow in their own colour. `src/fps/subsurface.ts` adds one term to their shaders, no extra pass; palms had their own already. Medium and up, phones too. Switch: "Light through leaves and wings".

### God rays, depth of field, motion blur (t259)
- One pass, `src/fps/cinePass.ts`, between the world and the weapon in your hands, so the gun stays sharp. High and Ultra only; it draws nothing while none of the three has anything to do.
- **God rays**: a half-size buffer marches towards the sun (or the moon) and counts the open sky it passes. Strength and colour follow the sun as the day moves on. Only when you look roughly towards the sun.
- **Depth of field**: while you aim down the sights. A scope's picture stays sharp. It uses ambient occlusion's depth picture, so it needs that switch on too.
- **Motion blur**: from the turn of the camera. Off in every preset; players switch it on by hand.
### Big groups keep apart (t254)
Troops, hordes and waves no longer stand in each other.
- **Troops.** Squads sent to the same post form up side by side: the first one has the post, the next takes the closest free place (`Squad.off`). On the move they step round each other.
- **Hordes** in survival. With a navmesh (first person open) Detour Crowd from recast-navigation, already in the game, steers every monster round the others and along walls (`src/fps/detourCrowd.ts`, loaded with the first-person AI; about 0.2 ms a step for 40, fewer tries per body on phones). A light spacing pass (`src/game/crowd.ts`) takes out what is left, and does it alone until the navmesh is in.
- **Waves** in tower defense spread over the width of their road, only sideways: nobody gets faster or slower.
- **As hard as before.** With nobody inside anybody fewer monsters fit around you, so they bite from half a metre further out (`CROWD.bite`); damage over 20 s sieges came out within 6 % of what it was with Detour, and about 10 % higher in the moments before the navmesh is in. How many a splash on the leader of a wave hits changed by less than 6 %.
- **Same for everybody.** The host places everyone, guests are sent the places as before (a squad's place beside its post too). A player's own body is never pushed.
- Tuning: `CROWD` in `src/game/crowd.ts`. Tests: `npm run test:crowd` (no browser: posts, lanes, hordes with and without Detour, host + guest) and `npm run test:crowd3d` (browser).

### Craters (t253)
Heavy explosions (a blast of 66 px or wider with 45 damage or more: big shells, bombs, barrages, the MAC strike, the Sunfall Nuke) leave a real hole in soft ground. In first person you see it, walk down into it, and shots, debris and grass follow it. On the map it is drawn from above with light and shadow.
- **Where.** Lawn, earth, sand and road on El Morro and Isla de Cabras. Never in the fort, on paving, near the water's edge, or under the base, pads, structures, towers, buy stations or trees. `src/data/softGround.ts` holds that as one bit per 2 m, so the host needs no 3D files.
- **What it changes.** The ground's look and height in first person only. Lanes, walking, line of sight and building stay as they were; a tower built on a hole fills it in. Holes are never steeper than a player can walk (tested). A second blast in the same place widens the hole up to a limit; the ground keeps 24, then the oldest is filled in.
- **Same for everybody.** The host digs (`src/game/craters.ts`), guests get the list (`CR`, about 500 bytes at most, when it changes and every couple of seconds). Kept in saves and survival rooms.
- **How it is drawn.** `src/fps/craters3d.ts` (its own chunk) cuts the triangles under a crater out of whichever ground mesh is there and puts back a finer patch of the same material, pushed down, with loose earth on top; `standH` gets the same dent through `setDents`. Phones and low quality get coarser patches and smaller pictures of the same holes. The map art is `src/render/cratersFx.ts`.
- **No stall when one opens.** The ground's triangles are sorted into squares beforehand (`src/fps/groundBins.ts`), the picture of the earth is painted and the new piece of ground worked out over a few frames before the hole appears, and a big ground's collider is remade a square or two a frame.
- Tuning: `CRATER` in `src/data/craters.ts`. Tests: `npm run test:craters` (no browser) and `npm run test:craters3d` (browser).

### Tunnels (t288)
A passage blasted under El Morro's lawn: an open ramp at each end, timber frames, boards and lanterns in between, with the ground whole above it. In survival, stand in a crater, look where it should go and press F (Y on a pad, the button on a phone): 400 stars. A really heavy blast (999 damage: the MAC strike, the Nuke) into the ground 17 to 34 m from another crater joins the two by itself, in every mode.
- **Two levels on one spot.** The map has one height per spot, so each body remembers its own level: whoever reaches the covered part through a mouth is below, whoever steps on it from the side is above. It follows from how they walked, so it costs no messages; `standH` answers for whoever stands at that very spot.
- **It matters.** Nothing bites, sees or shoots through the earth. Hunting bugs run to the nearest mouth and come in after you. Bosses do not fit: one that stands on a tunnel for 2.2 s breaks through, and so does a blast of 300 damage or more; those inside lose 30 % of their health and are dug out on top. AI squadmates stay above. Lanes and the 2D rules are as they were.
- **Where.** Soft ground at least 3.5 m above the sea, clear of buildings, towers, stations and trees; at most three, the oldest empty one is filled in. Isla de Cabras lies 1 to 2 m over the water, so none fits there. A tower built on a ramp fills it in.
- **Code.** `src/data/tunnels.ts` (shape, tuning in `TUNNEL`), `src/game/tunnels.ts` (rules, network `TN`, saves `tn`), `src/fps/tunnels3d.ts` (clips the ground's triangles along the ramps, builds the rest; light is baked), `src/render/tunnelsFx.ts` (the map).
- Tests: `npm run test:tunnels` (no browser) and `npm run test:tunnels3d` (browser; `desk`, `phone`, `cabras`).

### Walls and structures that come apart (t252)
Cannons, bombs, barrages and boss blows break walls and structures block by block, and what they carried comes down with them: El Morro's ruined guard houses and the wall round the powder magazine, Isla de Cabras' park shelters (no posts, no roof), sentry boxes, bunkers, watchtowers, ruins, sandbag nests, crates, tents, drums, barricades, the field defences you see in first person, and the Stone Walls you build (they crumble with their health). El Morro's great walls, the magazine itself, the HQ and Hive Rounds' gates stay whole.
- **It matters.** An opening can be walked and shot through, by bugs too. Cover that is gone protects nobody, a bunker that is down turns its garrison out and can't be held again, and its ground can be built on. Damage stays for the match and is kept in saves and survival rooms.
- **Same for everybody.** `src/data/blocks.ts` lays every structure out in blocks (pure data, in metres). Only the host decides what breaks (`src/game/blocks.ts`: `blast()` from `blastTerrain`, `hurtFriendlies` and the survival bosses' powers); guests are sent which blocks still stand (`BK` when something breaks, `BF` = all damage every couple of seconds for late joiners) and work out the rest with the same code.
- **On the map** (`src/render/blocksFx.ts`) sprites are cut block by block and rubble with shadows lies where it fell. **In first person** (`src/fps/blocks3d.ts`, its own chunk) each triangle of a model belongs to a block: gone ones are left out, rough stone shows where it broke, and falling pieces are Jolt rigid bodies, at most 64 at a time (12 with simple bounces on phones, low quality or `?phys=0`).
- **No stall at the first hit.** Models near you are cut into their blocks ahead of time, closest first, about 2 ms a frame while nothing falls (32 MB at most, 8 MB on phones and low), and a collapse is spread over the next frames (`PACE` in `blocks3d.ts`, `src/fps/slices.ts`). Something hit before its turn is cut over a few frames, so its pieces fall a moment later. Test, no browser needed: `npm run test:slices`.
- Tuning: `BLOCK_HP`, `BLAST` and `DOWN_AT` in `src/data/blocks.ts`. The field defences in `src/data/fieldworks.ts` must match `src/fps/openProps.ts` (tested).
- Tests: `npm run test:blocks` (no browser: layouts, blasts, openings, saves, host + guest + late joiner) and `npm run test:blocks3d` (browser).

### Puddles after the rain (t251)
- Standing water on level paving and earth (little on lawns), with damp ground round it: `PUD` in `src/fps/groundTex.ts`, part of the ground shader, so no extra pass. It mirrors the photographed sky with the hour's colours, not the walls or units around it.
- How much is left depends on the time of day: most in the morning, some at sunset and at night, a few by day. Switch: "Puddles and damp stone" (Medium and up on computers, High and up on phones).

### Morning, day, sunset, night (t250)
- Time of day has four choices in tower defense, survival and online rooms (`src/data/daytime.ts`; `?time=morning|day|sunset|night`). Breakwater keeps its own evening when left on "Mode default".
- First person: one table per time (`src/fps/sunLook.ts`) sets the sun, the photo sky, clouds, sea reflections, wet shore, HDRI strength, haze and grade together. The sun rises in the east and sets in the west. The tactical map gets a matching tint.
- Test: `python tests/e2e_daynight.py [solo] [fp] [room]`.

### Displaced terrain and instanced rocks (t249)
- `src/fps/relief.ts`. **Cliffs**: the triangles of steep natural ground are split down to about 40 cm (95 cm on Medium) and pushed along the surface by layered noise: rock beds, buttresses, chips. Walls and paving are left alone and nothing cracks at the seams. Drawn only; collision keeps the lidar heights.
- **Dunes** on Isla de Cabras' sand, up to about 45 cm, in the heights themselves, so feet and props follow. Flat around the base and pads.
- **Rocks**: boulders and stones along cliff feet, the waterline and riprap, instanced, a detailed mesh near you and a light one farther out; wet and dark at the water. No collision, so they keep off level ground.
- Switches: Graphics menu, "Displaced terrain" (Medium and up) and "Rocks and debris" (Medium and up; about a third as many on Medium and on phones). Covered by `tests/e2e_graphics.mjs`.

### Lighthouses everywhere, and missiles that go up and come down (t247)
- **Harbor Beacon on land.** It used to stand only on water or right at the shore, which left El Morro without a useful spot. Now any dry ground that takes a tower takes a lighthouse (`Game.surfaceOk`, `placeOn: 'amphibious'`); water and shores still work, the bugs' path never does. While you place it the map tints water blue and land gold. Its beam leaves the lantern on the big maps too.
- **In every survival mode.** It joins the survivor shop for 550 ★ (2,200 in Hive Rounds): timed Overrun, no limit, Hive Rounds and Last Signal. Measured like the t192 towers: 23 damage per second on one pinned Hunter once the beam is hot, 11 with eight around it (the light loses its heat when it changes target), 429 / 293 on the free-roaming pack (El Morro / Isla de Cabras).
- **Tidebreaker Destroyer.** Still water only, still not in survival. It fired flat shells; now its missiles rise straight off the deck, tip over at about 27 m and drop on the target (`MISSILE` in `Game.ts`, `lob.up` in `Projectile.ts`). They burst with the splash its cards always promised, instead of passing through a few bodies in a line. Total damage stays close to what it was; volleys lead a moving target and reach balloons.
- First person draws the same curve with a smoke trail, out of a launcher on the aft deck (`shots.ts`, `launchCells` in `military.ts`).
- Test, no browser needed: `npm run test:coast` (every mode, on both maps).

### Projectiles and beams in first person (t206)
- `src/fps/shots.ts`: every projectile kind has its own small model: a striped, burning watermelon for the Melon Mortar, darts, shurikens, peas, cherry pairs, stars, ice shards, boomerangs, brass-banded shells, arcane orbs, acid vials and canisters. Before, they were all the same coloured capsule.
- Shots leave the muzzle of the tower's 3D model (its height is measured) and fly straight at the body they were aimed at, also up to a balloon or down from a wall. The player's own shots leave the gun.
- Lasers, rail slugs, tesla bolts, tracers and trails are camera-facing capsules with a hot core and a coloured glow, never thinner than a pixel and a half; they used to be 1 px lines. All of them are one draw call.
- Splash hits now explode in first person (flash, fire, smoke, embers), and melons throw rind and flesh. Damage and speeds are untouched.
- Test: `tests/e2e_shots.mjs [low|medium|high] [a|b|all|ids] [shots dir]`.

### Rift Lancers and their dropship (t246)
A black dropship flies in, hovers 8 m over a violet ring, and lets armoured lancers jump out. It used to exist only in Last Signal, as a few dark boxes. All of its rules are in `src/game/rift.ts` (numbers: `RIFT`); the shapes are plain triangles in `src/fps/riftMesh.ts`, used by first person (`src/fps/rift3d.ts`) and by the map sprites (`art_src/rift/`).
- **Every mode has it**: Tower Defense (waves 8, 11, 14, 16, 18, then every fourth wave), survival with and without a limit, Hive Rounds, Last Signal, and a Rift Carrier card for the invader in 1v1 Versus.
- **Shoot it down**: before the doors open (5.2 s) and nobody lands; you are paid for everyone aboard. Later, the wreck drops burning on whatever hive bugs stand below. Towers need to reach the air to hit it.
- **Random landings** (t248): on the lanes it comes down anywhere on dry land, at least 100 m from the HQ, 25 m from its building pads and 14 m from any tower, and out of El Morro's moat (`RIFT.td`). The lancers walk straight to the closest dry road they can reach and follow it (`Track`, their `route`; guests get it in the `RT` row), and the ship flies off away from the base. The Versus card works the same, whatever the lane.
- Guests in co-op fly the ship themselves between snapshots (`RF` row in `Sync.ts`); the host decides who lands and what the wreck hits.
- Test, no browser needed: `npm run test:rift` (every mode, on both maps; `SEED=2` for other dice).

### Changa: it digs under your defenses (t300)
Puerto Rico's own mole cricket, grown to the size of a cow. All of its rules and numbers are in `src/game/digger.ts` (`DIG`).
- **On the lanes** it looks for the next turret, troop or wall within 190 px, digs in for a second (shoot it then), and goes under it: 130 to 430 px. Where it will come up is marked from the start with cracks and a ring, amber, then red for the last 0.9 s. Whoever stands there loses 22, a turret or wall 28. Every 8 s, never in the last 190 px before the gate, never under water or a bridge.
- **In survival** it digs in between 7 and 26 m away, comes at 7.2 m a second, and the ground cracks under you for 0.9 s (2 m wide): step off and it has missed and sits dazed for 1.5 s.
- **Under the ground** nothing aims at it and no shot reaches it, but the earth heaves over it. An explosion there counts half and throws it out on its back for 2.2 s, where it takes x1.5; so do a stun and ice.
- **Where**: Tower Defense waves 7, 10, 13, 16, 19 and every fourth after 20, survival (from early on, 320 health), a card for the invader in 1v1 Versus (two for 26). AI squadmates step off the cracks. A charmed one stays above the ground.
- **Drawn** by `src/render/digFx.ts` (map) and `src/fps/dig3d.ts` (first person: one instanced mesh for all the earth). Art: `art_src/topdown` (`bug_changa`, `heap.py`, `heap3d.py`). Everything is fetched only when the first one shows up.
- The host decides, guests hear of every change (`dig` in `src/net/Sync.ts`).
- Test, no browser needed: `npm run test:changa` (every mode, both maps; `SEED=2` for other dice).

### Mender Beetle (t265)
A dark green hive beetle that heals the hive around it, so it is the one to take out first. All of its rules and numbers are in `src/game/mender.ts` (`MEND`); what it looks like on the map is in `src/render/mendFx.ts`, in first person in `src/fps/mender3d.ts`, and its art comes from `art_src/topdown` (`bug_mender`).
- **The pulse**: every 3.2 s its glands swell for 0.75 s and a green wave runs out over 140 px (18 m in survival). Everyone hurt in there gets 12% of their full health back, a person's monster 4%, a boss 1.2%. It only fires when somebody is hurt, never heals itself or another Mender, and the pulses of several do not add up. A stun stops it.
- **Balloons** grow one popped layer back per pulse, never past what they set out as, and a layer that grew back pays nothing the second time. Balloons that came out of a split stay split.
- **Where**: Tower Defense waves 6, 10, 12, 14, 16, 18, 20 and every fourth wave after, survival and Hive Rounds (it stays 14 m behind while others fight, and bites once it is alone), Last Signal and Breakwater rounds 4 and 5, and a card for the invader in 1v1 Versus.
- **Turned to your side** (Hypno mushroom) it heals your troops by 8% and your towers by 4%.
- Guests in co-op draw the pulse themselves; only the host heals.
- Test, no browser needed: `npm run test:mender` (every mode, on both maps; `SEED=2` for other dice).

### Boulder Armadillo (t269)
An armoured armadillo of the hive that ducks behind his shell when shot from the front and rolls at you like a wheel. All of his rules and numbers are in `src/game/roller.ts` (`ROLL`).
- **The shell**: from the front (70 degrees to either side) a fifth of a hit gets through, and he ducks and shuffles for up to 2.4 s at a time. From the side and from behind he takes all of it, and blasts, acid and EMP go through the shell anywhere, so towers beside the road and explosives are what beats him.
- **The roll**: every 7 s he curls up for 1.1 s. The strip he will take lies on the ground: amber while he aims, red once the direction is locked. Then he goes dead straight at 235 px/s for up to 400 px (17 m/s for 32 m in survival), bowls over troops (36), and hits a turret, wall or barrier for 45. Whoever steps aside after the lock is missed. Something firm, a rock or the HQ stops him: dazed for 2.4 s (1.1 s after a plain roll), when everything hurts him half as much again. Then he walks back to his road.
- **Where**: Tower Defense waves 9, 11, 13, 15, 17, 19 and every fourth wave after 20, survival and Hive Rounds, Last Signal and Breakwater rounds 4 and 5, a card for the invader in 1v1 Versus, and as a monster a player can be: his ability is the roll, he starts it faster and goes where he was looking.
- **One pose for everything**: `src/game/armaPose.ts` bends his 26 pieces (the shells are slices of one ball: pushed together when he stands, spread round one centre when he curls). `armaMind.ts` follows one of him through the match; the map takes the picture of its sheet that fits, first person (`src/fps/arma3d.ts`) writes the pose straight into his bones, and his ball turns exactly as fast as it travels.
- **Art**: `art_src/topdown/armadillo.py` (Blender) reads the same poses from `arma_poses.json`; after a change in `armaPose.ts` run `npx tsx art_src/topdown/arma_dump.ts` and render and pack `bug_armadillo` again. The 3D file is `solid.py bug_armadillo`, packed as `armadillo`.
- Co-op: the host says when he curls up, where he rolls and when he stops (`rol` in `Sync.ts`); guests roll him along the same line and hurt nobody.
- Test, no browser needed: `npm run test:armadillo` (every mode, on both maps; `SEED=2` for other dice).

### Chupacabra (t289)
The hive's night hunter: gaunt, spiked, bat-eared, with a striped tail and eyes that glow in the dark. He looks for whoever is alone. All of his rules and numbers are in `src/game/chupa.ts` (`CHUPA`).
- **By night** (the match's own night, `src/data/daycycle.ts`) he crouches for 0.9 s and the spot he will land on lights up, amber while he still follows you and red once it is final. Then he springs. Whoever has stepped off it is safe, and he lies there sprawled for 1.6 s and takes 30% more.
- **The drink**: whoever he catches is held for up to 4 s and can neither walk nor shoot (a person barely walks, but shoots). It costs about 40% of full health, and he gets 10% of his back every second. He lets go when he has lost 15% of his health meanwhile, when a friend comes close (62 px, 3.6 m), or when he is stunned. Nobody springs at the same one again for 4 s.
- **Alone** means nobody else within 90 px on the lanes, or 9 m in survival, where a working turret within 6.5 m is company too.
- **Groups**: three troops together ahead of him on the road and he backs off hissing for 1.8 s, then bolts past without being stopped. In survival he circles 14 m out, and after 12 s comes in clawing like any other bug for 6 s.
- **By day** he only walks, or claws in survival, and every hit hurts him 25% more.
- **Where**: Tower Defense from wave 7 when a wave starts after dark (1, then 2, 3 and 4 from waves 12, 20 and 35), survival and Hive Rounds by night (two at once, more with a bigger team), Breakwater and Last Signal from round 3 by night, a card for the invader in 1v1 Versus, and as a monster a player can be, who leaps by day too.
- **Drawing**: one pose for both views, `src/game/chupaPose.ts` (29 bones); `src/game/chupaMind.ts` turns what he does into it. First person: `src/fps/chupa3d.ts`, one skin whose bones are worked out from where it is. Map: 18 pictures in 16 headings.
- **Art**: `art_src/topdown/chupa.py` (Blender) reads the same poses from `chupa_poses.json`; after a change in `chupaPose.ts` run `npx tsx art_src/topdown/chupa_dump.ts` and render and pack `bug_chupacabra` again. The 3D file is `solid.py bug_chupacabra`, packed as `chupacabra`; the card's picture is `chupa_portrait.py`. An own design after the Puerto Rican legend.
- The host decides; guests see the same by the same steps (Sync `chu`).
- Test, no browser needed: `npm run test:chupacabra` (every mode, on both maps; `SEED=2` for other dice).

### The Beekeeper's smoke hides bugs (t286)
Every puff of his smoke has a thick heart, and bugs on the ground inside it are hidden from towers, troops and AI squadmates until it clears. Rules and numbers: `src/game/veil.ts` (`VEIL`).
- **Size and time**: 150 px on the lanes, 10 m in survival, 13 m from a Beekeeper somebody plays; it hides for about 4 s and is gone after 6. He keeps two at most, and puffs laid on top of each other count as one.
- **What to do about it**: shoot the Beekeeper (his own smoke never hides him), blow the cloud away (every explosion takes 1.5 s off it, two or three clear it), or stand close (70 px, 7 m: from there a bug is seen). Bosses, balloons, flyers and bugs at the gate are never hidden. Blasts, pools, spikes, lightning, a Repeater's fixed lane and a person who aims by eye still hit whoever is in there.
- **The wide haze around it** does what it always did (30% slower fire, no healing, a slow burn), only drawn thinner so the heart stands out.
- A tower with nobody else in reach says "can't see". The minimap in first person leaves hidden bugs out, and aim assist doesn't help into smoke.
- **Looks**: `src/render/billow.ts` makes the billows in code (no download), `src/render/veilFx.ts` draws the map, `src/fps/veil3d.ts` first person.
- Co-op: the host keeps the list and sends it (`VL` in the snapshot).
- Tests, no browser needed: `npm run test:smoke` (every mode, both maps; `SEED=2` for other dice); `tests/smoke_balance.ts` plays whole games with the balance bot, with and without the hiding (build it like `test:smoke`, then `node node_modules/.cache/smoke_balance.mjs morro medium on 1 45`).

### Cinderwyrm, the Black Dragon (t272)
A huge black wyvern that arrives on wave 14 and then takes its turn with the other late bosses, day and night. Its rules and numbers are in `src/game/dragon.ts` (`DRAKE`); the host decides, guests get event `'drg'` and work out the rest from the clock.
- **In the air** it follows the lane about 9 m up. Every 6.5 s it marks a strip of ground, then flies along it breathing fire: towers and troops in the strip are hurt, and what it set alight burns on for a few seconds.
- **On the ground**: at 75%, 50% and 25% health it dives on the spot you hold best (orange circle), lands hard, roars (towers and troops nearby are stunned for 2.6 s, not the one you control), calls four Cinder Scouts and sweeps its fire across twice. Then it climbs back to its lane.
- **Weak spot**: the glowing heart in its chest, easiest to hit while it stands. In the map view it takes half as much again while it breathes on the ground.
- **Looks**: two models (wings spread, and standing) driven by `src/fps/dragon3d.ts` (wing beat, neck follows its target, tail sways, jaw opens, light through the wings) and placed by `src/fps/dragons3d.ts`; the map pictures are painted from the same models (`art_src/topdown/dragon.py`).
- **Entrance**: black bars and its name (`src/ui/bossIntro.ts`). Playing alone in first person the camera also circles it for 3.6 s; any key or touch skips it, and it is left out with "reduce motion" and online.
- Test: `tests/e2e_dragon.mjs` (`fight`, `map`, `fp`).
### Small dragons (t274)
The black dragon's young, in tower defence from wave 11 on and in a third of the later waves. Numbers in `WYRMS` (`src/game/dragon.ts`) and `src/data/enemies.ts`. Like the Hive Gargoyle they fly their lane, so only what can shoot at the sky reaches them; every few seconds they breathe a short burst of fire at the nearest tower or troop, hanging back while they do.
- **Cinder Scout**: 26 health, the fastest; a quick spit. Cinderwyrm calls four of them when it roars.
- **Ember Spitter**: 90 health; a long burst that leaves the ground burning.
- **Ironscale**: 170 health, a 60 point shield and plates (40% less from light shots); slow.
- **Looks**: the light flying model of Cinderwyrm in other colours (`look` of `Dragon3d`), kept and used again when one dies. Map pictures: `node art_src/topdown/dragon.mjs OUT URL wyrm_scout`, then `dragon.py`.
- Test: `npm run test:dragon`, `tests/e2e_dragon.mjs young youngfp`.

### The black dragon in survival (t275)
`src/overrun/dragons.ts`, numbers in `HUNT` (`src/game/dragon.ts`). Cinderwyrm takes its turn among the survival bosses (`BOSS_ROTA`) and is one of the bosses a fallen or hive player can become.
- **Flight**: like the Zeppelin (`Powers.fly`): forward is where you look, Space / C up and down, Shift flat out. AI dragons circle about 17 m off, 9 m over your head.
- **Fireball** (click), **Fire breath** (Q / 1): a 26 m strip, marked first; walls give cover. **Roar** (R / 2): turrets within 20 m stop for 2.6 s, people stagger, three Cinder Scouts come (six at most). **Crash landing** (F / 3): on the spot you point at; what stands within 8 m is crushed. AI dragons stay down for a sweep of fire, and every hit counts 1.5 times while they stand.
- **Its young** join the horde later in a match (scouts from a quarter of the way in, spitters and Ironscales after that), at most eight at once, four when a phone hosts.
- Online the host begins every state and decides every hit; guests are told (`'drg'`) and play the same clock.
- Test: `npm run test:dragonsurvival`, `tests/e2e_monster.mjs dragon dragonai`.

### Sea reflections (t278)
Planar reflections (`src/fps/seaMirror.ts`): the walls, palms, ships, towers and dragons over the sea are drawn once more from below the surface into a small picture, and the waves lay it over the sky they already mirror. Graphics menu: *Sea reflections*, on with High (0.4 of the resolution, every second frame) and Ultra (0.6, every frame). It only runs with water within about 100 m in view, reuses the shadows on screen, and leaves out what is too small or too far inland to show (El Morro: 753 draw calls down to 110 to 190). Medium, Low and phones on Auto keep the sky-only sea.

### Gulls (t276)
Flocks of gulls follow the coast of El Morro and Isla de Cabras, gliding, beating their wings and circling, with their shadows on the sea and the ground below. Something that blows up near them sends them off in all directions; within half a minute they have found together again and keep away from that stretch for a while. Only to look at: nothing is sent, saved or asked about them, they have their own dice, and every screen flies its own.
- **How many**: four flocks, 27 to 38 birds (three flocks, 13 to 18, on a phone). At night they are at their roosts, and come back in from the sea at dawn. Numbers in `GULL` (`src/game/gulls.ts`).
- **What scares them**: every `boom`, `boom_fire` and `blast` that goes through `Game.fx`, and the nuke. One with a radius under 13 px (1.6 m) doesn't.
- **One gull for both views**: its shape, feathers and wing beat are code, `src/game/gullPose.ts`. The map (`src/render/gullArt.ts`, `gullsFx.ts`) paints 72 small pictures of it, one a frame at the start of a match; first person (`src/fps/gulls3d.ts`) draws all birds in one call and their shadows in another. Nothing to download. `bend` is written twice, once in TypeScript and once for the graphics card: change both.
- Test, no browser needed: `npm run test:gulls`.

### Dust, splashes and shadows of flyers (t277)
`src/fps/stepDust.ts`: every step, wheel and tread in first person kicks up what it stands on (sand, earth, a little from grass and paving), wading throws water, and dragons, blimps and helicopters low over the ground blow a ring of dust or spray outward. Damp ground after the rain keeps most of the dust down. Graphics menu: *Dust and splashes* (off on Low). It uses the particles and caps of `vfx3d.ts` and has a budget of its own, so a horde costs no more than a few walkers.
The sun's sharp shadows reach about 20 m; whatever flies further off now gets a soft dark patch on the ground, pushed away from the sun by its height (`mobShade.ts`), so you can tell where it is.
- Test: `tests/e2e_steps.mjs [tropical|morro]`.

### Mist and lantern light in the air (t279)
`src/fps/mist.ts`, drawn by the camera pass (`cinePass.ts`) at half size on High and Ultra, and joined to the picture by depth so it doesn't bleed over edges. Graphics menu: *Mist and lantern light*; it needs *Ambient occlusion*, whose depth picture it reads.
- Mist: 10 steps through height fog with drifting noise. It lies in the low ground by the sea and in a sheet over the ground you stand on, thick after sunrise, gone at noon, back after sunset (`mistAt`). At least `MIST.clear` (58 %) of whatever is behind it always comes through, so nobody hides in it.
- Lamps: the light the 8 nearest lamps scatter into the air, in closed form, so walls and towers cut it off without extra steps.
- Not in El Morro's undead rounds, which have their own fog. Test: `tests/e2e_mist.mjs [tropical|morro]`.

### Film looks (t280)
Graphics menu, *Camera*: *Film look* (Natural, Blockbuster, Postcard, Old film, War film). `src/fps/lut.ts` works out a 256 x 16 colour lookup table per look, and the last pass reads it after ACES and the hour's own grade. Natural reads nothing. High and Ultra only: Medium and Low have no such pass. Test: `tests/e2e_looks.mjs`.

### Puddles that mirror the world (t281)
Puddles already showed the photographed sky; now walls, towers, hills and whoever stands by them are in there too (screen-space reflections, High and Ultra; Graphics menu: *Puddle reflections*). `groundTex.ts` writes how much of a puddle a pixel is into the picture's alpha, and `cinePass.ts` walks a ray through the depth picture from those pixels only. What is off the screen can't be mirrored: the sky stays there. Needs *Ambient occlusion* for the depth picture. Test: `tests/e2e_puddles.mjs [morro|tropical]`.

### Feet on the hill (t284)

In first person, bodies used to stand level whatever the ground did, so on a ramp or a dune half their feet hung in the air.
`src/fps/footing.ts` measures how steep the ground is under every body near the camera (four heights around it, and only after it moved; walls and
ledges don't count). Beasts lean with the hill. Whoever walks on two legs with joints stays upright: the slope goes into the leg solver in
`trooper3d.ts` (two-bone IK in the vertex shader, packed into `aStep.zw`), so each boot lands on the ground under it, the sole lies along the hill
and the hips sink just enough for the lower foot to reach. `npx tsx tests/walk_gait.ts` checks it in numbers for all 29 bodies,
`node tests/e2e_footing.mjs morro|tropical` in the game.

### Distant towers (t285)

There is no cap on towers, and in first person every one used to be drawn at full detail, by itself, however far off. `src/fps/towerFar.ts` swaps
a tower beyond 36 m (24 m on lighter presets) for its light twin from `assets/solid/lite`, and draws all distant towers of a kind in one instanced
batch: 25 towers of five kinds take 5 draws. Same place, same aim, same size; the tier's glow and sparks stay, and the detailed model is back before
you can tell. `node tests/e2e_towerfar.mjs morro|tropical` compares the two.

### Not drawing the unseen (t286)

A count of everything one first-person frame draws showed three large items nobody could see: El Morro's breakwater (734,000 triangles into the
shadow map every frame, also with your back to it), the backs of Old San Juan's houses across the bay, and every blade of grass and pebble drawn
again for the sea's small mirror picture. `src/fps/unseen.ts` cuts such scenery into tiles that are judged one by one, leaves out walls that face
away from every place a camera can be, and gives far boulders their light mesh; `seaMirror.ts` skips low plants and far pebbles. Triangles per frame
at the survival start, High: El Morro 2.56 M -> 1.54 M, Isla de Cabras 4.88 M -> 3.31 M. `npx tsx tests/unseen_unit.ts` looks at a town from 1,700
random places and must see the same wall, and the same spot of its paint, every time.

### Lighter scenery (t290)
What is beside you, behind you or a few pixels big costs next to nothing now; the picture stays as it was.
- **Packed by the view** (`src/fps/viewCull.ts`): boulders, far plants and shore rocks are instanced, so all of them used to be worked through wherever they stood. The full list stays aside (`ViewSource`) and only what the camera, or the sea's mirror, can see is handed over, again when the view has turned 4 degrees. Things that throw shadows are left alone.
- **Grass** around you is a small disk and 12 slices, each drawn only when in view. **The sea** is 16 tiles, without the squares under solid land.
- **Distant ground** (`src/fps/groundLod.ts`): blocks of 2 m whose height, slope and paint lie in one plane become one square from 55 m on, and in the sea's mirror at any distance. Borders keep every corner, so no crack can open. Only the draw sees it: walking, shots and craters keep the full ground, and a piece with a crater or tunnel in it is always drawn in full.
- **Distant bushes and boulders** have two lighter shapes (`src/fps/floraFar.ts`), from 32 to 45 m and from 75 to 110 m.
- To compare: `?vcull=0` and `?glod=0` switch the first and third off. Test: `npm run test:scenery`.

### Lights and effects at the right time (t296)
Things that used to light up, bang or go red when nothing of the kind had happened:
- **Somebody else's shot.** In co-op every shot by a friend (or by a tower a friend was in) flashed, kicked and banged on your own gun, and took a round out of it. `Game.ownShot` now asks who pulled the trigger (`manual.pid`).
- **Old shots.** First person collects beams and blasts for the next picture (`fxTap`). It went on collecting on the map, so up to 300 of them went off in one frame when you stepped back in. Leaving stops it, each one carries its time (older than half a second: dropped, as after a hidden tab), and a world that was parked starts clean (`Vfx3D.clear`, `ShotFx.clear`).
- **Muzzle flash.** It was counted down before it was shown: below 17 frames a second there was none at all.
- **Loading.** Stutters behind the curtain lowered the resolution, and remembered it, or switched effects off. `governor` now waits until two seconds after the curtain is up. When a machine is slow it gives up pixels first and effects last. Day and night each keep their own resolution, also in a match that goes through both.
- **Night.** A monster's eyes took in the dark for a single frame, a white flash, before the day's clock set the light again; now they open in about a second and stay open (`DayCycle3D.keen`). Torches and lamps of the night fade at dawn instead of going out in one frame (`Night.level`). With more friends than real lights, the nearest keep theirs until somebody is clearly nearer (`Lamps`), so the light doesn't jump between two who walk side by side.
- **Wounds.** Another body, or a class with less health, is no wound; and while you watch a friend, their low health doesn't pulse on your screen.
- Test, about a minute: `npm run test:flashes`.

### Scenery in fewer draws (t295)
Every separate object costs the processor a draw call, whatever its size. A look across the fields of El Morro took 475 of them on High before anybody had arrived; now it is 253, and 148 instead of 324 on Low (Isla de Cabras: 298 -> 232, 131 -> 98; average of 16 directions). The picture is the same.
- **Things made of parts** (`src/fps/gather.ts`): a sandbag nest was 92 draws, one for each bag. What doesn't move and shares a material is baked into one mesh. It remembers its small parts (`geometry.userData.pieces`), so a nest still bursts bag by bag (`blocks3d.ts`).
- **Boulders** of the breakwater and the shore (`src/fps/rockField.ts`): one draw for each shape instead of 50 to 80 groups of neighbours. Those in view are packed together when the view has turned; near ones have the full shape (20 m and 8 more for each metre of the stone's radius, at most 44). Out of view but in the sun's box, they still throw their shadow.
- **Distant ground** (`groundLod.ts`): far pieces of the ground that lie in the same 96 m square are joined into one slab, for the camera only. A piece that gets a crater leaves its slab at once. `?slabs=0` switches it off.
- **Contact shade** (`src/fps/aoThrift.ts`): to keep it from showing through smoke, the library drew everything see-through twice more each frame, the whole sea included. Now only what really floats in front is drawn, once. Mark a new see-through thing that needs none of this (high up, or flat on the ground) with `userData.treatAsOpaque`.
- Test, a few seconds: `npm run test:scenery`.

### Fire, smoke and earth (t292)
Every blast, shot, fire, puff and spark in first person comes out of one pool (`src/fps/vfx3d.ts`) and is lit by the scene it is in.
- **The pictures** are ours: a small 3D gas solver (`tools/fxbake/`) burns a fireball, a smoke puff, a fountain of earth, a flame and a thread of smoke, and keeps for every moment how it looks lit from the right, left, above and the front, how much it hides and how hot it is. `src/fps/vfxMat.ts` puts sun, sky, ground, flashlights and nearby fires back on it, so the same smoke is right at noon, at night and next to a burning tank. To change one, see the top of `bake.py` (`sim`, `pack`, then `box`).
- **Fire lights its surroundings** (`src/fps/fxPass.ts`, High and Ultra): blasts and fires brighten ground, walls and enemies near them, a big blast sends a ring through the air and heat makes it shimmer. Soft smoke is drawn at half size and put together along the edges of things.
- **What it costs**: 3 draw calls (6 on High) instead of 18 to 60. Fog, sun and fires are worked out per corner, not per pixel. What is out of view, lost in fog or smaller than a pixel is skipped; each picture is cut down to the part that has something in it (`vfxBox.ts`, made by `bake.py box`); what stands behind smoke you can't see through is left out (`FxBatch.cull` walks from near to far and remembers which parts of the screen are closed). There is a budget for how much smoke may be painted (`FILL`, in screens): past it, every puff has the same chance to sit out and the others get thicker, so a big fight looks as dense and the worst moment costs little more than the one before. Caps: 1400, 800 and 380. With nothing in the air the pass is off.
- **To add an effect**: `vfx.emit(kind, {...})` with `smoke`, `dust`, `fire`, `tongue`, `glow`, `streak`, `drop`, or `vfx.mark(...)` for what stays on the ground. Reduce flashing dims all of it in one place.
- **Night lamps** (`src/fps/nightGlow.ts`) that overlap add up now. They used to multiply each other, which burned a white hole and a red glare into El Morro's gate at night.
- Test, a few seconds: `npm run test:fx`.

### The Sunfall Nuke's mushroom cloud (t294)
The Tidebreaker Destroyer's third Broadside upgrade. Same rules and numbers as before, a new picture on the map and in first person.
- **The cloud is simulated**: `tools/fxbake/nuke.py` lets a fireball rise on a grid (`sim`, about 3 minutes), roll itself into a ring and pull up a stem of earth, and films it lit from five sides, with its heat and its motion. `pack` makes the first-person sheets (`public/assets/fx/nuke_*.webp`, 560 KB, 270 KB on weak machines), `map` the one of the map (`fx_mushroom.webp` and its shadow).
- **First person**: `src/fps/nuke3d.ts`. The rocket leaves its silo on a pillar of smoke (`deckNuke` in `tidebreaker3d.ts`; the next one rises out of the deck in the last 7 seconds of the cooldown), falls, and for a second and a half the blast is the strongest light: sun, shadows and sky light come from there, by day and by night. Then the shell of mist, the ring of dust, the gust and the shake when the front reaches you, embers and ash. The cloud stands 335 m high for 28 seconds, longer than the strike, and takes the sun away when it is in front of it.
- **What it costs**: the cloud is one drawing instead of 46 sprites. Its pictures are fetched once a tower on the map carries a nuke. "Reduce flashing" keeps sun and shadows where they are and dims the rest.
- Test: `npm run test:nuke` (parts `high`, `low`, `map`; `DIST` = a build with `--base /`, `MAP=morro TIME=night`, pictures in `OUT`).

### Spent brass (t272)
Everything that fires cartridges throws its empty case out to the right; it tumbles, skips on the ground and lies there with a small shadow for about a minute. Only to look at: nothing is sent, saved or asked about it, and every screen throws its own.
- **Who**: whatever has a voice in `BRASS` (`src/game/casings.ts`): rifles, SMGs, the AK-47 (lacquered steel), chainguns and roof gunners, the Marksman Scout, flak guns and tank cannons. Darts, plants, beams, rails, rockets and muskets leave nothing. A new gun gets its cases with its sound (`game/voices.ts`); where it throws them from is one line in `UNIT` or `TOWER`.
- **How many**: at most about 50 new ones a second (20 on a phone) and 2400 kept (700); past that everybody's shots have the same chance to leave one. On the map only every second or third small one is drawn.
- **Map**: `src/render/casingsFx.ts` paints one small sheet per kind in code (16 directions, lit by the map's sun). **First person**: `src/fps/casings3d.ts`, one draw call a kind plus one for the shadows, only what is near; your own start at the gun in your hands. Nothing to download.
- Test, no browser needed: `npm run test:casings`.

### Mirror Stalker (t270)
A double of one player that only moves while they look away. All of its rules and numbers are in `src/game/mirror.ts` (`MIRROR`).
- **The hunt**: it picks one human survivor and starts about 50 m away, out of their sight. Every time it leaves their view it is suddenly closer (28% of the way each time), and keeps coming every 2.6 s while they don't look; never looking takes it about 22 s from there to the touch. It remembers how close it has been, so running away doesn't help. The touch takes a survivor down at once, whatever health, armour or shield; the usual rules follow (first fall: down and revivable).
- **Watched**: on the player's screen and not behind a wall, it is a statue: no moving, turning, pushing, slowing or charming, and it can be hurt, by everybody. Unwatched, shots go through it. The view never counts as narrower than 28 degrees to a side, so aiming down a scope or a narrow phone isn't a disadvantage.
- **Fair play**: it can't touch somebody who has not seen it once (it waits at 8 m), never appears in plain view, takes the last steps only where it could walk, and stays 10 m off while its player is on the tactical map or still loading. AI squadmates and turrets shoot it only within 15 m of its player.
- **Where**: survival only: timed and unlimited Overrun from about a minute in, Hive Rounds and Breakwater from round 3, then 75 to 110 s after the last one is gone; one at a time for every three people. No round waits for it, and it isn't on the first person radar.
- **Looks**: `Mirrors.double(e)` hands the map and first person a stand-in of the same class, tier and weapon, drawn by the same code as any troop; nothing extra to download. On the map it has a silver ring. The heartbeat, dark edges and cracked screen are `src/fps/mirrorFx.ts`.
- **Co-op**: the hunted player's own screen says whether it sees the double (`sees` and `eyes` in `ManualCtl`), the host decides everything else (`mr` in the Overrun snapshot); guests never see it glide.
- Test, no browser needed: `npm run test:mirror` (every mode, both maps, a host and a guest; `SEED=2` for other dice).

### The hive strikes with its whole body (t257)

Every attack of every monster a player can be (41 of them, on 13 bodies) has its own movement and its own mess, seen by whoever plays the
monster and by whoever stands in front of it, co-op guests included. Before, nearly all of them shared one third-of-a-second lunge.

- `src/game/acts.ts` notes which attack a monster is doing and since when. It is written beside the rules and never read by them: damage, reach,
  cooldowns and the frame a blow lands on are what they were. Guests learn of other monsters' bites through one more bit of the snapshot.
- `src/fps/attackMoves.ts` holds the movements as short tracks of poses. The rules hurt at the press, so the strike is there within four frames;
  the wind-up is the last fifth of a second of the cooldown while it keeps hitting, or the warning time of the abilities that have one.
- `src/fps/attackBend.ts` bends the body in the vertex shader (thrust over planted feet, fore body, abdomen, forelegs or scythes), so it works on any
  model. The Beekeeper lifts the arms of its own skeleton, and the Dreadnought, the Weaver, the Bramblehead and the Worm King move their joints.
- `src/fps/attackFx.ts` throws the pieces: blood on soldiers, sparks on steel, claw strokes, dust, earth, acid, ichor, silk, furnace smoke. It draws from the
  pools of `vfx3d.ts`, so weak devices get fewer pieces and Reduce flashing dims the light. `Effect.look` marks blows that are no explosion: a giant's
  smash breaks the ground instead of bursting into flames, on the map too.
- Fixed on the way: the Weaver's arms, legs and head had stopped following her body in 3D, and the Scarab's laser started inside it, not at the gun.

`npm run test:acts` checks the movements.

### A landing spot at the end, and a shield that cracks (t255, t256)
- **Landing spot** (`src/overrun/uplink.ts`, numbers in `UPLINK`): survival against the clock no longer ends by waiting. With 90 s left (40 % of a very short match) a circle of 10 m opens on level ground 16 to 50 m from the team. The clock runs at full speed while a survivor stands in it and at a quarter of that while it is empty.
- **The rescue flight** is in sight for the last 24 s, shoots what comes near the circle for the last 14 s, and lands when the clock is out: that wins the match. The Final Surge comes as before. Players on the hive's side win time by clearing the circle.
- AI squadmates go and hold it. Guests get the spot and who is in it with the snapshot (`ev`). First person shows Last Signal's beacon, ring and aircraft (`rescue.ts`), a marker on the screen and one on the small map. Matches without a limit, Hive Rounds and Last Signal end as they did.
- **Shield Warden**: its shield is a shell of 68 glass plates (`src/fps/shellMesh.ts`) that cracks, loses plates and bursts, in first person (`shell3d.ts`, over whatever body the bug has) and on the map (`src/render/shellArt.ts`). In first person nothing showed it before. In survival it holds 260 damage (`SHIELD_OV`) instead of 50, so it takes about a dozen rifle shots, not three.
- Test, no browser needed: `npm run test:uplink` (both maps; `SEED=2` for other dice).

### Hive nests, and the airship's new model (t251)
- **Hive nests** (`src/overrun/nests.ts`, numbers in `NEST`): in survival against the clock and without a limit, a nest breaks out of the ground 20 to 38 m from a survivor, the first after 55 s and then every 75 s, two at most and none in the final surge. Two or three bugs crawl out of it every 8 s (5.5 s late in a match), on top of the horde, until it is destroyed.
- **Blow it up**: every gun, blade and tower can hurt it, explosives do 2.5 times as much. It pays 200 ★, its blast kills the bugs beside it and the horde holds back for 9 s.
- **Finding it**: a shaft of amber light and smoke in first person, a triangle on the small map, the distance on top of the screen and a line in the feed that says which way.
- It is an ordinary enemy (`hive_nest`, `nest: true`) that stands still, so guests in co-op need nothing extra. Hive Rounds, Breakwater and Last Signal count their bugs and have no nests.
- `src/fps/nestMesh.ts` has the shape, `nests3d.ts` puts it in first person, `art_src/nest/` paints the map picture from the same triangles.
- **Sky Colossus**: `src/fps/blimpMesh.ts` follows its map art (riveted blue plates, brass bands, plated fins; one draw call, 10,000 triangles). Below half its health it trails smoke. `?creatures=old` shows the old file.
- Tests, no browser needed: `npm run test:nests` (both maps; `SEED=2` for other dice) and `npm run test:bloons3d`.

### New balloons in first person (t249)
- `src/fps/bloonMesh.ts` (plain triangles; `bloons3d.ts` for three.js): red, blue, green, yellow, pink, lead and ceramic follow their map art. One draw call each, 1,200 to 3,700 triangles. `?creatures=old` shows the old files.
- Test, no browser needed: `npm run test:bloons3d`.

### Teams and the way back (t246)

- **Choose your side**: survival's start screen has *Survivors* and *The hive*. On the hive's side you pick any mob or boss and hunt from the first minute (`pick` with `side: 'hive'`, `OvPlayer.side`), to the end of the match. If every person picks the hive, AI soldiers fill the team up to `SIDE_PREY` (3). Breakwater stays survivors only.
- **Back** (`src/ui/back.ts`): `goBack()` closes the topmost window. The floating *‹ Back* / *‹ Cancel* button, Android's back gesture and the gamepad's Ⓑ all call it. A new window goes into `PANELS` (over the whole screen) or `INLINE` (over a match, with its own *‹ Back*).
- Tests: `tests/e2e_teams.mjs [map] [rounds]`, `tests/e2e_teams_mp.py`, `tests/e2e_back.mjs`.

### Boss places (t248)
- **Two people** on the hive's side can be bosses at once (`DOWN.bosses`); it was one. **An AI never holds a place against a person**: before, a fallen AI squadmate that rose as a boss kept every person out until it died. AIs still want a hive without any other boss.
- **Early boss**: the first boss rises after 6 s (was 12), also when you started as a mob (that was 30 s). A boss that falls still costs 30 s, whatever you pick in between.
- **The screen says why**: when both places are taken the boss cards are locked, with the names of the two bosses, on the start screen too (a guest's pick used to be turned down with only a passing message).
- Fixed: with others in the hive, choosing a boss again after yours fell took 55 s instead of 30, and a mob 30 s instead of 5.
- Test: `npm run test:boss` (no browser needed).

### Bramblehead (t244)
A patched balloon skull on vines that floats down the lane. All of its rules are in `src/game/vines.ts`; the 3D model, barriers, bombs and paths are in `src/fps/bramble3d.ts`.
- **It floats** (t245): tail over a metre off the ground (`VINE.hoverM`), gliding over bumps, no steps or footsteps, no legs to cripple; a player's one gathers way and drifts to a stop (`VINE.glide`). Ground towers can still hit it.
- **Vine barriers**: each one is an enemy that stands still (`vine_wall`), so every gun, tower and blade already knows how to break it. The hive walks through, survivors don't. On the lanes it soaks up the fire meant for the bugs behind it.
- **Paths**: on the lanes it redirects the road: across a corner where there is one, else a bend away from your towers that bugs run along 1.5x as fast. In survival a 26 m strip: the hive runs on it, survivors wade.
- **Balloon bombs** (`vine_bomb`): let go by themselves, they drift to the closest troop or tower and burst. Shot in the air they just pop.
- **Playing it** (survival, on the hive's side): first ability = barrier where you point, second = path, attack = vine arms that sweep everyone in front. **1v1 Versus**: the invader has Bramblehead, Vine barrier and Redirect lane cards.
- Tests: `tests/e2e_bramble.mjs [map] [lanes|survival]`, `tests/e2e_bramble_mp.py [survival|versus]`.

### The Worm King (t243)
- A new survival boss, for the hive's AI and for players who turn: a heap of worms as big as a car with three giant fanged worms rearing out of it, 21,000 health when played, seen from behind.
- Every 8 % of its health lost tears a swarm off (at most 14 alive, 8 when a phone hosts). The pieces are mobs of their own: they hunt whoever is closest, survivor or tower, and split again when nearly dead. When the King falls it bursts into five more. Its heap shrinks with every piece.
- **Bite** (click), **Worm lash** (Q: 12 m ahead, kills), **Shed swarms** (R), **Eruption** (F: worms burst out of the ground where you point). Numbers: `KING` in `src/overrun/data.ts`; drawing: `src/fps/wormKing.ts` over the fluid heap of `wormSwarm.ts`.
- **Looks** (t266): one body for both views. `src/game/kingPose.ts` says where three giants with heads and two bends of others are this frame: they sway, rear back and strike, break out of the ground (2 s) and, when he dies, thrash, fall and sink (4.6 s). Nothing in the rules reads it; damage, health and timing are what they were.
  First person skins `assets/solid/worm_king2.glb` (428 KB, `lite` 124 KB) along it; the map strings pictures of his rings and heads, seen from above in 16 headings, along the same line (`src/render/kingArt.ts`, `assets/v3/worm_king_top2.webp`, 752 KB, loaded when the first one comes). Until a file is here the older heap is drawn.
  New pictures or a new model get a new file name (the 2), or a browser may pair an old one with new code. Dark plates and spikes on every ring, and jaws that never quite close, by the owner's wish: keep his outline jagged. Swarms wear the same dark red. Making them: `art_src/worm_king` (`model.py`, then `pack.mjs` for first person, `sheet.py` and `packtop.py` for the map, `portrait.py` for the menus).
- Test: `npm run test:wormking` (no browser needed), `tests/e2e_wormking.mjs [tropical|morro]`; online in `tests/e2e_hiveai_mp.py`.

### AI enemies (t242)
- **AI enemies** (0 to 7) in the survival menu and in an online room put AI players on the hive's side. They rise as monsters (one of them as a boss at most), hunt with their abilities, and rise again after every fall. They take no seat on the team and never hold the boss place against a person.
- The first rises after 10 s, the others 15 s apart, at 25 % health and damage growing to a player monster's full strength after 5 minutes; no bosses in the first 150 s (`HIVE_AI` in `src/overrun/data.ts`).
- Fixed: kills had stopped counting for medals and streaks (since t240).
- Tests: `tests/e2e_hiveai.mjs [tropical|morro]`, `tests/e2e_hiveai_mp.py`.

### The small bugs, from behind and tougher (t241)
- The Scavenger, Hunter, Charger and Brood Sac are played in third person like the bosses, so you see them walk and bite. On El Morro at night the body is one of the Hollow Garrison and the camera sizes to it. Monsters see better in the dark (`Night.eyes`), as they carry no flashlight.
- Health as a player's body: Scavenger 900 -> 2400, Hunter 1400 -> 3200, Brood Sac 2600 -> 5000, Charger 3000 -> 6500 (`risen` in `src/overrun/data.ts`). The wild ones keep theirs: rounds grow in numbers, not health.
- Two of El Morro's Hive Rounds spawn points were shut in by the walls; one moved out, one is gone.

### Playing for the hive, polished (t240)
- (Until t247 five deaths as a monster made you human again. Now whoever is with the hive, by choice or by falling, stays there; a reloaded host page keeps the sides too.)
- The Beekeeper's smoke reaches 28 m from its middle (`SMOKE`), twice as far; the wild one's 24 m, and on the lanes 460 px instead of 230. Whoever breathes it walks at half speed, cannot be healed by anything and burns: 3.5 % of full health a second from a player's Beekeeper, 1.5 % from a wild one, 1 % on the lanes. Clouds do not add up. Squadmates walk out of it.
- As a monster: an arrow to the nearest survivor, a count of survivors you brought down (+150 XP each, "Hunted" on the end screen), and the hive's win is yours there too. Kills by turrets you left behind no longer count for you.
- Bites do not go through walls or up cliffs; charmed monsters can be bitten back; hatching works on a full island; turrets aim at the closest monster, players included; a guest's monster stands where the guest sees it.
- A boss place held by a waiting AI goes to the first person who wants it, and a person who dies as a boss chooses anew when others are in the hive.
- What you do is seen and heard: a bite that lands marks the crosshair, a kill marks it red, a miss sounds like one, and a word says why it failed ("Too far", "Protected"). Acid, steps and boulders throw up splashes and dust in 3D; the Scarab's laser leaves its cannon.
- The camera looks over a boss's back, so its prey is not hidden behind it; the Zeppelin has a bombsight on the ground.
- The turn screen fits a phone held sideways, keeps a press while the seconds run, and news is worded for the side you are on.
- Tests: `tests/e2e_return.mjs [desk|touch]`, `tests/e2e_hiveside.mjs`.

### More bosses, and monsters worth playing (t237)
- Bosses: one from round 3 of Hive Rounds, every round from 5, two at once from 8, up to five (`bossesIn` in `src/overrun/data.ts`); a timed match brings them at set moments (`SURV.bossAt`), an endless one every 110 s. Six take turns; the Hive Leviathan comes only at the end (t258), and each has about three times its old health.
- Their big blow kills outright, towers too, after a red zone on the ground (`src/fps/danger3d.ts`). Each has a third attack (`Powers.third`): acid rain, laser sweep, split ground, web storm, bomb storm, shockwaves.
- A player's monster (`RISEN`, `risen` in `OV_MONSTERS`): its own, much higher health, 9999 for a bite, at most a second between attacks. Ordinary bugs keep their early-game health. A Brood Sac lays twins of itself (ten at a time). What a monster hatches holds up neither a round nor the next spawns.
- The Zombie Dreadnought scoops up a boulder, lifts it and throws it as far as you point (120 m); its landing spot is marked. The arms bend in the shader (`src/fps/giant.ts`).
- Every attack is a card with its key and name; `src/fps/keyGuide.ts` lists the keys of any body (H).
- Ten seconds of protection for a player who spawns, is revived or rises as a bug, counted once they can see. Survivors are not told which bug is a player.
- Wasps (`src/overrun/wasps.ts`), balloons and the tower-defense bugs come in survival too.
- Loading: leaving first person parks the 3D world and the next body wakes it (`?park=0` turns it off), shaders compile behind the curtain, and the navmesh is made in a worker.
- Tests: `tests/e2e_giant.mjs`, `tests/e2e_risen.mjs [desk|touch]`, `tests/e2e_wild.mjs`.

### As many towers as you can pay for, closer together, in more places (t236)
- Survival has no tower limit for players any more (it was 8). AI squadmates stop at `BOT_TOWERS` (8) each. Everything here is in `Game.ts` (`towerGap`, `openGround`, `spotWhy`) and holds for tower defense too.
- Two towers may stand about 2.2 m apart (it was 4.4 m); wide ones as close as their 3D bodies allow. Someone standing where a tower goes up can walk out of it.
- Any dry ground that is not the bugs' path, a wall, a building, a tree trunk or a steep face takes a tower: inside the fort of El Morro, the shores and breakwaters of Isla de Cabras. Share of the dry ground: 47 to 81 % on El Morro, 39 to 76 % on Isla de Cabras.
- How far you can build: see t258.
- Drawing: a tower made of many plain-coloured pieces is packed into one mesh (`loadTowerGlb`), and only the nearest 12 towers (24 on high) throw shadows. Sixty mixed towers cost 192 draw calls instead of 491.
- Test: `tests/e2e_tower_freedom.mjs`.

### A way out of survival (t236)
- ✕ Exit beside the pause button in first person, on the tactical map and on the character screens, and "Exit to main menu" in the pause menu. It asks first; a solo match holds while you decide. Test: `tests/e2e_exit.mjs`.

### Charmed enemies use their powers (t236)
- Whatever a Charmcap turns now fights with its own abilities, in survival and on the lanes (`src/game/charmPowers.ts`): the Beekeeper throws smoke (pink, so you know it is yours; the hive in it walks and bites at half strength) and bees, the Brood Sac hatches friendly Scavengers, Hunters pounce, Chargers charge, Gargoyles spit, a Worm Swarm splits for you, and the bosses bring laser, acid, webs, boulders, smashes and bombs.
- Friendly hatchlings last 30 s, at most 6 per parent, and earn nothing.
- Guests in a survival room now see which enemies were charmed. Bees sent back by a shield sting again.
- Test: `tests/e2e_charm_powers.mjs`.

### The Charmcap turns everything, bosses too (t235)
- Small enemies turn at any health, as before (30 / 120 / 400 HP by tier). Whatever is bigger (flyers, balloons, blimps, worm swarms, Hive Rounds troops) turns once 35 / 45 / 60 % of its health is left, and **bosses and Hive Brutes** at 20 / 25 / 30 %. Rules: `charmShare` in `src/entities/Tower.ts`, numbers in `src/data/towers.ts`.
- Bosses get a spore of their own (at most one every 10 s) so the short moment they are weak isn't missed. They wake up with 40 % of their health, take no room, hit everything around them and fight for you for 45 s. A turned boss pays its bounty and counts as beaten.
- Never another player's monster. In first person converts wear a turning pink halo. Tests: `e2e_charmcap.mjs`, `e2e_t28.py`.

## More towers hit aircraft (t235)
- The Hive Gargoyle could only be hit by Flak, Marksman, Apex Laser, Tesla Coil and a few boats and flyers. Now also by the Langstrom Beebox (its bees climb up to it), Solar Pea Fusion, Gatling Berry Bomber, Star Emperor, Frost Oakshield Bastion, Seedstream Gatling, Frontier Autoturret, Rail Lance, Arcane Scout and Arcane Mystic Obelisk (`antiAir` in `src/data/towers.ts`).
- Still ground and balloons only: Dart, Shadow and Glaive Scouts, Glue Slinger, Flame Melon Mortar; ground only: Snapjaw, Battle Tank. Test: `e2e_antiair.mjs`.

## Names over heads, recently played with (t234)
Online, every player has a name (friends list or the lobby). It floats over whatever they are playing in first person (soldier, tower, monster) and on the tactical map: team colour for allies, faint behind walls; red for players on the other side, and only while you can see them. AI squadmates have none.
The Friends list shows who you played with lately (up to 20, kept in this browser), with one button to send a request. Joining a room shares your name and friend code with the people in it.
Code: `src/net/names.ts`, `src/fps/nameTags.ts`, `src/net/friends.ts`. Test: `python tests/e2e_names_mp.py [survival|coop]`.

### No more sudden crashes (t233)
Every visit to first person used to leave its whole 3D world in memory (~40 MB each: opening the tactical map, turning into a monster, changing towers…) until the phone closed the page: three.js links shared textures and materials to the renderer that drew them. `src/fps/gpuTrack.ts` cuts those links on the way out. An error in one first-person frame no longer stops the picture for good, and when the phone takes the graphics away (switching apps) or every frame fails, the view is built again by itself. If a match still dies, the next bug report says what was going on (`lastCrash`, kept in the browser). Test: `npm run test:soak -- cycle|recover|chaos`.

### Tower panel on demand (t232)
In first person, aiming at your own tower only shows a small button (name and price). Tap it, or press U / O or gamepad Y, to open the upgrade panel, now smaller; its ✕, O, Esc or gamepad B closes it, and looking away for 3 seconds does too. The first press never buys anything. Test: `node tests/e2e_tower_menu.mjs`.

### Sturdier troops and turrets, life steal, a growing horde (t231)
Survival numbers (`src/overrun/data.ts`): gun troops have 1500-1800 health, the Knight 3600 and a 1920 shield. Turrets have x6 health in survival and x2 on the lanes (`TOWER_HP`). Whoever deals damage mends with part of it (`LEECH`: guns 10%, blades 25%, turrets 15%, tower-defense troops 3%; overkill doesn't count). Ordinary bugs keep their early-game health for the whole match; the horde grows instead (`RND.growPerRound`, `HORDE`: up to 60 alive at once, 38 when a phone hosts), in Hive Rounds, timed and timeless matches, and pays about the same per round in all. Their bite on survivors still gets stronger, and bosses, Hive Brutes and players' monsters hit survivors x6 (`OV_FOE`) so they stay dangerous. Test: `npm run test:horde`.
The Reactor building shows our own model again (it changes with every tier); the generated `bldg_reactor_trellis.glb` is no longer loaded.

### Solid walls everywhere, and towers you can climb (t229)
A new audit (`npm run test:ghosts`) walks all of El Morro and checks every step against everything that is **drawn**, not just what the wall check knew about: 2,228 steps went through something, now about a hundred do (nearly all of them falling down a sloped wall face, which has to stay open so nobody hangs there). What was wrong: the 1,750 cemetery tombs, the lighthouse, the exhibits and every prop were never solid; a wall between hip and chest height only blocked one of the two rays and let you through; and the parapet just past a ledge was missed. Low tombs are steps you hop onto; props, tree trunks, benches and huts stop you but not your shots (`Occluders` in `src/fps/occlusion.ts`, `Possess.bump`).
The wooden watch towers (one on each map) have stairs you can walk up, an open door and a cabin with a floor over open ground (`src/fps/towers.ts`, `Loft` in `src/data/terrain.ts`). Test: `npm run test:watchtowers`; `npm run test:reach` still floods the whole fort.

### Balloons in survival (t230)
Flocks of balloons join the bugs in timed Overrun, timeless matches and Hive Rounds, on both maps and online. They rise over walls, come down on the nearest survivor and burst on contact; popping one reveals the next colour (lead > pink x2 > yellow > green > blue > red), and each layer pays. Hive Rounds has a **balloon raid** on rounds 3, 8, 13..., led by a Sky Colossus from round 8; timed matches get one Colossus late on. Numbers: `OV_BLOONS` and `RAID` in `src/overrun/data.ts`; flight: `src/overrun/balloons.ts`. Test: `npm run test:balloons`.

### Your own controls (t228)
**Button layout** (main menu on phones, both pause screens): drag every first-person button and the move stick anywhere, resize them,
mirror for left-handers, set look speed and visibility. Kept per browser (`localStorage['bof.controls']`), measured from the nearest corner.
A thumb that lands on a button and **slides looks around** and presses nothing; only a tap presses (blows and the shield still act at once).
With a controller plugged in, first person's pause screen has look speed and swapped sticks. `src/ui/touchLayout.ts`, `src/ui/touchEditor.ts`; `tests/e2e_layout.mjs [WxH]`.

### Friends list (t227)
**👥 Friends** on the main menu: your friend code, an invite link (`?friend=CODE`), requests to accept, and who is online, what they
play and how far they are. **Join** goes straight into their running match (co-op defense, Hive Rounds, Overrun; not Versus or solo);
**Invite** asks an online friend into your room. A new request pops up on the menu with an **Accept** button (✕ = later: it stays in the list; during a match it waits for the menu). There is no account server: each browser keeps its own code and list
(`localStorage['bof.friends']`) and answers friends directly over PeerJS while the game is open. Nobody sees your status before you
both accepted. Clearing the browser's data loses the code, and another browser is another code. `src/net/friends.ts`, `src/ui/Friends.ts`; `tests/e2e_friends.py [relay|rtc]`.

### Online matches survive the host's page (t226)
The match used to live only in the host's open page: a phone call or an iOS reload ended it for everybody. Now the host saves it every
8 s and a reload opens the **same room code** again; guests get back in by themselves. Every guest holds a copy, so after 15 s without
the host they can **carry on without the host**, and the host rejoins as a guest. The wave or round that was running starts over.
The room code shows during the match (player bar, pause screens). `src/net/room.ts`; `tests/e2e_room.py [coop|hive|menu]`. Own PeerServer: `localStorage['bof.broker']`.

### Gear station, thicker beekeeper smoke, steady phones (t224)
- **🧰 Gear Station** in every survival mode, a few steps from the start: walk up, press F (Ⓨ / the USE button on a phone) and change character. You keep your ★, towers, bought perks and share of health; only the perks that came with the old character are swapped. Breakwater offers the Marine and the Knight. Online the host decides (`changeClass` in `src/overrun/Overrun.ts`, menu and locker in `src/fps/gear.ts`).
- **Beekeeper**: smoke radius 7 → 14 m when you play him, 6 → 12 m from an AI one in survival, 130 → 230 on tower-defense lanes; denser in 2D and first person. Health 320 → 520 (yours), 170 → 300 (AI, survival), 55 → 90 (tower defense), so he is worth a little more.
- **Phones** (`src/ui/phone.ts`): the page no longer zooms on a pinch, a double tap or a text field; swipes in from the edge are held; a back gesture asks before it ends a match; leaving the app pauses a solo match. The game can be put on the Home Screen, where it runs without the browser around it (iPhone: Safari, Share, Add to Home Screen).
- The Recon Sweep streak no longer draws brackets round every monster; the team still hits 20 % harder.
- Isla de Cabras: the breakwater test (`Game.onShoal`), asked for every step of every hunting bug, now reads a lookup grid. It was the largest single cost of a busy survival match and made phones stutter.
- Tests: `tests/e2e_gear.mjs [map] [desk|touch|pad] [overrun|hive|mission]`, `tests/e2e_gear_mp.py`, `tests/e2e_phone.mjs`.

### Survival without a time limit (t223)
- Survival (solo and online) now starts with **♾ No time limit**: the match ends only when the whole team has fallen. 3, 5, 8 and 15 minutes are still there; Hive Rounds is unchanged. The clock counts up, and the best time is kept in the browser.
- The hive reaches full strength after 10 minutes (`ENDLESS.ramp`); from then on bugs, Brutes and the Weaver get 8 % more health per minute, up to ×6. Surges and supply drops keep coming, the Weaver returns every 7 minutes, and there is no Final Surge.
- `matchMin`: -1 = no limit (`NO_LIMIT`), 0 = Hive Rounds. Test: `tests/e2e_endless.py [solo|online]`.

### Shared income (t222)
- **Co-Op Defense**: kills, farms, Supply Pads, wave bonuses (also for calling a wave early) and scrap are split equally between the players, whoever earned them. It used to be half for the owner of the tower or troop and the rest split. Everybody still has a wallet of their own; selling or cancelling pays back only the player who does it.
- **Survival / Hive Rounds**: ★ from kills, hits and supply drops are split equally between everyone still on the survivors' side, AI squadmates and fallen players included. Personal rewards (reviving, the Mystery Cache you paid for) stay personal.
- The total stays the same, and fractions carry over, so nothing is lost to rounding.
- Test: `tests/e2e_shared_income_mp.py [coop|survival]`.

### Joining a running match, teams of eight, the scope (t205)
- **Coming back**: a player who drops keeps the seat, wallet, towers and survivor. The page reconnects by itself for four minutes; after a reload or a closed tab, the main menu shows "Rejoin your match". A returning browser is recognised by its seat token and replaces its own old link, so nobody has to wait for the 15 s timeout.
- **Joining late**: in Co-Op Defense (4 seats) and Survival (8), friends can enter with the code while the match runs, and the host may start alone. They get half of what the others have earned on average. Versus only takes back the two who started.
- **Survival teams**: 1-8 between players and AI squadmates. When the team is full, someone who joins replaces an AI squadmate. Past four the number of bugs alive at once grows slower and the host sends 10 updates a second instead of 15.
- **Room code**: a host that loses the matchmaking server for a moment keeps the room; it used to close it when the server still held the old code.
- **Marksman scope**: a real reticle, drawn under the HUD and the touch buttons (the black surround used to hide FIRE and AIM on phones).
- Tests: `tests/e2e_join.py [coop|survival]`, `tests/e2e_scope.mjs [tower|breakwater] [phone|desktop]`.

### Sculpted towers (t204)

- `src/fps/towerSculpt.ts` models eleven towers in code after their 2D art, three tiers each: Shadow / Arcane / Apex / Glaive Scout, Seedstream Gatling, Gatling Berry Bomber, Solar Pea Fusion, Star Emperor, Frost Oakshield Bastion, Charmcap and Snapjaw. They replace the block monkeys (`tower_ninja|wizard|apex.glb`, no longer loaded) and the cone-and-ball plants.
- One mesh for the base and one for the part that aims, one shared material, cached geometry; 1 / 0.85 / 0.6 detail on high / medium / low.
- Test: `node tests/e2e_towers.mjs morro|tropical high|medium|low [outDir|-] [tiers]`.

### Weak spots on a limb (t203)

- In first person the glowing red weak spot sits on a leg joint (which leg varies per enemy) and moves with it: `src/fps/weakLimb.ts`. Hitting it scores the critical; the head and centre are normal hits. Shooting legs elsewhere still breaks them.
- Test: `node tests/e2e_weaklimb.mjs morro|tropical high|medium|low [outDir|-] [ids]`.

### Futuristic Beekeeper (t202)

- Ground enemy `apiarist`: every 5.5 s he drops a smoke cloud (radius 130 px, lasts 4.5 s). Towers and troops it touches fire 30 % slower; the effect lasts 4.5 s and refreshes while they stay in it. Clouds do not stack.
- Appears from wave 7, in procedural waves (every fourth), and in survival (6 m clouds). Numbers: `smoker` in `src/data/enemies.ts`; rules: `Game.tickSmoke`.
- Model `src/fps/apiarist3d.ts`, first-person smoke `src/fps/smokeFx.ts`, sprite `bug_apiarist.webp` cut from the owner's concept art.
- Test: `node tests/e2e_apiarist.mjs morro|tropical high|medium|low [outDir|-] [rules|fp]`.

### Bugs and infantry sculpted in code (t201)

- `src/fps/bugs3d.ts` (seven bugs) and `src/fps/troops3d.ts` (marine, ODST and Aegis, three tiers each) follow the 2D sprites. Each one is a single mesh and draw; colour, gloss, glow, camouflage and the leg rig live in vertex attributes (`src/fps/creature.ts`).
- Legs swing from the hip and fold at the knee by the metres really walked; soldiers brace when they stop. Shadows use the same motion. The undead of the El Morro night reuse the soldiers.
- `<name>@lo` is the light mesh, used beyond 16 m on high quality and everywhere on medium, low and phones. `?creatures=old` brings the earlier models back.
- Test: `node tests/e2e_creatures.mjs [morro|tropical] [high|medium|low] [outDir|-] [bugs|troops|far]`.
