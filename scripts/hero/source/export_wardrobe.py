"""Export evaluated wardrobe parts, fit keys and visibility tables.
blender -b -P export_wardrobe.py -- male-studio.blend /path/to/madness-engine/src/people/hero
"""
import sys, base64, gzip, json, itertools, ast
from pathlib import Path
import numpy as np
import bpy

source, dest = [Path(x).resolve() for x in sys.argv[sys.argv.index('--')+1:]]
bpy.ops.wm.open_mainfile(filepath=str(source))
s = bpy.context.scene
rig = next(o for o in s.objects if o.type=='ARMATURE')
rig.data.pose_position='REST'
ctrl=s.objects['WARDROBE']
root=ctrl.users_collection[0]
title='female' if source.stem.lower().startswith('female') else 'male'
original=(dest/(title+'.js')).read_text()
base=json.loads(gzip.decompress(base64.b64decode(original.split("'")[1])))
bones=[r[0] for r in base['rig']]
skin=next(g for g in base['groups'] if g['swatch']=='Skin')
objects=[o for o in root.all_objects if o.type=='MESH']
catalog=json.loads(root['Menu'])
labels={k.split('  ')[-1]:k for k in catalog}
choices={k:[v for v in catalog[key] if v] for k,key in labels.items()}
defaults={k:catalog[key][ctrl[key]] for k,key in labels.items()}
defaults['Top']=choices['Top'][0]
# Presets are data from the embedded Blender panel. Never execute a text block on export.
panel=ast.parse(bpy.data.texts['01  Wardrobe panel.py'].as_string())
constants={a.targets[0].id:ast.literal_eval(a.value) for a in panel.body if isinstance(a,ast.Assign) and a.targets[0].id in ('DYES','LOOKS')}
def srgb(rgb):
    return ''.join('%02x'%max(0,min(255,round((1.055*max(v,0)**(1/2.4)-.055)*255))) for v in rgb[:3])
colors={key:srgb(ctrl[key]) for key in constants['DYES']}
presets={}
for name,(code,palette) in constants['LOOKS'].items():
    presets[name]={k:catalog[key][int(d)] for (k,key),d in zip(labels.items(),code)}
    presets[name]['colors']=dict(zip(colors,('#'+v for v in palette.split())))

# Evaluate each control combination actually referenced by each Blender hide driver.
# For the main garment selectors only, the selected top and outerwear matter together.
rules={}
def update():
    ctrl.update_tag()
    rig.update_tag()
    bpy.context.view_layer.update()
for o in objects:
    driver=next(f.driver for f in o.animation_data.drivers if f.data_path=='hide_render')
    axes=tuple(v.name for v in driver.variables)
    rules.setdefault(axes,[]).append(o)
    o.driver_remove('hide_viewport')
    o.hide_viewport=False
visible={}
for axes,batch in rules.items():
    for o in batch:visible[o.name]={'axes':axes,'values':[]}
    for values in itertools.product(*(choices[key] for key in axes)):
        for key,value in zip(axes,values):
            label=labels[key]
            ctrl[label]=catalog[label].index(value)
        ctrl.update_tag()
        bpy.context.view_layer.update()
        for o in batch:
            if not o.hide_render:visible[o.name]['values'].append('|'.join(values))
assert all(r['values'] for r in visible.values())
for o in rig.children:
    if o.get('cut'):
        o.driver_remove('hide_viewport')
        o.hide_viewport=False
        objects.append(o)
extra={key:[-1,1,0.] for key in ('Cheek plane','Nose tip','Chin dimple','Half smile') if key in rig}
portrait={key:rig[key] for key in extra}
base['limits'].update(extra)
for key,(_,_,v) in base['limits'].items():rig[key]=float(v)
update()
print(title,'visibility tables',len(visible),flush=True)
graph=bpy.context.evaluated_depsgraph_get()
def enc(values,typ):
    return base64.b64encode(np.asarray(values,dtype=typ).tobytes()).decode()
def points(me,attr):
    a=np.empty(len(me.vertices)*3,'f')
    me.vertices.foreach_get(attr,a)
    return a.reshape(-1,3)[:,(0,2,1)]*[1,1,-1]

