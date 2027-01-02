# Military assets (t42) — all CC0 1.0 (public domain)

| Asset | Author | Source | Used for |
|---|---|---|---|
| Weapon Pack (rifle, smg, shotgun, sniper, pistol, rocket launcher) | Kenney (kenney.nl) | https://opengameart.org/content/weapon-pack (weaponPack_assets.zip) | first-person viewmodels, mounted turret MGs |
| Survival Kit (barrels, crates, tent, barricade fence) | Kenney (kenney.nl) | https://opengameart.org/content/survival-kit (kenney_survival-kit.zip) | map props (supply / fuel / tent / barrier clusters) |
| Animated Tank Pack (3 tanks) | Quaternius | https://poly.pizza/bundle/Animated-Tank-Pack-0tfvbeAJkU | M808 Battle Tank tiers + Scorpion troop |
| Helicopter | kazuma (via Poly Pizza) | https://poly.pizza/m/EQJ2MECUbx | AH-9 Gunship |
| Human Rig & Locomotion/Action Animations (idle, walk, run, death, rifle, sword, bow, work) | Mesh2Motion (mesh2motion-app / mesh2motion-assets) | https://github.com/Mesh2Motion/mesh2motion-app (CC0 1.0 rigs & animations; MIT app code) | Human troops skeletal animation (`public/assets/m2m/human_anims.glb`) |
| Dragon, Kaiju, Spider & Bird Rigs and Animations (idle, walk, fly, flap, glide, fire-breath, roar, attack, bite, death) | Mesh2Motion (mesh2motion-app / mesh2motion-assets) | https://github.com/Mesh2Motion/mesh2motion-app (CC0 1.0 rigs & animations; MIT app code) | Wyverns, Cinderwyrm & Bosses skeletal animation (`public/assets/m2m/{dragon,kaiju,spider,bird}_anims.glb`) |

Sandbag walls are procedural (our own). ITHappy "Military FREE" was requested but its download is account/email-gated, so it was not used.
GLBs converted/optimised to `public/assets/military/`; 2D sheets rendered from them by `art_src/tools/mil_sprites.py`.

## Ground textures (t46) — CC0, Poly Haven (https://polyhaven.com/license)
1K diffuse maps, re-encoded to 1024² WebP in `public/assets/tex/`. They are used as tiled detail on the first-person ground.
| File | Source asset | Author |
|---|---|---|
| grass.webp | Leafy Grass — https://polyhaven.com/a/leafy_grass | Charlotte Baglioni |
| sand.webp | Coast Sand 01 — https://polyhaven.com/a/coast_sand_01 | Rob Tuytel |
| dirt.webp | Dirt — https://polyhaven.com/a/dirt | Charlotte Baglioni |
| cobble.webp | Cobblestone Floor 08 — https://polyhaven.com/a/cobblestone_floor_08 | Rob Tuytel |
| rock.webp | Aerial Rocks 02 — https://polyhaven.com/a/aerial_rocks_02 | Rob Tuytel |
| water_n.webp | Procedural tileable water normal map (our own, generated with numpy) | — |

