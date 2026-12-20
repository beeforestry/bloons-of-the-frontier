"""Blender 4.3, original decorative fort exhibit. Coordinates match existing render anchors."""
import bpy, math, sys, random
from mathutils import Vector
from pathlib import Path

out = Path(sys.argv[sys.argv.index('--')+1])
if out.exists():
    raise FileExistsError(out)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(41)
materials = []
for name,metal,rough in [('Painted cedar',.02,.73),('Patinated iron',.67,.42)]:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf=m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Metallic'].default_value=metal
    bsdf.inputs['Roughness'].default_value=rough
    vc=m.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name='Color'
    m.node_tree.links.new(vc.outputs['Color'],bsdf.inputs['Base Color'])
    materials.append(m)
wood=(.37,.092,.032)
edge=(.56,.213,.055)
dark=(.026,.036,.043)
iron=(.075,.101,.115)
gold=(.81,.435,.129)
def finish(c,mat=0):
    o=bpy.context.object
    o.data.materials.append(materials[mat])
    layer=o.data.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    for v in o.data.vertices:
        shade=rng.uniform(.81,1.12)
        layer.data[v.index].color=(*[x*shade for x in c],1)
    return o

def block(p,size,c,mat=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p)
    o=finish(c,mat)
    o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=o.modifiers.new('Edge highlight','BEVEL')
    mod.width=min(.014,min(size)*.2)
    mod.segments=1
    bpy.ops.object.modifier_apply(modifier=mod.name)

def roundel(p,r,d,c,n=12):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d,vertices=n,rotation=(0,math.pi/2,0),location=p)
    finish(c,0 if c in (wood,edge) else 1)

# Blender +Y becomes -Z in the exported glTF scene.
block((0,1.06,.32),(.91,1.65,.16),wood)
for y in (.48,1.68):
    roundel((0,y,.22),.084,1.23,iron)
    for s in (-1,1):
        roundel((s*.53,y,.22),.217,.145,edge,20)
        roundel((s*.535,y,.22),.224,.074,dark,20)
        roundel((s*.61,y,.22),.158,.018,wood,16)
        roundel((s*.632,y,.22),.087,.046,iron)
        roundel((s*.67,y,.22),.039,.035,gold,8)
for s in (-1,1):
    for j in range(3):
        y0=.25+.07*j
        y1=1.91-.29*j
        block((s*.334,(y0+y1)/2,.44+.125*j),(.16,y1-y0,.12),wood if j!=1 else edge)
    for y in (.52,1.18):
        block((s*.422,y,.56),(.045,.076,.43),iron,1)
        for z in (.415,.674):
            roundel((s*.45,y,z),.026,.027,gold,8)
    roundel((s*.3,.79,.814),.095,.36,dark)
    roundel((s*.482,.79,.814),.071,.024,gold)
# Stylized stepped outline and shaded flat inset, rendered as a static museum prop.
profile=[(-.80,.001),(-.8,.112),(-.83,.129),(-.83,.172),(-.77,.192),(-.67,.194),(-.61,.165),
         (-.53,.156),(.03,.163),(.05,.18),(.097,.18),(.12,.167),(.69,.201),(.72,.222),(.78,.222),
         (.81,.204),(1.36,.23),(1.39,.251),(1.45,.251),(1.48,.231),(1.84,.238),(1.9,.265),
         (1.98,.265),(2.01,.222),(2.073,.163),(2.1,.071),(2.16,.085),(2.22,.062),(2.24,.001)]
N=24
verts=[(r*math.cos(2*math.pi*i/N),y,.827+r*math.sin(2*math.pi*i/N)) for y,r in profile for i in range(N)]
faces=[]
for j in range(len(profile)-1):
    for i in range(N):
        a=j*N+i
        b=j*N+(i+1)%N
        faces.append((a,a+N,b+N,b))
mesh=bpy.data.meshes.new('Exhibit')
mesh.from_pydata(verts,[],faces)
mesh.update()
o=bpy.data.objects.new('Exhibit',mesh)
bpy.context.collection.objects.link(o)
bpy.ops.object.select_all(action='DESELECT')
o.select_set(True)
bpy.context.view_layer.objects.active=o
finish(iron,1)
for k,v in enumerate(mesh.color_attributes['Color'].data):
    j=k//N
    c=(.003,.004,.005) if j<2 else gold if j in (9,10,17,18,26) else iron
    v.color=(*[x*rng.uniform(.76,1.11) for x in c],1)
for p in mesh.polygons:
    p.use_smooth=p.index//N in (7,11,15,19)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.join()
bpy.context.object.name='San Juan | Museum carriage'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False)
