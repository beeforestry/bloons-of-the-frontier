# Troop models in progress (t219)

`raw/` holds untouched image-to-3D bodies, not used by the game yet. Generated with Microsoft TRELLIS (MIT) through the public
Hugging Face Space `trellis-community/TRELLIS` from our own sprites `public/assets/v3/{paladin_1,ranger_2,line_watch_0}.webp`.
Next: rig and bake them like `art_src/glb_t207` (output `public/assets/glb/unit_<id>_<tier>_skin.glb`), which replaces the sculpted
stand-ins in `src/fps/folk3d.ts` automatically.

`ref/` holds reference pictures supplied by the project owner: a monkey body without a weapon and a sniper monkey.