## t50 — 3D nature props + warzone ground (all CC0)
| asset | source | author |
|---|---|---|
| public/assets/flora/*.glb (palms, oak, pine, trees, bushes, rocks, stumps, log) | Nature Kit 2.1 — https://opengameart.org/content/nature-kit (kenney.nl) | Kenney |
| tex/burned.webp | Burned Ground 01 — https://polyhaven.com/a/burned_ground_01 | Rob Tuytel |
| tex/mud.webp | Brown Mud — https://polyhaven.com/a/brown_mud | Rob Tuytel |
| tex/dryground.webp | Dry Ground 01 — https://polyhaven.com/a/dry_ground_01 | Rob Tuytel |
Burnt/dead plant variants are recoloured + reshaped Nature Kit models; wrecks are the existing military renders/GLBs, charred.

## t51 — textured first person (all CC0 1.0)
| asset | source | author |
|---|---|---|
| flora_tex/palm.glb (all palms, burnt = charred shader tint) | Palm Tree — https://grab3d.com/models/nature/palm-tree/ | Grab3D |
| flora_tex/oak.glb (garden oaks/trees) | Oak Tree — https://grab3d.com/models/nature/oak-tree/ | Grab3D |
| flora_tex/jungle.glb (detailed / jungle trees) | Jungle Tree — https://grab3d.com/models/nature/jungle-tree/ | Grab3D |
| flora_tex/pine.glb | Pine Tree — https://grab3d.com/models/nature/pine-tree/ | Grab3D |
| flora_tex/dead.glb (burnt trees) | Dead Tree — https://grab3d.com/models/nature/dead-tree/ | Grab3D |
| flora_tex/bush.glb (hedges, roses, bushes) | Bush — https://grab3d.com/models/nature/bush/ | Grab3D |
| flora_tex/fern.glb (ferns, monstera, tropical bushes) | Fern — https://grab3d.com/models/nature/fern/ | Grab3D |
| flora_tex/grass.glb (grass clumps) | Grass Clump — https://grab3d.com/models/nature/grass-clump/ | Grab3D |
| military/gun_rifle_ph.glb (rifle/sniper/shotgun/SMG viewmodels) | Bolt Action Rifle 7.62 — https://polyhaven.com/a/bolt_action_rifle_7_62 | Poly Haven |
| military/gun_pistol_ph.glb | Service Pistol — https://polyhaven.com/a/service_pistol | Poly Haven |
| tex/glove.webp, glove_n.webp | Brown Leather — https://polyhaven.com/a/brown_leather | Poly Haven |
| tex/fabric.webp, fabric_n.webp | Denim Fabric 04 — https://polyhaven.com/a/denim_fabric_04 | Poly Haven |
| ~~tex/sky_env.hdr~~ (replaced in t130, see below) | Kiara 7 Late Afternoon HDRI — https://polyhaven.com/a/kiara_7_late-afternoon | Greg Zaal (Poly Haven) |
Converted by art_src/tools/fp_assets_t51.mjs: LOD0 thinned to ~45 %, LOD1 ~25 % of that, 512 px WebP textures, meshopt.

## t53 — El Morro map rebuilt from real public-domain data
- **Aerial imagery (2D map background + first-person ground texture):** NOAA National Geodetic Survey (NGS) Emergency Response Imagery, Hurricane Maria, flight of 2017-09-24, layer `20170924b-rgb`, ~25 cm GSD. XYZ tiles `https://stormscdn.ngs.noaa.gov/20170924b-rgb/{z}/{x}/{y}` (zoom 19). NOAA InPort catalog item 52283; bulk GeoTIFFs: https://coastalimagery.blob.core.windows.net/digitalcoast/HurricaneMaria_2017_8507/index.html . License: U.S. Government work, not subject to copyright — public domain / **CC0-1.0**. Resampled, rotated (map +x = 142.8° CCW from east), cropped and colour-graded by `art_src/tools/morro_real.py`. Not Google imagery.
- **Elevation (first-person terrain + sniper line of sight):** U.S. Geological Survey 3D Elevation Program (3DEP) 1 m lidar DEM, project **PR_PRVI_E_2018**, tile `USGS_1m_x80y205_PR_PRVI_E_2018.tif` (EPSG:26919), https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/PR_PRVI_E_2018/TIFF/USGS_1m_x80y205_PR_PRVI_E_2018.tif (via The National Map). License: USGS data, **public domain** (credit: "U.S. Geological Survey"). Resampled to a 185 x 125 lattice (3 m), 0.2 m steps.
- Detail textures blended on the terrain are the existing CC0 ground textures (see groundTex.ts / earlier sections).

## Tropical Island map — Isla de Cabras, Toa Baja PR (t56)
| Asset | Source | License |
|---|---|---|
| maps/tropical.jpg, ground photo (z19/z20 orthomosaic) | NOAA NGS Emergency Response Imagery, Hurricane Maria, layer 20170924b-rgb (2017-09-24) — https://storms.ngs.noaa.gov/ | CC0 / US public domain |
| Terrain heights, LOS walls, deco mask | USGS 3DEP 1 m DEM, project PR_PRVI_E_2018, tile USGS_1m_x80y205_PR_PRVI_E_2018.tif | US public domain |

No Google Earth / Google Maps imagery is used.


## t57 — naval towers + rename pass
| Asset | Source | License |
|---|---|---|
| Tidebreaker Destroyer (procedural 2D + 3D) | Original geometry, metal palette matching Poly Haven / Kenney military look | Original (CC0 as project art) |
| Harbor Beacon (procedural 2D + 3D) | Original lighthouse; lantern uses MeshBasicMaterial glow | Original (CC0 as project art) |
| Bulwark Tank roof gunner (last tier) | Procedural add-on on Quaternius Animated Tank Pack | Quaternius CC0 + original |
Display names were renamed away from third-party game marks (Bloons / Halo UNSC / PvZ-likes). Internal ids kept for saves. No Google imagery; no ripped commercial game art.

## t64 — first-person PBR texture pack + painted vehicle/naval 2D (all CC0 / original)

Shared FP materials live in `src/fps/mats.ts` and tile maps under `public/assets/tex/`. Diffuse + normals are Poly Haven CC0 1K maps, re-encoded to WebP; fur/leaf/skin are original procedural tiles generated for this pass.

| File | Source asset | Author / license |
|---|---|---|
| tex/metal.webp, metal_n.webp | Metal Plate 021 — https://polyhaven.com/a/metal_plate021 | Poly Haven CC0 |
| tex/rust.webp, rust_n.webp | Rusty Metal 02 — https://polyhaven.com/a/rusty_metal_02 | Poly Haven CC0 |
| tex/iron.webp, iron_n.webp | Metal 006 / iron variant — https://polyhaven.com/a/metal_006 | Poly Haven CC0 |
| tex/wood.webp, wood_n.webp | Wood Floor Cork — https://polyhaven.com/a/wood_floor_cork | Poly Haven CC0 |
| tex/bark.webp, bark_n.webp | Bark Brown 01 — https://polyhaven.com/a/bark_brown_01 | Poly Haven CC0 |
| tex/concrete.webp, concrete_n.webp | Concrete Floor 02 — https://polyhaven.com/a/concrete_floor_02 | Poly Haven CC0 |
| tex/plaster.webp, plaster_n.webp | Plaster 02 — https://polyhaven.com/a/plaster_02 | Poly Haven CC0 |
| tex/cloth.webp, cloth_n.webp | Fabric Pattern 05 / denim family — https://polyhaven.com/a/fabric_pattern_05 | Poly Haven CC0 |
| tex/leather.webp, leather_n.webp | Brown Leather — https://polyhaven.com/a/brown_leather | Poly Haven CC0 |
| tex/fur.webp, fur_n.webp | Original procedural fur tile (numpy) | Original CC0 |
| tex/leaf.webp, leaf_n.webp | Original procedural leaf tile (numpy) | Original CC0 |
| t141 procedural trees (src/fps/proctree.ts): leaf / frond / needle / palm-bark canvas textures | Original, drawn in code | Original CC0 (branching approach after ez-tree, MIT, Daniel Greenheck) |
| tex/skin.webp | Original procedural skin tile (numpy) | Original CC0 |

Painted 2D (exception redo, matching v3 monkey quality): `public/assets/v3/unsc_{tank,heli,destroyer,beacon}_{0,1,2}.webp` — original AI-assisted digital paintings keyed to transparency; not traced from any commercial game. Sources under `art_src/military/paint_t64/`.

No Google imagery. No ripped commercial game art. Monkey / plant / troop 2D sprites were left as existing v3 paintings (FP-only upgrade for those).

## t65 — photoreal tank + lighthouse + attachment fixes (all CC0)

Bugfixes (first-person meshes): Siege Gunner cupola parented to turret roof (was placed using a bbox that included the antenna); Skyranger main/tail rotors mounted on cabin hub after a correct meshopt-safe blade strip; Harbor Beacon no longer a black pylon (`lam()` disabled `vertexColors` on procedural meshes + low-metalness photo paints).

| File | Source | License / author |
|---|---|---|
| tex/tank_olive.webp, tank_tan.webp, tank_n.webp, tank_rough.webp | Baked from Poly Haven [Metal Plate](https://polyhaven.com/a/metal_plate) + ambientCG [Metal035](https://ambientcg.com/view?id=Metal035) (olive/tan multiply) | CC0 |
| tex/tank_track.webp, tank_track_n.webp | Poly Haven [Asphalt 02](https://polyhaven.com/a/asphalt_02) | CC0 |
| tex/tank_iron.webp, tank_iron_n.webp | Poly Haven [Corrugated Iron 02](https://polyhaven.com/a/corrugated_iron_02) | CC0 |
| tex/lh_cream.webp, lh_paint_n.webp | Poly Haven [Plastered Wall](https://polyhaven.com/a/plastered_wall) + ambientCG [Paint001](https://ambientcg.com/view?id=Paint001) | CC0 |
| tex/lh_red.webp, lh_red_n.webp | Poly Haven [Roof 07](https://polyhaven.com/a/roof_07) (red-pushed) | CC0 |
| tex/lh_brick.webp, lh_brick_n.webp | Poly Haven [Brick 4](https://polyhaven.com/a/brick_4) | CC0 |
| tex/lh_rock.webp, lh_rock_n.webp | Poly Haven [Rock 06](https://polyhaven.com/a/rock_06) | CC0 |
| tex/lh_slate.webp | Darkened Corrugated Iron 02 bake | CC0 |

Sources staged under `art_src/tex_t65/` (jpg/zips); runtime uses WebP under `public/assets/tex/`. No Google Earth/Maps/Street View. No ripped game art.


## t67 / t68 — projectiles, lighthouse shaft, sandbag pile, 3D-from-2D enemies
- `public/assets/tex/sandbag.webp` + `sandbag_n.webp` — procedural hessian weave (original, CC0) for the connected sandbag berm.
- Enemy 3D colors/textures reference the game’s own painted `public/assets/v3/bloon_*.webp` / `bug_*.webp` sprites (not third-party game rips).
- Tower FP meshes continue to use procedural `towers3d.ts` (matched to 2D silhouettes) + prior Quaternius/Poly Haven CC0 vehicle assets.

## t71 Blender hero / bloon / gun GLBs
- `public/assets/glb/*.glb` — authored in Blender 4.3 on-box (`art_src/glb_t71/scripts/build_meshes.py`, `fix_look.py`). Unique teardrop bloons (lead straps / ceramic bands), low-poly primate tower heroes matching v3 palette, scavenger bug, viewmodel guns. Painterly colors / embedded v3 sprite mixes. No BTD/PvZ/Halo rips. No AI mesh dumps shipped raw.

## t72 Dart Scout 3D (tower_dart.glb, gun_dart.glb)
Original work, hand-modelled in Blender 4.3 by script (art_src/glb_t72/scripts/build_dart_scout.py) using the game's own painted
sprite public/assets/v3/dart_monkey_2.webp as look reference. All textures (fur, skin, plate, gold, leather, wood) are procedurally
generated by art_src/glb_t72/scripts/make_tex.py with a palette sampled from that sprite. No third-party meshes, textures, photos or AI meshes.

## t73 Marksman Scout 3D (tower_sniper.glb, gun_sniper.glb)
Original work, hand-modelled in Blender 4.3 by script (art_src/glb_t73/scripts/build_marksman.py) using public/assets/v3/sniper_monkey_2.webp
as look reference. Textures procedurally generated (art_src/glb_t73/scripts/make_tex.py, palette sampled from the sprite; fur/skin/leather reuse t72).
No third-party meshes, textures, photos or AI meshes.

## t76 first-person enemies 3D (bloon_*, bug_*, boss_* GLBs — 20 models)
- Original work: modelled procedurally in Blender 4.3.2 by `art_src/glb_t76/scripts/build_enemies.py` (lathe balloons/blimps, skin-modifier limbs), each matched by eye to our own v3 2D sprite (`public/assets/v3/*.webp`).
- Textures are procedural numpy noise/plate/chitin patterns generated in the same script. No third-party meshes, textures, photos or AI output; nothing from BTD, PvZ, Halo or Google imagery.

## t77 first-person Vanguard troops 3D (unit_* GLBs — 15 models — and 10 viewmodel gun_vg_* / gun_aegis_beam / gun_raider_* / gun_scorpion_* GLBs)
- Frontier Marines, Orbital Drop Troopers, Aegis Operative, Raider Buggy and Bulwark Scorpion, one model per upgrade tier.
- Original work: modelled procedurally in Blender 4.3.2 by `art_src/glb_t77/scripts/build_units.py` (skin-modifier undersuit, hand-placed
  armour plates, prism hulls/turrets, wheels/tracks), each matched by eye to our own v3 sprites (`public/assets/v3/{marine,odst,spartan,warthog,scorpion}_{0,1,2}.webp`).
- Textures are procedural numpy patterns (painted armour, vehicle panels, tyre and track treads) from `art_src/glb_t77/scripts/lib.py`, palettes sampled from those sprites.
- No third-party meshes, textures, photos, game assets or AI output. Not modelled on Halo (or any other game's) armour, helmets or vehicles; no Google imagery.

## t80 El Morro first-person accuracy pass (3D fort walls, garitas, lighthouse, plaza, flora, parked vehicles)
- **Fort geometry** (`public/assets/maps/morro/fort3d.dat`, 0.5 m height grid): U.S. Geological Survey 3DEP 1 m lidar DEM, project PR_PRVI_E_2018,
  tile `USGS_1m_x80y205_PR_PRVI_E_2018.tif` — **public domain** (credit "U.S. Geological Survey"). Resampled to 0.5 m, wall faces sharpened
  (shock filter), embrasures cut into the parapet ridges, masonry/parapet classes, by `art_src/tools/morro_fort3d.py` (original code).
- **Alignment / flora placement / plaza outline**: NOAA NGS Hurricane Maria imagery 2017-09-24 (`ground.jpg`, already in the game) — **CC0 / US public domain**.
  Flora spots (2286: scrub thicket, long-grass bank, lawn-edge tufts) traced from that aerial; the esplanade stays open grass.
- **Wall look**: Poly Haven Plaster 02 (`tex/plaster.webp`) and Rock 06 (`tex/lh_rock.webp`) — **CC0**; streak/mould/bare-stone masks,
  plaza arcade facade and the US / Puerto Rico / Cross-of-Burgundy flag textures are procedural canvas drawings (original).
- **Garitas, lighthouse, flagpoles, arcades, well**: original three.js primitives in `src/fps/morro3d.ts`.
- **Flora meshes**: existing Kenney Nature Kit / Grab3D CC0 models (see above). **Parked vehicles**: existing t77 Raider / Scorpion GLBs (original).
- **Reference only (not shipped, not traced into textures)**: HABS PR-7-SAJU-6 photos and measured drawings (Library of Congress, public domain);
  Wikimedia Commons photos (CC BY 4.0: Nils Huenerfuerst aerial May 2024, Thesavagenorwegian walls; CC BY-SA: EgorovaSvetlana, P. Hughes,
  Russellesq, Mariordo, Mookieperez, Ligocsicnarf89, Godot13) — used only to judge proportions/colours, listed in `art_src/refs_el_morro/CREDITS.json`.
  A Cults3D listing preview image (JulioCesar_76, paid STL) was looked at only as a massing check; the STL was **not** bought, downloaded or imported.
  No Sketchfab / 3D Warehouse meshes, no Google Earth/Maps imagery, no art from commercial games.

## t93 El Morro first-person graphics pass (earth/deck floors, main ramp + arch, wide stair + casemates, 3D plaza arcade + chapel, brick gun rings, walk-in garitas)
Shipped textures (all downscaled to 512 px WebP, `public/assets/tex/`), all **Poly Haven, CC0** (no attribution required; credited anyway):
| file | source | author(s) | licence |
|---|---|---|---|
| tex/mr_earth.webp | Red Laterite Soil Stones — https://polyhaven.com/a/red_laterite_soil_stones | Amal Kumar | CC0 |
| tex/mr_gravel.webp | Gravel Floor 02 — https://polyhaven.com/a/gravel_floor_02 | Jenelle van Heerden, Dimitrios Savva | CC0 |
| tex/mr_deck.webp | Dirty Concrete — https://polyhaven.com/a/dirty_concrete | Rob Tuytel | CC0 |
| tex/mr_plaster.webp | Damaged Plaster — https://polyhaven.com/a/damaged_plaster | Amal Kumar | CC0 |
| tex/mr_brick.webp | Castle Brick 02 Red — https://polyhaven.com/a/castle_brick_02_red | Rob Tuytel | CC0 |
| tex/plaster.webp (reused from t80) | Plaster 02 — https://polyhaven.com/a/plaster_02 | Poly Haven | CC0 |
- **Procedural (original code, `src/fps/morro93.ts`)**: weathering (grime streaks, ochre wash, black staining, exposed stone), wooden-door,
  brick gun-pivot ring and chapel-front canvas textures; all arcade / chapel / well / ramp / arch / stair / casemate / garita / parapet geometry.
- **Heights / layout**: the existing USGS 3DEP lidar grid (public domain) and NOAA NGS 2017 aerial (`ground.jpg`, public domain) from t80;
  the ramp, wide stair, casemate line and gun-ring spots were placed by reading those. No new external data was imported.
- **Reference only — NOT shipped, NOT committed, NOT traced or baked into any texture** (viewed only to judge shapes/colours; local copies stay
  in the git-ignored `art_src/refs_el_morro/user_share/`):
  - boricuaonline `ElMorroSanJuan07.jpg`
  - boricuaonline `ElMorroSanJuanSide03.jpg`
  - hellolittlehome `exterior-stairs-at-el-morro.jpg`
  - notaboutthemiles `A-sentry-box-at-El-Morro-San-Juan-Puerto-Rico.jpg`
  - the user's shared Google image of a garita interior; CC-BY-SA Wikimedia photos listed under t80 — reference only.
- No Google Earth/Maps imagery, no Sketchfab / 3D Warehouse / Cults meshes, no art from commercial games.

## t99 Isla de Cabras realism pass (real aerial/elevation, El Cañuelo fortlet, matched vegetation, CC0 floor classes, parked vehicles)
- **2D map + first-person ground photo** (`public/assets/maps/tropical.jpg`, `tropical/ground.jpg`): NOAA National Geodetic Survey
  Emergency Response Imagery, Hurricane Maria flight `20170924b` RGB tiles — **US Government work, public domain / CC0** (credit "NOAA NGS").
  Re-framed 230 m south of the t56 frame so Fortín San Juan de la Cruz ("El Cañuelo") sits on the map; composed at 0.125 m/px by
  `art_src/tools/tropical_real.py` + `compose_maps.py` + `map_x2.py` (original code).
- **Elevation** (`public/assets/maps/tropical/cabras3d.dat`, 0.5 m grid): U.S. Geological Survey 3DEP 1 m lidar DEM, project PR_PRVI_E_2018,
  tile `USGS_1m_x80y205_PR_PRVI_E_2018.tif` — **public domain** (credit "U.S. Geological Survey"). The island is bare-earth flat (≤ 2.2 m);
  the sea floor is a synthetic gentle shelf (the lidar has no bathymetry here).
- **El Cañuelo geometry**: carved into that grid by `art_src/tools/cabras_fort3d.py` (original code) from the **Historic American Buildings Survey
  HABS PR-7-SAJU-11 / PR-52 measured drawings and photographs** (Library of Congress / Wikimedia Commons, **public domain**): 24.4 m (80 ft) square,
  gun deck + parapet heights, embrasure spacing, the north-east corner garita, the east entrance with its stair, the terracotta cordon.
  Garita, cordon, lintel, cistern and iron guns are original three.js primitives (`src/fps/cabras3d.ts`, reusing the t93 `garita93` builder).
- **El Morro across the bay**: the existing t80 USGS lidar fort grid (public domain), placed ~1.4 km across the bay mouth.
- **Floor classes** (sand / riprap & breakwater rock / asphalt / stone / brick / deck), classified from the NOAA aerial: existing CC0 Poly Haven
  textures only — Coast Sand 01, Aerial Rocks 02, Cobblestone Floor 08 (Rob Tuytel), Castle Brick 02 Red (Rob Tuytel), Concrete Floor 02 (Poly Haven).
  No new textures were downloaded.
- **Flora / rocks** (3,909 placements: palms, bent palms, bushes, trees, lawn-edge and dune grass, shore riprap): positions traced from the
  NOAA aerial; meshes are the existing Kenney Nature Kit / Grab3D CC0 models. **Parked vehicles**: existing t77 Raider Buggy / Scorpion GLBs (original).
- **Reference only — NOT shipped, NOT traced into textures** (viewed to judge proportions/colours; files stay in the git-ignored
  `art_src/refs_canuelo/`, licences listed in `art_src/refs_canuelo/CREDITS.json`): Wikimedia Commons photos — CC0: dlovins99;
  CC BY 2.0: Arturo Donate, R9 Studios FL, in0_m0x0, Claudio Baldunciel; CC BY 2.5 / CC BY-SA 2.5: Norma Arbelo Irizarry;
  CC BY-SA 3.0: Jaro Nemčok, Carlo Giovannetti (Thief12); CC BY-SA 4.0: AllenMarrero, Caballero1967; public domain: National Archives
  "Causeway to Cabras Island (circa 1906)", Mariomaster1589 "Fortsanjuandelacruz.JPG".
  No Google Earth / Google Maps imagery, no Sketchfab / 3D Warehouse / Cults meshes.

## t101b — Old San Juan backdrop, Isla de Cabras boulders

- **Old San Juan behind El Morro** (`public/assets/maps/morro/oldsj.dat`, `oldsj.jpg`; built by `art_src/tools/oldsj_backdrop.py`):
  ground heights from the **USGS 3DEP 1 m lidar DEM**, project PR_PRVI_E_2018, tile `USGS_1m_x80y205_PR_PRVI_E_2018.tif` (**US public domain**),
  resampled to 3 m in the El Morro map frame; colour from the **NOAA NGS Hurricane Maria aerial**, layer `20170924b-rgb`, 2017-09-24, z18
  (**CC0 / US public domain**). Building footprints were classified from that aerial (bright roofs vs streets / trees / sea) and extruded
  2–4 storeys; facades are an original shader (pastel palette + window grid). No third-party meshes, no OpenStreetMap data, no Google imagery.
  Landmark positions sanity-checked against Wikipedia coordinates (facts only): Cuartel de Ballajá, Santa María Magdalena de Pazzis Cemetery, La Perla.
- **Riprap / breakwater boulders** (Isla de Cabras, first person): procedural three.js geometry (`src/fps/flora.ts` `boulderGeo`), textured with the
  existing Poly Haven **Rock 06** (`tex/lh_rock.webp`, `lh_rock_n.webp`, **CC0**). Replaces the faceted Kenney rocks. No new textures downloaded.


## Design inspiration (t103), no assets used
| Project | Author | License | What we took |
|---|---|---|---|
| Lightkeepers — https://github.com/vega-star/lightkeepers | vega-star | Apache-2.0 | The *idea* of towers applying elements that combine into stronger effects. Our element combos (`src/systems/Elements.ts`) are written from scratch: no code, art or data copied. |

## t123 — OpenStreetMap layouts for El Morro and Isla de Cabras
| Data | Source | License |
|---|---|---|
| Building footprints, heights / levels, footways, roads, widths, coastline, breakwaters, parks (enemy lanes, placement grid, first-person building volumes, Old San Juan backdrop mask) | **© OpenStreetMap contributors**, via the Overpass API — https://www.openstreetmap.org/copyright | Open Database License (ODbL) 1.0 |
| Aerial photo used to heal / repaint the lane strip | NOAA NGS Emergency Response Imagery, Hurricane Maria, layer 20170924b-rgb (z20) | US public domain / CC0 |
| Elevation along the lanes and under buildings | USGS 3DEP 1 m lidar DEM, PR_PRVI_E_2018 (already in the maps) | US public domain |
The derived files (src/data/osm.generated.json, the lanes / grid in src/data/maps.generated.json, public/assets/maps/morro/oldsj.dat) are a Produced Work from OSM data. Regeneration: tools/osm/README.md. The game shows "© OpenStreetMap contributors" on the minimap of both maps.

## t130 — photoreal pass: sky, El Morro stone, tropical plants, props (all CC0 1.0, Poly Haven — https://polyhaven.com/license)
Downloaded through the Poly Haven API and converted by `art_src/tools/sky_t130.py`, `art_src/tools/ph_flora_t130.mjs` and
`art_src/tools/ph_props_t130.mjs` (meshes simplified to a triangle budget, 512 px WebP textures, meshopt; leaf alpha merged into the base colour).
| File | Source asset | Author(s) | Used for |
|---|---|---|---|
| tex/sky_photo.webp, tex/sky_env.hdr | Kloofendal 48d Partly Cloudy (Pure Sky) — https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | Greg Zaal, Jarod Guest | first-person sky dome + matching environment light (replaces the Kiara 7 env) |
| tex/mr_coral.webp | Coral Fort Wall 02 — https://polyhaven.com/a/coral_fort_wall_02 | Dimitrios Savva | El Morro / El Cañuelo wall faces, guardhouse plinth |
| tex/mr_ochre.webp | Yellow Plaster — https://polyhaven.com/a/yellow_plaster | Rob Tuytel | ochre lime wash on the walls, El Morro guardhouse + huts |
| flora_tex/ph_fern_02.glb | Fern 02 — https://polyhaven.com/a/fern_02 | Rob Tuytel, Rico Cilliers | ferns (Puerto Rico maps) |
| flora_tex/ph_shrub_02.glb | Shrub 02 — https://polyhaven.com/a/shrub_02 | Rico Cilliers | large bushes (Puerto Rico maps) |
| flora_tex/ph_shrub_04.glb | Shrub 04 — https://polyhaven.com/a/shrub_04 | Rico Cilliers | bushes (Puerto Rico maps) |
| flora_tex/ph_calathea_orbifolia_01.glb | Calathea Orbifolia 01 — https://polyhaven.com/a/calathea_orbifolia_01 | Rob Tuytel, Rico Cilliers | broad-leaf tropical undergrowth (Puerto Rico maps) |
| military/ph_ammo_box.glb | Ammo Box — https://polyhaven.com/a/ammo_box | DanKit | supply caches |
| military/ph_metal_jerrycan_green.glb | Metal Jerrycan Green — https://polyhaven.com/a/metal_jerrycan_green | Ulan Cabanilla | supply / fuel caches |
| military/ph_barrel_01.glb | Barrel_01 — https://polyhaven.com/a/Barrel_01 | Jorge Camacho | supply / fuel drums |
| military/ph_wooden_crate_01.glb | Wooden Crate 01 — https://polyhaven.com/a/wooden_crate_01 | James Ray Cock | supply crates |
| military/ph_concrete_road_barrier.glb | Concrete Road Barrier — https://polyhaven.com/a/concrete_road_barrier | Amal Kumar | barriers |
The infantry viewmodel now uses the existing Poly Haven rifle / pistol (t51) on foot. The El Morro guardhouse (HQ) and huts are our own procedural models.

## Batch 1 open-source props — El Morro + Isla de Cabras (0 credits)
Downloaded and optimised by `scripts/fetch-open-assets.mjs` with the manifest `scripts/open-assets/batch1-morro-cabras.json`
(node transforms baked, simplified to a triangle budget, 512 px WebP textures, meshopt). Placed by `src/fps/openProps.ts`.
Sizes are the shipped files.
| File | Source asset | Author(s) | License | Used for |
|---|---|---|---|---|
| props/ph_cannon_01.glb | Cannon 01 — https://polyhaven.com/a/cannon_01 | Yann Kervran (rigging), James Ray Cock (modelling & textures), Poly Haven | CC0-1.0 | El Morro: naval cannons on the Santa Barbara battery and the main plaza |
| props/ph_dutch_ship_medium.glb | Dutch Ship Medium — https://polyhaven.com/a/dutch_ship_medium | James Ray Cock, Rico Cilliers, Nicolò Zubbini, Poly Haven | CC0-1.0 | El Morro: merchant ship at anchor in the bay (normal + metal/rough maps dropped, Blender decimated) |
| props/ph_wooden_lantern_01.glb | Wooden Lantern 01 — https://polyhaven.com/a/wooden_lantern_01 | James Ray Cock, Poly Haven | CC0-1.0 | El Morro battery + esplanade foot; Isla de Cabras shore |
| props/ph_treasure_chest.glb | Treasure Chest — https://polyhaven.com/a/treasure_chest | Rico Cilliers, Poly Haven | CC0-1.0 | El Morro battery + esplanade foot; Isla de Cabras shore |
| props/ph_wooden_crate_02.glb | Wooden Crate 02 — https://polyhaven.com/a/wooden_crate_02 | James Ray Cock, Jurita Burger, Poly Haven | CC0-1.0 | colonial crates on both maps |
| props/ph_anthurium_botany_01.glb | Anthurium Botany 01 — https://polyhaven.com/a/anthurium_botany_01 | Rob Tuytel (scan), Rico Cilliers (modelling), Poly Haven | CC0-1.0 | Isla de Cabras: tropical undergrowth on the south shore |
| props/ph_pachira_aquatica_01.glb | Pachira Aquatica 01 — https://polyhaven.com/a/pachira_aquatica_01 | Rob Tuytel (scan), Rico Cilliers (modelling), Poly Haven | CC0-1.0 | Isla de Cabras: small tropical trees on the south shore |
| props/oad_rowboat.glb | Celts rowboat — 0 A.D. art by Wildfire Games, https://www.wildfiregames.com/ (GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/0ad-art-glb, `objects/structures-celts-rowboat`) | Wildfire Games | CC BY-SA 3.0 — https://creativecommons.org/licenses/by-sa/3.0/ | Isla de Cabras: wooden rowboat moored off the south shore by El Cañuelo |
The rowboat GLB is an adaptation (transforms baked, meshopt re-encoded) of CC BY-SA 3.0 art; `props/oad_rowboat.glb` and its adapted mesh/texture data are distributed under CC BY-SA 3.0.
Poly Haven assets: https://polyhaven.com/license (CC0, no attribution required; credited anyway).

## TRELLIS.2 image-to-3D test (t168)
| File | Source | License | Used for |
|---|---|---|---|
| glb/tower_arcane_obelisk_trellis.glb | AI-generated with Microsoft TRELLIS.2 (https://github.com/microsoft/TRELLIS.2, MIT) through the public Hugging Face Space copy `cpuai/TRELLIS-2`, from our own 2D game sprite `public/assets/v3/arcane_obelisk_0.webp`. Optimised by `scripts/trellis2-optimize.mjs` (275k -> 12k tris, 512 px WebP, emissive rune mask, meshopt): 20.7 MB -> 328 KB | Generated from our own art; TRELLIS.2 code MIT | Arcane Mystic Obelisk tower in first person (all tiers; tiers 1-2 add floating crystals) |

Pipeline: `scripts/trellis2-generate.py` (image -> raw GLB) then `scripts/trellis2-optimize.mjs` (raw GLB -> game GLB).


## Batch 2 open-source defenses & fortifications — El Morro + Isla de Cabras (0 credits)
Downloaded and optimised by `scripts/fetch-open-assets.mjs` with the manifest `scripts/open-assets/batch2-defenses.json`
(node transforms baked, simplified to a triangle budget, 512 px WebP textures, meshopt). Placed by `src/fps/openProps.ts`.
Sizes are the shipped files.
| File | Source asset | Author(s) | License | Used for |
|---|---|---|---|---|
| props/ph_wooden_barrels_01.glb | Wooden Barrels 01 — https://polyhaven.com/a/wooden_barrels_01 (only the two intact barrels kept; broken pieces removed) | James Ray Cock, Poly Haven | CC0-1.0 | powder barrels: El Morro Santa Barbara battery + main plaza gun deck; Isla de Cabras shore supply cluster (295 KB) |
| props/ph_wine_barrel_01.glb | Wine Barrel 01 — https://polyhaven.com/a/wine_barrel_01 | James Ray Cock, Poly Haven | CC0-1.0 | powder kegs beside the barrels on both maps (156 KB) |
| props/gp_sandbag_wall.glb | sand bag wall 1 — Jeremy Eyring, Google Poly (archived at https://polygone.art/#page=model&guid=5JCK_lpTf4F; GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/google-poly-glb, `objects/sand-bag-wall-1-5jck-lptf4f`) | Jeremy Eyring | CC-BY-3.0 — https://creativecommons.org/licenses/by/3.0/ | sandbag traverses / firing posts on both maps (39 KB) |
| props/ob_watch_tower.glb | Watch Tower — tylerlherring, https://sketchfab.com/3d-models/cb1bea64a32f40dab5dcbab1e590588f (GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/objaverse-clean-glb, `objects/watch-tower-cb1bea64`) | tylerlherring | CC-BY-4.0 — https://creativecommons.org/licenses/by/4.0/ | wooden watchtower on the El Morro land approach and the Isla de Cabras fort approach (313 KB) |
| props/oad_palisade_bamboo.glb | Special palisade bamboo long — 0 A.D. art by Wildfire Games, https://www.wildfiregames.com/ (GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/0ad-art-glb, `objects/structures-special-palisade-bamboo-long`) | Wildfire Games | CC BY-SA 3.0 — https://creativecommons.org/licenses/by-sa/3.0/ | bamboo palisade lines on the El Morro land approach and the Isla de Cabras south shore (153 KB) |
| props/ph_modular_wooden_pier.glb | Modular Wooden Pier — https://polyhaven.com/a/modular_wooden_pier | Rico Cilliers, Poly Haven | CC0-1.0 | Isla de Cabras: wooden pier running from the south shore into the bay (405 KB) |
The bamboo palisade GLB is an adaptation (transforms baked, meshopt re-encoded) of CC BY-SA 3.0 art; `props/oad_palisade_bamboo.glb` and its adapted mesh/texture data are distributed under CC BY-SA 3.0.

## Batch 3 open-source frontier props — El Morro + Isla de Cabras (0 credits)
Downloaded and optimised by `scripts/fetch-open-assets.mjs` with the manifest `scripts/open-assets/batch3-frontier.json`
(node transforms baked, simplified to a triangle budget, 512 px WebP textures, meshopt). Two models got a small material
fix afterwards so they read well in bright daylight (well: metallic map removed + albedo lifted; royal palm: base-colour factor 0.5 -> 1.0). Placed by `src/fps/openProps.ts`. Sizes are the shipped files.
| File | Source asset | Author(s) | License | Used for |
|---|---|---|---|---|
| props/gp_royal_palm.glb | Royal palm tree — Google Poly (archived at https://polygone.art/#page=model&guid=7b7jN9aX3qS; GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/google-poly-glb, `objects/royal-palm-tree-7b7jn9ax3qs`) | Poly by Google | CC-BY-3.0 — https://creativecommons.org/licenses/by/3.0/ | royal palms on the El Morro glacis / esplanade side and the Isla de Cabras south shore; gentle breeze sway (115 KB) |
| props/ob_old_well.glb | Old Well — Glowbox 3D, https://sketchfab.com/3d-models/7fa29793eff14a7587ee0af15446a675 (GLB conversion: CodePawl, https://huggingface.co/datasets/codepawl/objaverse-clean-glb, `objects/old-well-7fa29793`) | Glowbox 3D | CC-BY-4.0 — https://creativecommons.org/licenses/by/4.0/ | stone well with shingled roof on the El Morro main plaza and the Isla de Cabras shore camp (147 KB) |
| props/ph_stone_fire_pit.glb | Stone Fire Pit — https://polyhaven.com/a/stone_fire_pit | Sebastian Platen, Poly Haven | CC0-1.0 | camp fire pit with flickering flame by the El Morro land-approach watchtower and the Isla de Cabras shore camp (175 KB) |
| props/ph_wooden_ladder.glb | Wooden Ladder — https://polyhaven.com/a/wooden_ladder | Miroslav Turura, Poly Haven | CC0-1.0 | wooden step ladder by the El Morro Santa Barbara battery stores and the Isla de Cabras shore stores (159 KB) |
| props/ph_lifebuoy.glb | Lifebuoy — https://polyhaven.com/a/lifebuoy | Hank Kaamura, Poly Haven | CC0-1.0 | lifebuoy laid flat by the El Morro plaza wall and on the flat shore at the Isla de Cabras pier entrance (166 KB) |

## Field tent canopy (PR #17)
The first-person field tent uses a project-authored flysheet, posts and guy lines with the existing [Poly Haven Fabric Pattern 05](https://polyhaven.com/a/fabric_pattern_05) material ([CC0](https://polyhaven.com/license)). The overhead tent sprite retains the Kenney Survival Kit reference listed above.

## TRELLIS image-to-3D towers (t179)
Generated with Microsoft TRELLIS (https://github.com/microsoft/TRELLIS, MIT) through the public Hugging Face Space `trellis-community/TRELLIS`, from our own 2D game sprites. Optimised by `scripts/trellis2-optimize.mjs` (≤12k tris, 512 px WebP, metalness 0 / roughness 0.85, meshopt) and brightened (gamma 0.6, saturation 1.15).
| File | Source | License | Used for |
|---|---|---|---|
| glb/tower_tesla_coil_trellis.glb | Microsoft TRELLIS image-to-3D from our own 2D sprite of the Tesla Coil (3.0 m tall, 10,959 tris, 110 KB) | Generated from our own art; TRELLIS code MIT | Tesla Coil tower in first person (all tiers; tier accents from tierFx.ts) |
| glb/tower_flame_melon_mortar_trellis.glb | Microsoft TRELLIS image-to-3D from our own 2D sprite of the Flame Melon Mortar (3.0 m tall, 7,775 tris, 94 KB) | Generated from our own art; TRELLIS code MIT | Flame Melon Mortar tower in first person |
| glb/tower_unsc_firebase_trellis.glb | Microsoft TRELLIS image-to-3D from our own 2D sprite of the UNSC Firebase; the flat ground slab TRELLIS added around it was trimmed, 2.6 m tall, 12,000 tris, 103 KB | Generated from our own art; TRELLIS code MIT | UNSC Firebase bunker tower in first person |
| glb/bldg_reactor_trellis.glb | Microsoft TRELLIS.2 image-to-3D (https://github.com/microsoft/TRELLIS.2, MIT) through the public Hugging Face Space copy `cpuai/TRELLIS-2` (resolution 512, seed 42, anonymous), from our own 2D sprite `public/assets/v3/reactor_2.webp`; optimised by `scripts/trellis2-optimize.mjs` (289k -> 11,494 tris, 512 px WebP, metalness 0.12 / roughness 0.78, blue emissive mask from the plasma glow, meshopt), 3.2 m tall, 3.2 m wide, base on y=0, 394 KB | Generated from our own art; TRELLIS.2 code MIT | Reactor pad building in first person on El Morro and Isla de Cabras (all tiers; tier accents from buildings3d.ts seated on the model's plasma cage, grows taller with each upgrade) |
| glb/tower_glue_slinger_trellis.glb | Microsoft TRELLIS image-to-3D (trellis-community/TRELLIS, seed 42) from our own 2D sprite glue_slinger_2.webp; the round ground slab TRELLIS added under it was trimmed, 1.8 m tall, 12,000 tris, 123 KB | Generated from our own art; TRELLIS code MIT | Acid Gunner (Corrosive Glue Slinger) tower in first person, replacing the old tower_glue.glb |
| glb/tower_money_monkey_trellis.glb | Microsoft TRELLIS image-to-3D (trellis-community/TRELLIS, seed 7) from our own 2D sprite money_monkey_1.webp; the flat ground plate TRELLIS added under it was trimmed, 1.8 m tall, 11,986 tris, 104 KB | Generated from our own art; TRELLIS code MIT | Money Monkey tower in first person (was procedural) |
| glb/tower_sunflower_trellis.glb | Microsoft TRELLIS image-to-3D (trellis-community/TRELLIS, seed 101) from our own 2D Sunflower sprite; cleaned with scripts/trellis-clean.mjs, 2.4 m tall, 11,224 tris, 293 KB | Generated from our own art; TRELLIS code MIT | Sunflower tower in first person (was procedural) |

## Blender hard-surface towers (t189)
| File | Source | License | Used for |
|---|---|---|---|
| glb/tower_unsc_autoturret.glb | Project-authored in Blender 4.3 by `art_src/glb_t189/build_autoturret.py`, modelled after our own 2D sprites turret_base_*.webp and unsc_autoturret_head_*.webp: octagonal olive armoured pedestal with hazard-striped corners, round socket ring, faceted ball turret, side ammo boxes with brass feed, top optics with amber lens and twin autocannons with cooling rings and muzzle brakes. 1.76 m tall, 9,640 tris, 13 flat PBR materials, meshopt + quantization, 126 KB | Original project art | Frontier Autoturret tower in first person (all tiers) |

## t191 — TRELLIS 3D boss GLBs (from project-authored v3 sprites)
Generated via Hugging Face TRELLIS (`trellis-community/TRELLIS`) from the project's own painted 2D sprites under `public/assets/v3/`, aligned to the `+X` enemy forward axis, daylight-lifted, and compressed with 768 px WebP + meshopt:
- `public/assets/glb/boss_scarab_trellis.glb` — Heavy Scarab Walker (from `boss_scarab.webp`, 178 KB, 13,270 tris, green plasma emissive)
- `public/assets/glb/boss_zeppelin_trellis.glb` — Giant Balloon Zeppelin (from `boss_zeppelin.webp`, 118 KB, 8,738 tris, origin-centred flyer)
- `public/assets/glb/boss_dreadnought_trellis.glb` — Zombie Dreadnought (from `boss_dreadnought.webp`, 180 KB, 13,530 tris)
- `public/assets/glb/boss_leviathan_trellis.glb` — Hive Leviathan — Final Boss (from `boss_leviathan.webp`, 215 KB, 16,999 tris, magenta eye emissive)
- `public/assets/glb/bile_titan_trellis.glb` — Bile Titan (from `bug_titan.webp`, 194 KB, 16,000 tris, green bile-sac emissive)

## t193 — Langstrom Beebox (Flora tower)
| Asset | Source | License |
|---|---|---|
| `public/assets/glb/tower_langstrom_beebox_{0,1,2}.glb` | Original 3D Langstroth apiary models generated locally in Blender (`art_src/glb_t193/build_langstrom_beebox.py`) for Balloons of the Frontier | Original / generated for the project |
| `public/assets/v3/langstrom_beebox_{0,1,2}.webp`, `public/assets/v3/bee_drone.webp` | Original painterly 2D sprites rendered & stylized from our Blender models for Balloons of the Frontier | Original / generated for the project |

## Soldiers and the Futuristic Beekeeper in 3D (t207)
Two bodies generated with Microsoft TRELLIS (https://github.com/microsoft/TRELLIS, MIT) through the public Hugging Face Space `trellis-community/TRELLIS`, from our own 2D game sprites. Cut, re-posed, decimated, unwrapped and painted with each unit's own sprite by `art_src/glb_t207/bake.sh`. No third-party models or textures.

| File | Source | License | Use |
|---|---|---|---|
| glb/unit_marine_{0,1,2}_skin.glb, glb/unit_odst_{0,1,2}_skin.glb, glb/unit_spartan_{0,1,2}_skin.glb | TRELLIS body from our own `v3/spartan_0.webp`; painted with our own `v3/{marine,odst,spartan}_{0,1,2}.webp` (9,000 tris + 2,970 far away, 1024 WebP, about 200 KB each) | Generated from our own art; TRELLIS code MIT | Soldiers in first person, El Morro's undead garrison |
| glb/bug_apiarist_skin.glb | TRELLIS body and paint from our own `v3/bug_apiarist.webp`; boots from the soldier body (9,500 tris + 3,134, 265 KB) | Generated from our own art; TRELLIS code MIT | Futuristic Beekeeper in first person |
| glb/unit_paladin_{1,2}_skin.glb, glb/unit_ranger_2_skin.glb, glb/unit_line_watch_0_skin.glb | TRELLIS bodies (same Space) from our own `v3/{paladin_1,ranger_2,line_watch_0}.webp`, rigged and painted with our own `v3/{paladin_1,paladin_2,ranger_2,line_watch_0}.webp` by `art_src/glb_t219/bake.sh` (6,100–8,300 tris, 2,100–2,900 far away, about 230 KB each) | Generated from our own art; TRELLIS code MIT | Paladin, Ranger and Militia in first person |

## The Weaver (t217)
The painting was supplied by the project owner (their own upload). Everything else is ours: `art_src/weaver_skin.py` cuts the 2D sprite and the three-panel skin from it, and `src/fps/weaver3d.ts` builds and animates the 3D body in code. No third-party model.

| File | Source | License | Use |
|---|---|---|---|
| v3/boss_weaver.webp, v3/boss_weaver_skin.webp | Painting supplied by the project owner, cut by `art_src/weaver_skin.py` | Project art | The Weaver on the map and in first person |

## Supply Depot (2026-12-28)
- `public/assets/glb/tower_unsc_depot_{0,1,2}.glb` — original project art modelled in Blender after our own `public/assets/v3/unsc_depot_{0,1,2}.webp`, with procedurally generated textures. Source: `art_src/glb_depot1228/`. No third-party assets.

## Bulwark Battle Tank, new graphics (Dec 28, 2026)
Map pictures `public/assets/v3/bulwark_0..9.webp` and first-person models `public/assets/glb/bulwark_0..9.glb`: original work, modelled, painted and rendered in
Blender 5.3 (Cycles) by our own scripts in `art_src/glb_bulwark/` (`parts.py`, `tank.py`, `render.py`, `post.py`, `bake.py`, `pack.mjs`). All paint is procedural.
No third-party meshes, textures, photos or AI images; not modelled on a tank from another game or film. The sun on the bow is the game's own emblem, and the
domed lookout of Mobile Command takes its idea from the garitas of El Morro.
The earlier tank art (`v3/unsc_tank_*.webp`, `military/tank_*`, see t42, t64, t65) stays in use for the Bulwark Scorpion troop and the wrecks on the maps.

## Natural surfaces of El Morro and Isla de Cabras — grown with MapSynth
| File | Made with | Author |
|---|---|---|
| tex/ms/*.webp (lawn, sand, wet sand, leaf litter, mud, paving, dune limestone, fort stone, tree bark: colour, height and roughness in three sizes) | [MapSynth](https://github.com/xirtus/mapsynth), MPL-2.0, commit 8b407c5, run as an offline tool with this project's own recipes (`scripts/mapsynth/materials.txt`). No photo went in | MapSynth by Andreas Xirtus; recipes: this project |

On these two maps they replace grass.webp, sand.webp, dirt.webp, cobble.webp and rock.webp (t46), mr_coral.webp on the walls and bark.webp on the trees. MapSynth's source is not part of this repository and nothing of it runs in the game.

## First-person hands (Dec 29, 2026)
| File | Source | Author | License |
|---|---|---|---|
| glb/fp_hand.glb, fp_hand_lite.glb (the shape and joints of the bare hand under the glove) | Generic hand of the WebXR Input Profiles assets, package `@webxr-input-profiles/assets` 1.0.20 — https://github.com/immersive-web/webxr-input-profiles | Amazon and contributors | MIT |

Everything on top is original work, made in code by `art_src/fp_hands/glove.py`: the glove (seams, knuckle guard, finger pads, leather grain), cuff, sleeve, camouflage and all textures (`tex/fp_glove_*`, `tex/fp_sleeve_*`). No photos, no AI images. How the hands lie on each weapon comes from `art_src/fp_hands/fit.py`. The licence of the hand shape:

> MIT License
>
> Copyright (c) 2019 Amazon
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is furnished
> to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice (including the next
> paragraph) shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
> FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS
> OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
> WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF
> OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Faces of the rangers and the Line Watch (first person)

Head shapes: the MakeHuman base body and its targets, by the MakeHuman community
(makehumancommunity.org), released as CC0 1.0. Shaped into two men by
`art_src/topdown/heads_shape.py`; skin, eyes, hair and beards are our own
(`art_src/topdown/faces.py`).

## The black dragon (t272)
| File | Source | License | Used for |
| --- | --- | --- | --- |
| solid/boss_dragon_fly.glb, solid/boss_dragon_stand.glb (and solid/lite/) | Microsoft TRELLIS image-to-3D (https://github.com/microsoft/TRELLIS, MIT, Space `trellis-community/TRELLIS`, seed 7) from the project owner's two reference pictures; cleaned by `scripts/trellis-clean.mjs`, hide, normal and roughness maps made by `scripts/dragon-skin.mjs`, optimised by `scripts/trellis2-optimize.mjs` (12.5k tris, 1024 px WebP, meshopt) | Generated from the project owner's pictures; TRELLIS code MIT | The dragon boss, flying and landed; its map pictures are rendered from the same models |

The three small dragons (t274: Cinder Scout, Ember Spitter, Ironscale) are the same light model recoloured in code; their map pictures (`v3/top/wyrm_*`, `v3/wyrm_*.webp`) are painted from it.

## Far-distance balloons and Sky Colossus (P2)

meshoptimizer by Arsène Kapoulkine (https://github.com/zeux/meshoptimizer), MIT license. Its simplifier derives the lighter far-distance meshes from the existing models.

## Music (2027-01-02)
- `public/assets/music/sebastian-song.mp3`: Music provided by Sebastián Medina-Rivera (project owner). Re-encoded as 112 kbps stereo MP3 for streaming; alternates with the synthesized tune.
