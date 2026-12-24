# Paladin, Ranger and Militia (t219 / t220)

`raw/` holds the untouched image-to-3D bodies, generated with Microsoft TRELLIS (MIT) through the public Hugging Face Space
`trellis-community/TRELLIS` from our own sprites `public/assets/v3/{paladin_1,ranger_2,line_watch_0}.webp`.
`bake.sh` turns them into `public/assets/glb/unit_{paladin_1,paladin_2,ranger_2,line_watch_0}_skin.glb`, which replace the sculpted
stand-ins of `src/fps/folk3d.ts` by themselves:

- `units.py` everything that is particular to one body: joints, weapon and cape boxes, metal tones. Start here for a new troop.
- `rig.py` turns it to +x, finds knees and ankles, leg weights (an archer's shoulders are turned so the arrow points ahead), loose capes.
- `geo.py` closed soles, unwrap, ambient occlusion. `fit.py` finds the camera the sprite was painted from.
- `paint.py` projects the sprite on, and recolours the sides it does not show with the sprite's own palette.
- `export.py` skeleton and texture into the game's format. `check.py` contact sheet beside the sprite.

Paladin tier 2 is the same figure in the art too, so it is the same body painted with its own sprite. The remaining tiers
(paladin 0, ranger 0/1, line_watch 1/2/3, monkey_soldier 0/1/2) are different figures and still need a body of their own.

`ref/` holds reference pictures supplied by the project owner: a monkey body without a weapon and a sniper monkey.