groups=[]
records=[]
for o in objects:
    me=o.evaluated_get(graph).data
    pos=points(me,'co')
    nor=points(me,'normal')
    ids=np.zeros((len(me.vertices),4),'u1')
    wt=np.zeros_like(ids)
    lookup={g.index:bones.index(g.name) for g in o.vertex_groups if g.name in bones}
    for vert in me.vertices:
        pairs=sorted([(w.weight,lookup[w.group]) for w in vert.groups if w.group in lookup and w.weight>.0001],reverse=True)[:4]
        assert pairs,(o.name,vert.index)
        total=sum(x for x,_ in pairs)
        rem=255
        for j,(x,b) in enumerate(pairs):
            ids[vert.index,j]=b
            q=rem if j==len(pairs)-1 else min(rem,round(x/total*255))
            wt[vert.index,j]=q
            rem-=q
    me.calc_loop_triangles()
    uv=np.zeros((len(me.loops),2),'f')
    if me.uv_layers:me.uv_layers.active.data.foreach_get('uv',uv.ravel())
    for j,mat in enumerate(me.materials):
        tris=[t for t in me.loop_triangles if t.material_index==j]
        if not tris:continue
        vertices=np.array([t.vertices[:] for t in tris]).ravel()
        loops=np.array([t.loops[:] for t in tris]).ravel()
        combined=np.column_stack((vertices,np.rint(np.clip(uv[loops],0,1)*65535).astype(int)))
        unique,remap=np.unique(combined,axis=0,return_inverse=True)
        assert len(unique)<65536
        v=unique[:,0]
        patch=mat.name.startswith('Skin   /')
        p=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        key=mat.get("dye")
        color=key if key in colors else None
        record=dict(name=o.name,material=mat.name,swatch='Skin' if patch else color,
            color=skin['color'] if patch else srgb(mat.diffuse_color),shade=mat.get('shade',1) if color else 1,
            map=skin['map'] if patch else None,
            roughness=skin['roughness'] if patch else p.inputs['Roughness'].default_value,
            metalness=0 if patch else p.inputs['Metallic'].default_value,
            p=enc(np.rint(pos[v]*10000),'<i2'), n=enc(np.rint(nor[v]*127),'i1'),
            index=enc(remap,'<u2'),uv=enc(unique[:,1:],'<u2'),
            bones=enc(ids[v],'u1'),weights=enc(wt[v],'u1'),shapes={},slot='wardrobe',visibility=visible.get(o.name))
        if o.get('cut'):
            record.update(name='hair / '+o.name,slot='hair',swatch='Hair',shade=mat['shade'],cut=o['cut'])
        groups.append(record)
        records.append((o,record,v,pos,nor))
print(title,len(groups),'material groups',flush=True)
for key,(_,_,default) in base['limits'].items():
    target=0 if default>.5 else 1
    affected=[r for r in records if r[0].data.shape_keys and key in r[0].data.shape_keys.key_blocks]
    if not affected:continue
    rig[key]=float(target)
    update()
    for o,record,v,pos,nor in affected:
        me=o.evaluated_get(graph).data
        dp=np.rint((points(me,'co')[v]-pos[v])*10000/(target-default))
        dn=np.clip(np.rint((points(me,'normal')[v]-nor[v])*63/(target-default)),-127,127)
        hit=np.flatnonzero(np.any((dp!=0)|(dn!=0),axis=1))
        if len(hit):record['shapes'][key]=[enc(hit,'<u2'),enc(dp[hit],'<i2'),enc(dn[hit],'i1')]
    rig[key]=float(default)
# The suit and the exposed civilian head share the same neutral face.
# Transfer only the matching skin vertices, including duplicates on UV seams.
from mathutils.kdtree import KDTree
suit_shapes={}
def xyz(encoded,typ='<i2'):
    return np.frombuffer(base64.b64decode(encoded),typ).reshape(-1,3)
if extra:
    head=next(g for g in groups if g['name'].startswith('Skin   /   head'))
    pts=xyz(head['p'])
    tree=KDTree(len(pts))
    for i,v in enumerate(pts):tree.insert(v,i)
    tree.balance()
    lookup=np.array([idx if distance<6 else -1 for _,idx,distance in map(tree.find,xyz(skin['p']))])
    for key in extra:
        selected,dp,dn=head['shapes'][key]
        idx=np.frombuffer(base64.b64decode(selected),'<u2')
        source=np.full(len(pts)+1,-1)
        source[idx]=np.arange(len(idx))
        hit=np.flatnonzero(source[lookup]>=0)
        assert len(hit)>10,(key,len(hit))
        at=source[lookup[hit]]
        suit_shapes[key]=[enc(hit,'<u2'),enc(xyz(dp)[at],'<i2'),enc(xyz(dn,'i1')[at],'i1')]
data={'extraLimits':extra,'portrait':portrait,'suitShapes':suit_shapes,'groups':groups,'choices':choices,'defaults':defaults,'colors':colors,'presets':presets}
out=dest/(title+'-wardrobe.js')
raw=json.dumps(data,separators=(',',':')).encode('utf-8')
out.write_text("// Exported by Blender with export_wardrobe.py.\nexport default '"+base64.b64encode(gzip.compress(raw,5,mtime=0)).decode()+"';\n")
print(out.name,out.stat().st_size,flush=True)
