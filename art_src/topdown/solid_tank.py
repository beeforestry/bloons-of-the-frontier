"""python solid_tank.py out_dir texture_px samples look... : ../glb_bulwark/bake.py with the photoreal paint of the map pictures (trial, first person)."""
import sys, os, runpy; H = os.path.dirname(os.path.abspath(__file__)); B = os.path.join(H, '..', 'glb_bulwark'); sys.path[:0] = [H, B]
import parts, real
def shown(f, glow=False):
    def g(name, *a, **k):
        m = f(name, *a, **k); nt = m.node_tree
        if 'OUT_COLOR' not in nt.nodes:
            e = nt.nodes.new('ShaderNodeEmission'); e.name = 'OUT_COLOR'; b = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None); s = b.inputs['Base Color'] if b and b.inputs['Emission Strength'].default_value < .01 else (b.inputs['Emission Color'] if b else next(x for x in nt.nodes if x.type == 'EMISSION' and x is not e).inputs[0])
            if s.links: nt.links.new(s.links[0].from_socket, e.inputs[0])
            else: e.inputs[0].default_value = s.default_value
            if glow: m['glow'] = a[0]
        return m
    return g
parts.paint, parts.glow = shown(real.paint), shown(real.glow, True); sys.argv = ['bake.py', *sys.argv[1:]]; runpy.run_path(os.path.join(B, 'bake.py'), run_name='__main__')
