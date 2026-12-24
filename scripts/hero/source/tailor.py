"""Wardrobe builder. Open a source scene and run this text once.
Batch mode: blender -b --factory-startup --python-exit-code 1 -P tailor.py -- source.blend dressed.blend
"""
import sys, math, bpy, bmesh
from math import cos,sin,pi,sqrt,exp,atan2
from pathlib import Path
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if args:bpy.ops.wm.open_mainfile(filepath=str(Path(args[0]).resolve()))
sc=bpy.context.scene
rig=next(o for o in sc.objects if o.type=='ARMATURE')
F=Path(bpy.data.filepath).stem.lower().startswith('female')
if 'WARDROBE' in sc.objects:raise ValueError('Start with the original hero file')
U=(1.79 if F else 1.91)/190
def xyz(p):
    x,h,z=p
    return x*U,-z*U,h*U
def tocm(p):return np.array([p.x,p.z,-p.y])/U
def interp(a,t):
    if t<=a[0][0]:return a[0][1:]
    for low,hi in zip(a,a[1:]):
        if t<=hi[0]:
            k=(t-low[0])/(hi[0]-low[0])
            return tuple(x+(y-x)*k for x,y in zip(low[1:],hi[1:]))
    return a[-1][1:]
def sm(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)
def gauss(t,m,w):return exp(-((t-m)/w)**2)
def sp(v,p):return math.copysign(abs(v)**p,v)
def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))
def create_collection(name,parent):
    c=bpy.data.collections.new(name);parent.children.link(c);return c
root=create_collection('00   /   WARDROBE',sc.collection)
ctrl=bpy.data.objects.new('WARDROBE',None);root.objects.link(ctrl)
ctrl.empty_display_type='CIRCLE';ctrl.empty_display_size=.45
ctrl.hide_render=True;ctrl.show_name=True
slots={
 'Top':['Hero suit','Rib crew','Oxford','Mock neck','Box tee','Cross wrap','Zip polo','Henley','Breton','Tennis knit','Gi jacket'],
 'Outer':['None','Varsity','Moto','Blazer','Trench','Cropped blazer','Flight vest','Hooded jacket','Field jacket','Shawl cardigan'],
 'Bottom':['Jeans','Pleated slacks','Cargo','Track pants','Shorts','Knife pleats','Wide leg','Cuffed chinos','Flares','Gi pants'],
 'Footwear':['Court sneakers','Derbies','Combat boots','High tops','Horsebit loafers','Chelsea boots','Barefoot'],
 'Neck':['None','Necktie','Silk scarf','Chain','Bow tie','Compass pendant'],
 'Eyewear':['None','Dark acetate','Wire frames','Aviators'],
 'Bag':['None','Crossbody','Mini satchel'],
 'Earrings':['None','Studs','Hoops','Drops'],
 'Wrist':['None','Watch','Cuff','Bangles'],
}
slots['Bottom']=['']+slots['Bottom'];slots['Footwear']=['']+slots['Footwear']
initial=[2,3,2,2,1,0,0] if not F else [3,2,7,3,3,0,0]
initial+=[1,1] if not F else [2,3]
keys={};cols={};readme=['HERO    /    CIVILIAN WARDROBE','',
 'Select WARDROBE in the Outliner. Use Object Properties > Custom Properties.',
 'Set Top to 0 to restore the hero outfit. Hover a control for its list.',
 'Colors are live in Material Preview and Rendered. Change the build and face on the armature.',
 'The clothing meshes are editable. Each piece uses the same armature and follows body shape keys.',
 'Try Oxford, Blazer, Pleated slacks, Derbies and Necktie together for formalwear.',
 'Set Outer to None to see the complete base top. Use the timeline markers to test movement.','']
for j,(k,options) in enumerate(slots.items()):
    label=f'{j+1:02}  {k}';keys[k]=label
    spec='   '.join(str(i)+' '+v for i,v in enumerate(options) if v)
    ctrl[label]=initial[j]
    ctrl.id_properties_ui(label).update(min=0 if options[0] else 1,max=len(options)-1,default=initial[j],description=spec)
    cols[k]=create_collection(label,root)
    readme+= [label, spec,'']
cols['Base']=create_collection('10  Base layers',root)
import json
root["Menu"]=json.dumps({keys[k]:v for k,v in slots.items()})
here=Path(__file__).resolve().parent
panel=bpy.data.texts.new("01  Wardrobe panel.py")
panel.write((here/"wardrobe_panel.py").read_text())
panel.cursor_set(0)
readme[2:2]=[
 "Optional named buttons and outfit presets. In the Scripting workspace select",
 "01  Wardrobe panel.py and press Alt P in the Text Editor. In Layout",
 "press N and choose Wardrobe. The panel only runs when you ask.",
 "Hairstyles on the armature. 0 Quiff    1 Crop    2 Bob    3 Ponytail.",
 "4 Fade    5 Coils    6 Sweep    7 Knot    8 Waves.",
 "Press Space to play the sword reel. Select the Action reel for unarmed moves.",
 "Open Motion and equipment to choose an action, then play the timeline.",
 "Selecting an action also sets the recommended equipment. Override either hand afterward.",
 "For your own prop, bone-parent it to Grip.L or Grip.R with its handle along local Y.",
 "Without the panel, use the properties described below.",""]
def drive(target,path,expr,index=None,source=ctrl,props=None):
    try:
        if index is None:target.driver_remove(path)
        else:target.driver_remove(path,index)
    except (TypeError,RuntimeError):pass
    d=(target.driver_add(path) if index is None else target.driver_add(path,index)).driver
    d.type='SCRIPTED'
    for var,key in (props or keys).items():
        if var not in expr.split():continue
        v=d.variables.new();v.name=var;v.type='SINGLE_PROP'
        v.targets[0].id=source;v.targets[0].data_path='["'+key+'"]'+('['+str(index)+']' if index!=None else '')
    d.expression=expr
def show(ob,expr):
    for k in ['hide_render','hide_viewport']:drive(ob,k,'not ( '+expr+' )')
def swatch(c):return tuple(((int(c[k:k+2],16)/255+.055)/1.055)**2.4 for k in [0,2,4])
dyes={'Shirt':'F4F1EB' if not F else 'E4D9C2','Coat':'25354B' if not F else '2E2026','Sleeve':'E0CCAF' if not F else 'DAA76B','Pants':'25354B' if not F else '664136','Shoe':'372521' if not F else '241C1C','Accent':'B48A58' if not F else 'E5AF59','Bag':'312321','Tie':'792337'}
for k,c in dyes.items():
    ctrl[k]=list(swatch(c));ctrl.id_properties_ui(k).update(subtype='COLOR',min=0.,max=1.,default=list(swatch(c)))
ctrl['Chalk stripe']=.55
ctrl.id_properties_ui('Chalk stripe').update(min=0.,max=1.,default=.55,description='Pinstripe intensity for the blazer and dress slacks in Material Preview')
mats={}
def material(key,dye,rough=.67,metal=0,shade=1,grain=0):
    m=bpy.data.materials.new('Atelier   /   '+key);m.use_nodes=True
    mats[key]=m
    rgb=swatch(dyes.get(dye,dye));m.diffuse_color=(*[c*shade for c in rgb],1)
    nt=m.node_tree;p=nt.nodes.get('Principled BSDF');p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if rough>.53:p.inputs['Sheen Weight'].default_value=.082
    col=nt.nodes.new('ShaderNodeRGB');col.location=(-540,300);col.outputs[0].default_value=(*rgb,1)
    if dye in dyes:
        for i in range(3):drive(col.outputs[0],'default_value','value',i,props={'value':dye})
    mixnode=nt.nodes.new('ShaderNodeMixRGB');mixnode.location=(-270,310);mixnode.blend_type='MULTIPLY'
    mixnode.inputs[0].default_value=1;mixnode.inputs[2].default_value=(shade,shade,shade,1)
    nt.links.new(col.outputs[0],mixnode.inputs[1]);nt.links.new(mixnode.outputs[0],p.inputs['Base Color'])
    if key in ('wool','denim','satin'):
        # A narrow woven chalk stripe. Use the undeformed cloth coordinates to
        # prevent the pattern from sliding during animation.
        def scalar(op,socket,value,x):
            q=nt.nodes.new('ShaderNodeMath');q.operation=op;q.location=(x,675)
            nt.links.new(socket,q.inputs[0]);q.inputs[1].default_value=value
            return q.outputs[0]
        coords=nt.nodes.new('ShaderNodeAttribute');coords.attribute_name='Chalk';coords.location=(-1630,675)
        wave=scalar('MULTIPLY',coords.outputs['Fac'],2*pi,-1400)
        profile=scalar('COSINE',wave,0,-1210)
        ridge=scalar('MULTIPLY_ADD',profile,0.5,-1020)
        ridge.node.inputs[2].default_value=.5
        mask=scalar('POWER',ridge,19 if key=='satin' else 31,-825)
        # Leave unmarked panels solid even when Blender reports zero for absent data.
        inv=scalar('SUBTRACT',mask,0,-650)
        active=nt.nodes.new('ShaderNodeMath');active.operation='GREATER_THAN';active.inputs[1].default_value=.001
        active.location=(-850,895)
        nt.links.new(scalar('ABSOLUTE',coords.outputs['Fac'],0,-1120),active.inputs[0])
        factor=scalar('MULTIPLY',inv,1,-480);nt.links.new(active.outputs[0],factor.node.inputs[1])
        weight=scalar('MULTIPLY',factor,.045 if key=='satin' else .013,-275)
        if key!='satin':
            drive(weight.node.inputs[1],'default_value','value * 0.032',props={'value':'Chalk stripe'})
        cloth=nt.nodes.new('ShaderNodeMixRGB');cloth.location=(-85,630)
        nt.links.new(weight,cloth.inputs[0]);nt.links.new(mixnode.outputs[0],cloth.inputs[1])
        cloth.inputs[2].default_value=(.68,.65,.6,1)
        nt.links.new(cloth.outputs[0],p.inputs['Base Color'])
    if grain:
        coord=nt.nodes.new('ShaderNodeAttribute');coord.attribute_name='Rest Cloth';coord.location=(-1000,-180)
        n=nt.nodes.new('ShaderNodeTexNoise');n.location=(-735,-180);n.inputs['Scale'].default_value=grain;n.inputs['Detail'].default_value=2.75
        nt.links.new(coord.outputs['Vector'],n.inputs['Vector'])
        bump=nt.nodes.new('ShaderNodeBump');bump.location=(-290,-125)
        bump.inputs['Distance'].default_value=.00047;bump.inputs['Strength'].default_value=.49
        nt.links.new(n.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],p.inputs['Normal'])
        roughness=nt.nodes.new('ShaderNodeMapRange');roughness.location=(-268,-457)
        roughness.inputs[1].default_value=.19;roughness.inputs[2].default_value=.81
        roughness.inputs[3].default_value=rough-.135
        roughness.inputs[4].default_value=rough+.103
        nt.links.new(n.outputs[0],roughness.inputs[0])
        nt.links.new(roughness.outputs[0],p.inputs['Roughness'])
    m['dye']=dye;m['shade']=float(shade)
material('jersey','Shirt',.74,grain=660);material('shirt rib','Shirt',.79,shade=.71,grain=820)
material('wool','Coat',.68,grain=580);material('lapel','Coat',.49,shade=.82,grain=420)
material('hide','Coat',.415,grain=365);material('calf','Sleeve',.47,grain=410)
material('rib','Coat',.84,shade=.57,grain=780);material('denim','Pants',.76,grain=665)
material('lining','Pants',.84,shade=.32,grain=610)
material('welt','Pants',.62,shade=.60,grain=550);material('satin','Tie',.33,grain=880)
material('stripe','Accent',.52);material('metal','Accent',.26,.78);material('zip','A69E92',.32,.74)
material('cream','E9E0D0',.71,grain=850);material('sole','242127',.62);material('shoe','Shoe',.38,grain=480)
material('bag','Bag',.39,grain=480);material('glass','141D29',.12,.47);material('black','1D1A20',.29)
anatomy=next(o for o in rig.children if o.name.startswith('Anatomy'))
origin=list(rig.children)
for ob in origin:
    k=ob.name.split()[0].split('.')[0]
    if k in ['Anatomy','Belt','Bracer','Boot','Boots','Gorget']:show(ob,'Top == 0')
    if k in ['Crest','Mantle']:
        for path in ['hide_render','hide_viewport']:
            prop='Wear crest' if k=='Crest' else 'Wear cape'
            drive(ob,path,'Top != 0 or not on')
            d=next(d.driver for d in ob.animation_data.drivers if d.data_path==path)
            var=d.variables.new();var.name='on';var.type='SINGLE_PROP';var.targets[0].id=rig;var.targets[0].data_path='["'+prop+'"]'
# Reuse the fitted hair mesh data from the other three Blender hairstyles.
hair=next(o for o in origin if o.name.startswith('Hair '))
cuts=['short01','short04','bob01','ponytail01']
first=cuts.index(hair.name.split()[-1])
rig['Haircut']=first
rig.id_properties_ui("Haircut").update(min=0,max=3,default=first,description="0 Quiff    1 Crop    2 Bob    3 Ponytail")
for index,name in enumerate(cuts):
    ob=hair
    if index!=first:
        path=here/(('female' if F else 'male')+name+'.blend')
        with bpy.data.libraries.load(str(path),link=False) as (src,dst):
            dst.objects=[n for n in src.objects if n.startswith('Hair ')]
        ob=dst.objects[0]
        hair.users_collection[0].objects.link(ob)
        ob.parent=rig
        for m in ob.modifiers:
            if m.type=='ARMATURE':m.object=rig
        for block in [ob.data.shape_keys,ob.data.materials[0].node_tree]:
            if block.animation_data:
                for fc in block.animation_data.drivers:
                    for v in fc.driver.variables:
                        for target in v.targets:target.id=rig
    for path in ['hide_viewport','hide_render']:
        drive(ob,path,'cut != '+str(index)+' or not active',source=rig,props={'cut':'Haircut','active':'Show hair'})
def module(file):
    namespace={}
    exec(compile((here/file).read_text(),str(here/file),'exec'),namespace)
    return namespace
paint_waist=module('waist.py')['paint_waist']
for ob in origin:paint_waist(ob,U)
face=module('portrait.py')
face['refine'](anatomy,F,U)
face['portrait'](rig,anatomy,F,U,drive,swatch)
module('groom.py')['build_hair'](rig,anatomy,F,U,drive)
rig['Haircut']=7 if F else 4
rig.update_tag()
# Skin is only needed at openings. Keep the original quad topology, UVs,
# eyelid shapes and skin weights, including the edges beneath each sleeve.
bm=anatomy.data
pts=np.array([tocm(v.co) for v in bm.vertices])
groups={g.index:g.name for g in anatomy.vertex_groups}
weights=[{groups[w.group]:w.weight for w in v.groups if w.weight>.00005} for v in bm.vertices]
arm=np.array([max(w,key=w.get).startswith(('arm','fore','hand','thumb','index','pinky','middle','ring')) for w in weights])
xx,hh,zz=pts.T
def patch(label,keep,expr):
    o=anatomy.copy();o.data=bm.copy();o.name='Skin   /   '+label;o.animation_data_clear();cols['Base'].objects.link(o)
    m=bmesh.new();m.from_mesh(o.data);m.verts.ensure_lookup_table()
    bmesh.ops.delete(m,geom=[v for v in m.verts if not keep[v.index]],context='VERTS')
    for f in m.faces:f.material_index=1
    m.to_mesh(o.data);m.free();o.data.update()
    for md in list(o.modifiers):
        if md.type=='COLLISION':o.modifiers.remove(md)
    show(o,'Top > 0 and '+expr)
    return o
# Only the neck fits inside the collar. A horizontal slice across the
# shoulders leaves part of the scapula outside the fabric when the arm turns.
neck=163 if F else 165
nape=(hh>neck-6)&((abs(xx)<(6.8 if F else 7.8))|(hh>neck+.15))
patch('head and nape',nape&~arm,'1')
short='( Outer == 0 or Outer == 6 ) and ( Top == 1 or Top == 4 or Top == 6 or Top == 8 )'
gi_sleeve='( Outer == 0 or Outer == 6 ) and Top == 10'
patch('hands',arm&(hh<102),'not ( '+short+' ) and not ( '+gi_sleeve+' )')
patch('forearms',arm&(hh<(135 if F else 137)),short)
patch('wrists',arm&(hh<117),gi_sleeve)
# Carry each leg up inside its own short, even when the pleats swing
# away from the knee. Narrow only the hidden portion under the lining.
legs=patch('shins and thighs',(hh<80)&~arm&(hh>15),'( Bottom == 5 or Bottom == 6 )')
for v in legs.data.vertices:
    x,h,z=tocm(v.co)
    taper=.29*sm(68,78,h)
    if taper:
        shift=Vector(xyz(((math.copysign(11.4,x)-x)*taper,0,((5 if F else 4)-z)*taper)))
        v.co+=shift
        for shape in legs.data.shape_keys.key_blocks:shape.data[v.index].co+=shift
# Transfer the five live body shape keys from the source. Arm and trunk
# searches stay separate across the narrow gap at the underarm.
trees={}
for k,test in [('arm',arm),('core',~arm),('leg',(~arm)&(hh<109))]:
    tree=KDTree(int(test.sum()))
    for i in np.where(test)[0]:tree.insert(Vector(pts[i]),int(i))
    tree.balance();trees[k]=tree
deltas={}
for key in ['Muscle','Mass','V taper','Waist','Hips']:
    a=np.empty(len(pts)*3,'f');bm.shape_keys.key_blocks[key].data.foreach_get('co',a)
    deltas[key]=a.reshape(-1,3)-np.array([v.co[:] for v in bm.vertices])
class Piece:
    def __init__(self,slot,num,label=None,cond='',area='core'):
        self.v=[];self.faces=[];self.mi=[];self.uv=[];self.area=[];self.forced=[];self.pattern=[]
        self.slot=slot;self.num=num;self.label=label or slots[slot][num]
        self.cond='Top > 0 and '+slot+' == '+str(num)+cond;self.region=area
    def grid(self,mat,rows,cols,fn,flip=False,weight=None,closed=False):
        start=len(self.v);stride=cols if closed else cols+1
        for i in range(rows+1):
            for j in range(stride):
                t=i/rows;u=j/cols
                v=fn(t,u);self.v.append(v)
                self.area.append(self.region(t,u) if callable(self.region) else self.region)
                phase=0.
                if self.slot=='Outer' and self.num==3 and mat=='wool':
                    if cols==72 and rows>35:
                        # Developed grainlines wrap around the fronts and center back.
                        x,h,z=v
                        phase=atan2(x/(23 if F else 25), (z-3.5)/15)*20/pi+.5
                    elif cols==40:phase=u*13+.5
                if self.slot=='Bottom' and self.num==2 and mat=='denim' and cols==44:phase=18*u+.5
                if self.slot=='Neck' and self.num==1 and rows==34:phase=(v[1]-.53*v[0])/4.45
                self.pattern.append(phase)
                self.forced.append(weight(v) if callable(weight) else weight)
        for i in range(rows):
            for j in range(cols):
                a=start+i*stride+j;b=start+i*stride+(j+1)%stride
                face=[a,b,b+stride,a+stride]
                uv=[(j/cols,i/rows),((j+1)/cols,i/rows),((j+1)/cols,(i+1)/rows),(j/cols,(i+1)/rows)]
                self.faces.append(face[::-1] if flip else face);self.uv.extend(uv[::-1] if flip else uv)
                self.mi.append(mat(i) if callable(mat) else mat)
    def ring(self,mat,n,fn,cols=48,flip=False,weight=None):
        self.grid(mat,n,cols,lambda t,u:fn(t,u*pi*2),flip,weight,True)
    def cord(self,mat,line,r=.12,n=26,w=None):
        frames=[];axis=Vector((0,0,1))
        for i in range(n+1):
            t=i/n;p=Vector(line(t));d=(Vector(line(min(1,t+.001)))-Vector(line(max(0,t-.001)))).normalized()
            if abs(d.dot(axis))>.97:axis=d.orthogonal()
            axis=(axis-d*axis.dot(d)).normalized();other=d.cross(axis);frames.append((p,axis.copy(),other))
        def point(t,a):
            p,v,b=frames[round(t*n)];return tuple(p+r*(v*cos(a)+b*sin(a)))
        self.ring(mat,n,point,7,weight=w)
    def stud(self,mat,p,r=.42,w=None,depth=.25):
        def point(t,a):
            s=sin(t*pi);return p[0]+r*s*sin(a),p[1]+r*s*cos(a),p[2]+depth*cos(pi*t)
        self.ring(mat,5,point,12,weight=w)
    def finish(self):
        title=f'{self.slot} {self.num}   /   {self.label}'
        me=bpy.data.meshes.new(title);me.from_pydata([xyz(v) for v in self.v],[],self.faces)
        palette=list(dict.fromkeys(self.mi))
        for k in palette:me.materials.append(mats[k])
        me.polygons.foreach_set('material_index',np.array([palette.index(m) for m in self.mi],dtype=np.int32))
        me.polygons.foreach_set('use_smooth',[True]*len(self.faces))
        me.uv_layers.new(name='Pattern').data.foreach_set('uv',np.array(self.uv,'f').ravel())
        if max(self.pattern)>0:
            me.attributes.new('Chalk','FLOAT','POINT').data.foreach_set('value',np.array(self.pattern,'f'))
        me.attributes.new('Rest Cloth','FLOAT_VECTOR','POINT').data.foreach_set('vector',np.array([xyz(v) for v in self.v],'f').ravel())
        me.update();ob=bpy.data.objects.new(title,me);cols[self.slot].objects.link(ob);ob.parent=rig
        ob['slot']=self.slot;ob['style']=self.num;ob['rule']=self.cond
        bind={};ids=[];blend=[]
        for idx,(p,region,fixed) in enumerate(zip(self.v,self.area,self.forced)):
            if region=='rigid':ids.append([0]*12);blend.append([0]*12);w=fixed
            else:
                def proximity(region,point,count):
                    near=trees[region].find_n(Vector(point),count)
                    co=[1/(3.5+d*d) for v,k,d in near];total=sum(co)
                    return [k for v,k,d in near],[c/total for c in co]
                if isinstance(region,tuple):
                    seam,w=region
                    # Coincident rings must have the same weights at the
                    # shaft and armhole or they split when the elbow bends.
                    if w==0:ii,co=proximity('arm',p,12)
                    elif w==1:ii,co=proximity('core',seam,12)
                    else:
                        ia,ca=proximity('arm',p,6);it,ct=proximity('core',seam,6)
                        ii=ia+it;co=[c*(1-w) for c in ca]+[c*w for c in ct]
                else:ii,co=proximity(region,p,12)
                ids.append(ii);blend.append(co)
                w={}
                if fixed:w=fixed
                else:
                    for i,c in zip(ii,co):
                        for name,v in weights[i].items():w[name]=w.get(name,0)+c*v
            # The waist is attached to the pelvis. Don't sample a moving
            # thigh or arm for a hem, belt loop or facing near the joint.
            x,h,z=p
            if region=='core' and self.slot in ('Top','Outer','Bag') and h<121:
                free=sm(112,121,h)
                w={b:v*free for b,v in w.items()}
                w['hips']=w.get('hips',0)+1-free
                if h<99:
                    # Split tails travel with the leg on their own side.
                    stride=sm(99,72,h)*.92
                    side=sm(-7,7,x)
                    w={'hips':1-stride,'thighL':stride*side,'thighR':stride*(1-side)}
            for name,v in w.items():
                if v>.001:bind.setdefault(name,{}).setdefault(round(v,3),[]).append(idx)
        for name,bins in bind.items():
            vg=ob.vertex_groups.new(name=name)
            for v,indices in bins.items():vg.add(indices,v,'REPLACE')
        ids=np.array(ids);blend=np.array(blend)
        for key,delta in deltas.items():
            change=np.einsum('ij,ijk->ik',blend,delta[ids])
            if abs(change).max()<.00012:continue
            if not me.shape_keys:ob.shape_key_add(name='Basis')
            sk=ob.shape_key_add(name=key,from_mix=False);sk.slider_min=-1;sk.slider_max=1
            sk.data.foreach_set('co',np.ascontiguousarray(np.array([xyz(v) for v in self.v])+change,dtype='f').ravel())
            drive(sk,'value','value',source=rig,props={'value':key})
        md=ob.modifiers.new('Hero rig','ARMATURE');md.object=rig;md.use_deform_preserve_volume=True
        show(ob,self.cond)
        return ob

# Pattern space is measured in cm on a 190 cm block. Separate front and back
# depths leave room for the chest without inflating the small of the back.
profiles=[
 (70,24,-9,17),(89,21.1,-8,15),(99,20.4,-10.4,14.5),(108,18.5,-9.8,15.5),
 (119,16.36,-6.48,15.48),(123,16.08,-7.27,15.37),(128,16.98,-8.46,15.84),
 (136,20.46,-9.9,17.2),(144,23.3,-10.7,18.1),
 (151,25,-10.7,16),(155,25.4,-9.2,13.6),(158,24,-7.8,11.5),(160,21,-6.6,10.5),
 (163,12,-4.5,10.5),(165,7.6,-4.4,10.7)] if not F else [
 (70,25,-7,18),(88,22.6,-7.4,16),(99,21.7,-11.4,14.4),(107,19,-10,15),
 (119,14.42,-3.88,15.63),(123,14.07,-3.95,16.28),(126,14.45,-4.34,17.12),
 (133,16.67,-5.9,19.2),(139,19.5,-7.9,20.6),
 (145,20.4,-8.6,18),(151,21.8,-8.1,14.6),(155,20.6,-7.8,11.3),
 (158,18.5,-6.5,9.7),(161,10.3,-4,9.2),(163,6.4,-3.5,9.2)]
def torso(h,a,ease=0,loose=0,cloth=1):
    r,b,f=interp(profiles,h);x=sin(a);z=cos(a)
    # Add wearing ease to the block instead of straightening the side seam
    # to the width of the chest. Keep more fullness in the relaxed cuts.
    l=loose*sm(150,124,h)
    r+=1.94*l
    b-=1.45*l;f+=.69*l
    outer=ease>1.95
    amplitude=(.43 if loose<.56 else .8) if outer else (.98 if loose>.13 else .63)
    # Tuned radial profiles for the front drape and side seams.
    bias=1 if x>0 else -1
    side=abs(x)
    drape=.18*sin(a*11+h*.09)+.14*cos(a*18-.10*h)
    u=h-111+3.8*side+1.5*sin(a*3+.6)
    compression=(.9*gauss(u,2.5,1.53)-.46*gauss(u,4.46,1.14)+.61*gauss(u,6,1.8))
    compression+=.56*gauss(u+6*side,10,1.5)-.4*gauss(u+6*side,12,1.02)
    # Pull lines spread from the armpit and from the central fastening.
    d=h-124-11*side+2.8*bias
    stress=(gauss(d,0,1.36)*.52-.44*gauss(d,1.8,.98))*side
    stress+=.46*gauss(h-143+7*side,1.8,1.64)*side
    stress-=.32*gauss(h-143+7*side,-.38,1.2)*side
    fold=cloth*amplitude*(drape*sm(155,120,h)+(compression*(.52+side*.71)+stress)*sm(100,107,h))
    if outer:
        fold+=.18*cos(8*a+.06*h)*sm(159,121,h)
    # Front tailoring darts release at the chest, suppressing excess at the waist.
    dart=abs(x)-(.555+.025*sin(.12*h))
    fold-=.28*gauss(dart,0,.046)*gauss(h,126,15)
    # Use concentric patterns at the belt line. Tucked shirts terminate
    # inside the waistband. Knits clear the buckle, coats clear the knits.
    width=r+ease+fold
    center=(b+f)*.5
    depth=(f-b)*.5+ease+fold
    if ease<.46:
        fit=sm(120,112,h)
        waist=(18.05,2.19,11.42)
    else:
        # Curve the side seams above the waistband. Release the hem over
        # belt loops and the seat without carrying their width up the ribs.
        fit=sm(124 if outer else 123,110.5,h)
        hem=sm(107,97,h)
        drape=.28*fold+.42*max(0,ease-(2 if outer else .54))
        allowance=drape+hem*(1.57 if outer else 1.04)
        waist=((22.43 if outer else 21.15)+allowance,2.55,
               (16.42 if outer else 14.5)+allowance)
        if outer:
            # Extra depth at the back for the shoulder blades, less width
            # beside the forearm. Both are independent of the front opening.
            skirt=max(0,97-h)
            # Leave space for the fingers at the sides of the trench.
            waist=(waist[0]+.103*skirt,waist[1],waist[2]+.146*skirt)
            # Keep the back dart and side seams clear of relaxed base layers.
            room=.48*sm(158,134,h)
            depth+=room
            # The back needs less ease than lapels or a shirt placket.
            center+=.36*sm(153,129,h)
    width,center,depth=mix((width,center,depth),waist,fit)
    height=center+depth*sp(z,.96 if F else .91)
    if F:
        height+=(.52*gauss(side,.38,.25)-.45*gauss(side,0,.17))*gauss(h,138,7)*sm(.55,.91,z)
    return width*sp(x,.946),h,height
def front(x,h,e=0,l=0):
    r=torso(h,pi*.5,e,l)[0]
    return torso(h,math.asin(sp(max(-.996,min(.996,x/r)),1/.946)),e,l)[2]
def sleeve(piece,mat,dy,full,style,widen,band,ease,loose):
    piece.region='arm'
    sporty=style=='varsity';tailored=style=='tailored';gi=style=='gi'
    for s,k in [(1,'L'),(-1,'R')]:
        shoulder,elbow,wrist=[tocm(rig.data.bones[n+k].head_local) for n in ['arm','fore','hand']]
        end=wrist[1]+(.65 if tailored else -.18) if full else (128 if F else 130)+dy
        if gi:end=wrist[1]+12
        mid=max(end+3,129 if F else 131)
        cuff=4.8 if sporty else 4.05 if full else 1.7
        def shaft(h,a,extra=0):
            x,z=interp([(wrist[1],abs(wrist[0]),wrist[2]),(elbow[1],abs(elbow[0]),elbow[2]),(shoulder[1],abs(shoulder[0]),shoulder[2])],h)
            x+=.5*sm(118,145,h)
            # The cuff clamps the fabric, tension runs along the underside of the elbow.
            room=(.25 if F else .42)+(.35 if sporty else .19 if tailored else .12 if style=='moto' else 0)
            radius=interp([(94,3.46),(101,3.93),(114,5.38),(124,5.88),(135,5.95),(147,6.7)],h)[0]
            if F:radius*=.823
            radius+=room+widen*.34
            # Shape the sleeve from upper arm to cuff. Leave the wrist
            # opening and short-sleeve turnback wide enough for exposed skin.
            if full and not gi:
                taper=.71 if tailored or style=='moto' else .49 if sporty else .58
                radius-=taper*sm(99,111,h)
            if gi:
                radius+=.5+1.55*sm(140,109,h)
                x+=1.36*sm(136,110,h)
                radius-=1.66*max(0,-sin(a))**2*sm(136,110,h)
            w=sm(end+cuff-.6,end+cuff+1.78,h)
            radius+=.25*cos(5*a+.7*sin(.08*h))*w
            if full:
                radius-=sm(end+cuff+1.3,end+cuff-.5,h)*(.58 if sporty else .04)
                # Stacked folds at the cuff. Pinched creases alternate with broad ridges.
                b=h-end-cuff
                r=b+1.27*sin(2*a+.5*s)+.7*cos(a)
                waves=1.05*gauss(r,2.4,1.3)-.55*gauss(r,4.35,.93)+.64*gauss(r,6,1.48)
                waves+=.58*gauss(r+2.1*sin(a),9.45,1.2)
                d=h-elbow[1]+3.31*sin(a-.81*s)+s*1.47
                waves+=(.99*gauss(d,-2.9,1.83)-.72*gauss(d,.0,1.04)+.68*gauss(d,1.97,1.37))*(.74-.26*sin(a+s))
                waves-=.64*gauss(d+4*sin(a),4.46,.94)
                waves+=.31*sin(4*a+.12*h)*gauss(h,115,11)
                radius+=waves*(.43 if tailored else .6 if style=='simple' else .74 if style=='moto' else .88)*w
            else:
                radius+=.33+.3*sin(6*a+.2*h)*sm(mid+4,end,h)
                if widen>1:radius+=.59
            # A rolled wrist needs room for the heel of the hand.
            if full:radius+=.49*sm(107,97,h)
            else:radius+=.32
            radius+=extra
            return s*(x+radius*sin(a)),h,z+(radius+.51+.46*sm(122,145,h))*cos(a)
        # A set-in sleeve cap with a closed line of stitching along the armhole.
        # Trace the actual bodice profile instead of closing each shoulder at a point.
        def seam(a):
            h=(146.3 if F else 148.9)+(12.25 if F else 11.9)*sin(a)
            angle=(pi*.5-(.696 if F else .718)*cos(a))
            return torso(h,s*angle,ease+.13,loose)
        def crown(t,a,extra=0):
            p=shaft(mid,a,extra);q=seam(a)
            up=max(1.8,q[1]-mid)
            outer=max(0,sin(a))
            L=shaft(mid+up*.52,a,extra)
            R=(q[0]+s*(1.96+outer*(6.63 if F else 8.07)+extra),q[1]-1.4+outer*.79,q[2]+cos(a)*(1.41+extra))
            if sin(a)<0:
                R=mix(R,mix(p,q,.78),-sin(a))
            x,h,z=mix(mix(mix(p,L,t),mix(L,R,t),t),mix(mix(L,R,t),mix(R,q,t),t),t)
            warp=(.27*sin(a*5+.26*h)+.38*gauss(h+sin(a)*2,136,1.4)-.42*gauss(h+sin(a)*3,139,1.3))*sin(t*pi)
            # Ease the high point into the shoulder seam. Keep a low
            # sleeve head so the tips stay inside the quilted vest.
            if piece.slot=='Top':
                x-=s*(1.72 if F else 1.21)*sm(147,153,h)*sin(pi*t)
            return x+s*warp*sin(a),h,z+warp*cos(a)
        def field(lo,hi,extra,material,n):
            piece.ring(material,n,lambda t,a:shaft(lo+(hi-lo)*t,a,extra),40,flip=s<0)
        field(end,mid,0,mat,42 if full else 9)
        def bind_cap(t,a):
            w=sm(.43,.989,t)
            return (seam(a),w)
        piece.region=lambda t,u:bind_cap(t,2*pi*u)
        piece.ring(mat,23,crown,40,flip=s<0)
        piece.region='core'
        piece.cord(mat,lambda t:seam(t*2*pi),.192,68)
        piece.region='arm'
        field(end-.6,end+cuff,.24,band,6)
        # Folded cuff, inside return and two rows of edging.
        piece.ring(band,5,lambda t,a:shaft(end-.59+.58*t,a,.27-t*.82),40,s>0)
        for h in [end-.36,end+cuff-.15]:piece.cord(band,lambda t:shaft(h,t*2*pi,.22),.124,45)
        piece.cord(mat,lambda t:shaft(end+cuff+t*(mid-end-cuff),2.68,.03),.135,44)
        if sporty:
            for lo in [1,2.94]:field(end+lo,end+lo+.63,.32,'cream',2)
            for d in [.22,.38]:
                piece.region=lambda t,u:bind_cap(d+.08*t,2*pi*u)
                piece.ring('wool',5,lambda t,a:crown(d+.08*t,a,.31),48,flip=s<0)
        if tailored:
            # The shirt sleeve extends slightly below the jacket. It follows the wrist
            # and turns back into the coat so no floating edge shows in a raised fist.
            if piece.num==3:
                field(end-2.1,end+1.4,-.52,'jersey',5)
                piece.ring('shirt rib',4,lambda t,a:shaft(end-2.1+.04*t,a,-.51-.77*t),40,s>0)
                piece.cord('jersey',lambda t:shaft(end-1.91,t*pi*2,-.52),.151,40)
            for j in range(4):piece.stud('metal',shaft(end+1.2+j*1.03,1.05,.29),.41)
        if style=='moto':
            for i in range(5):
                piece.region=lambda t,u:bind_cap(.33+.083*i+.083*t,2*pi*u)
                piece.ring('hide',5,lambda t,a:crown(.33+.083*i+.083*t,a,.12+.43*sin(pi*t)),48,flip=s<0)
            piece.region='arm'
            piece.cord('zip',lambda t:shaft(end+2+10*t,1.23,.35),.157)
            piece.stud('zip',shaft(end+2,1.23,.35),.42)
    piece.region='core'
def body_panel(obj,mat,lo,hi,ease,loose,opening=lambda y:0,warp=lambda a,t:0,steps=46):
    def at(t,u):
        h=lo+(hi-lo)*t+warp(2*pi*u,t)
        edge=opening(h);angle=edge+(2*pi-2*edge)*u
        return torso(h,angle,ease,loose)
    if obj.slot=='Top' and obj.num==8:
        # Knit the Breton bands into the panel. Offset overlay rings can
        # cross the underlying shirt as the waist bends or twists.
        steps=60
        def stripe(row):
            return 'cream' if 6<=row<50 and (row-6)%4<2 else mat
        obj.grid(stripe,steps,72,at)
    else:obj.grid(mat,steps,72,at)
    return at
def collar(obj,mat,h,high,r,gap=0):
    def pt(t,a):
        angle=gap+a*(1-gap/pi)
        return (r+.8*(1-t))*sin(angle),h+high*t+1.2*(1-cos(angle)),2.8+(r+.85*(1-t))*cos(angle)
    obj.ring(mat,7,pt,48) if not gap else obj.grid(mat,7,48,lambda t,u:pt(t,2*pi*u))
    obj.cord(mat,lambda t:pt(1,2*pi*t),.22,55)
def lapel(obj,mat,s,outline,ease,loose,depth):
    # Each row is a pair of points on the pressed fold, ordered bottom to top.
    def pt(t,u):
        a,b,c,d=interp(outline,t);x=a+(c-a)*u;y=b+(d-b)*u
        return s*x,y,front(x,y,ease,loose)+depth+.52*sin(pi*u)
    obj.grid(mat,18,6,pt,flip=s<0)
    obj.cord(mat,lambda t:pt(t,1),.16,26)
def top(i):
    style=slots['Top'][i];ob=Piece('Top',i)
    loose=[0,.17,.06,.01,.48,.07,.14,.11,.32,.23][i]
    hem=[0,105,109,109,100 if not F else 106,109,109,108,104,104][i]
    ease=1.15 if i in (4,8,9) else .54 if i==1 else 0
    def cut(a,t):return -(2.8 if i!=3 else 1.8)*max(0,cos(a))**6*t**10+.7*cos(3*a)*(1-t)**6
    panel=body_panel(ob,'jersey',hem,neck,ease,loose,warp=cut)
    def hem_band(t,u):
        x,h,z=panel(.038*t,u);return x*1.009,h,z*1.009
    ob.grid('shirt rib',3,72,hem_band)
    ob.cord('shirt rib',lambda t:panel(0,t),.21,72)
    ob.cord('shirt rib',lambda t:panel(1,t),.41,72)
    # An independent sleeve pattern lets the coat replace the two shirt sleeves.
    arm=Piece('Top',i,style+' sleeves',' and ( Outer == 0 or Outer == 6 )')
    sleeve(arm,'jersey',-3 if i==4 else 3,i in [2,3,5,7,9],'simple',1.72 if i==4 else .54,'shirt rib',ease,loose)
    arm.finish()
    if i==7:
        def placket(t,u):
            x=2.96*(u-.5);h=neck-19+16.6*t
            return x,h,front(x,h,ease,loose)+.21
        ob.grid('shirt rib',22,5,placket)
        for j in (0,1):ob.cord('jersey',lambda t:placket(t,j),.125)
        for j in range(4):
            x,h,z=placket(.16+.23*j,.5)
            ob.stud('cream',(x,h,z+.12),.54,depth=.16)
            for off in (-.175,.175):ob.stud('shirt rib',(off,h,z+.27),.082,depth=.08)
    if i==9:
        collar(ob,'cream',neck-3.38,3.56,7.6 if F else 8.5)
        for sign in [-1,1]:
            def vneck(t,u):
                x=sign*(t*8.43+1.98*(u-.5));h=neck-14+12.97*t-u
                return x,h,front(x,h,ease,loose)+.38
            ob.grid('shirt rib',19,6,vneck,flip=sign<0)
            for k in (.21,.72):ob.cord('stripe',lambda t:vneck(t,k),.16,22)
        for h in [106,107.25]:ob.ring('stripe',2,lambda t,a:torso(h+.58*t,a,ease+.34,loose),72)
    if i==3:collar(ob,'shirt rib',neck-2.7,5.5,7.6 if F else 8.7)
    if i in [2,6]:
        for s in (-1,1):
            lapel(ob,'jersey',s,[(0,5,neck-11,5.4,neck-11),(.64,1.3,neck-3.8,9,neck-6),(1,4,neck-1,9,neck-1.2)],ease,loose,1.35)
        start=111 if i==2 else 142
        ob.grid('shirt rib',24,3,lambda t,u:(2*u-1,start+t*(neck-start-3.4),front(0,start+t*(neck-start-3.4),ease,loose)+.16))
        for h in np.arange(neck-5,start,-6):ob.stud('cream',(0,h,front(0,h,ease,loose)+.39),.43)
    if i==5:
        for s in [1,-1]:
            lapel(ob,'shirt rib',s,[(0,-13,112,-11,111),(.55,0,137,2.4,136),(1,6,neck-3,9,neck-5)],ease,loose,1.22 if s>0 else .53)
    if i==4:
        for h,r in [(139,1.2),(136,.45)]:
            ob.grid('shirt rib',2,36,lambda t,u:torso(h+t*r+2.2*sin(4*u),u*1.78-.89,ease+.32,loose))
    ob.finish()
def cover(i):
    ob=Piece('Outer',i)
    long=i==4;crop=i==5;tail=i in (3,4,5)
    low=[0,105,109,90.5,70,114,106,100,91,96][i]
    loose=[0,.56,.16,.07,.39,.06,.68,.59,.42,.29][i]
    ease=3.25 if i in [1,4,6,7,8,9] else 2.86 if i==2 else 2.78
    mat='hide' if i==2 else 'wool'
    def gap(y):
        if tail:
            edge= .01 if not crop else .035
            if long:edge=.096
            return edge+.272*sm(109 if not crop else 123,low,y)+.34*sm(117 if not crop else 122,154,y)+.34*sm(154,neck,y)
        if i==7:return .096+.39*sm(131,neck,y)
        if i==8:return .174+.301*sm(144,neck,y)
        if i==9:return .025+.465*sm(119,neck,y)
        if i==2:return .171+.32*sm(122,153,y)+.39*sm(153,neck,y)
        return .25+.062*cos(.15*y)+.14*sm(146,neck,y)
    def warp(a,t):
        return (3.6*max(0,cos(a))**3 if tail else .6*cos(3*a))*(1-t)**8+1.2*sm(.94,1,t)
    panel=body_panel(ob,mat,low,neck,ease,loose,gap,warp,79 if long else 61)
    # Turned facings and a rolled hem give the garment visible thickness.
    for side in [0,1]:
        def facing(t,u):
            x,h,z=panel(t,side);return x,h,z-u*1.22
        ob.grid('lapel',44,3,facing,side==1)
        ob.cord('zip' if i in [1,2,6,7] else 'lapel',lambda t:panel(t,side),.22,60)
    ob.cord('lapel',lambda t:panel(0,t),.24,72)
    if not tail:
        for j in range(3 if i==1 else 1):
            dy=[0,1.3,3.3][j];w=5 if j==0 else .64
            ob.grid('rib' if j==0 else 'cream',5,72,lambda t,u:torso(low+dy+w*t,gap(low+dy+w*t)+(2*pi-2*gap(low+dy+w*t))*u,ease+.4+j*.12,loose))
        if i not in (7,9):collar(ob,'rib' if i==1 else 'hide',neck-2,3 if i==1 else 5,9.6 if F else 10.9,.65)
    for s in [-1,1]:
        if tail or i==2:
            # Cut the lapel from the edge of the opening. A separate upper collar
            # meets the lapel at its gorge, with a shaped notch between the two.
            start=124 if crop else 122 if i==2 else 118
            peak=neck-13
            def roll(t,u):
                h=start+(peak-start)*t
                inner=abs(torso(h,gap(h),ease,loose)[0])
                w=(8.45 if i!=2 else 7.05)*(.025+.975*t**.83)
                x=inner+u*w
                h+=u*t*(2.2 if crop else 1.25 if i==2 else 3.35)
                rise=.24+.86*gauss(u,.12,.42)+.34*sin(pi*u)
                return s*x,h,front(x,h,ease,loose)+rise
            detail='hide' if i==2 else 'lapel'
            ob.grid(detail,32,9,roll,flip=s<0)
            for u in (0,1):ob.cord(detail,lambda t:roll(t,u),.168,40)
            ob.cord(detail,lambda u:roll(1,u),.16,22)
            def collarleaf(t,u):
                h=peak+(neck+.16-peak)*t
                x=abs(torso(h,gap(h),ease,loose)[0])+(5.8+1.29*gauss(t,.24,.17)-5.23*t)*u
                y=h+(1.62+2.8*gauss(t,.24,.21))*u*(1-t)
                return s*x,y,front(x,y,ease,loose)+(.64+.51*cos(1.6*u)+.53*sin(pi*t))*(1-.79*t*t)
            ob.grid(detail,19,7,collarleaf,flip=s<0)
            ob.cord(detail,lambda t:collarleaf(t,1),.154,29)
            ob.cord(detail,lambda u:collarleaf(0,u),.154,16)
            if i==2:
                for p in (roll(.86,.83),collarleaf(.24,.83)):
                    ob.stud('zip',(p[0],p[1],p[2]+.25),.54)
            if i in [3,5] and s==1:
                # Keep the welt inside the armhole on the narrower chest.
                span=6.35 if F else 8.35
                def welt(t,u):
                    x=10.4+span*u
                    h=139.7+u*1.4+t*1.52
                    return x,h,front(x,h,ease,loose)+.76+.17*sin(t*pi)
                ob.grid('wool',4,16,welt)
                ob.cord('lapel',lambda t:welt(1,t),.114,16)
                if not crop:
                    def linen(t,u):
                        x=10.9+(span-1.1)*u
                        y=140.6+u*1.2+t*(1.62+1.54*(1-abs((u*2)%1-.5)*2))
                        return x,y,front(x,y,ease,loose)+.56
                    ob.grid('cream',6,18,linen)
        if i in (3,4,5):
            if long:
                buttons=[(6.45,109),(6.45,119),(6.45,129)]
            elif crop:
                buttons=[(4.82,119.55),(4.82,125.1)]
            elif s==1:buttons=[(1.95,118),(2.5,109)]
            else:buttons=[]
            for x,h in buttons:
                z=front(x,h,ease,loose)-.193
                ob.stud('metal' if crop else 'black',(s*x,h,z+.59),.74,depth=.49)
                for dx in [-.16,.16]:ob.stud('wool',(s*x+dx,h,z+.85),.079,depth=.08)
        if i==1 and s==1:
            # Two-tone chenille diamond and recessed vertical bar.
            def crest(t,a):
                x=12.6+4.1*t*sp(sin(a),1.68);h=143+5*t*sp(cos(a),1.68)
                return s*x,h,front(x,h,ease,loose)+.68
            ob.ring('cream',4,lambda t,a:crest(.7+.3*t,a),36)
            ob.cord('stripe',lambda t:crest(.6,t*pi*2),.19,37)
            ob.cord('cream',lambda t:crest(.9,t*pi*2),.23,37)
        if i==2:
            for y in [118,142]:
                def zipline(t):
                    x=(12+t*5.65 if y>125 else 7.2+t*8.5);h=y+t*(2.9 if y>125 else 9)
                    return (s*x,h,front(x,h,ease,loose)+.645)
                ob.cord('black',zipline,.56,29)
                ob.cord('zip',lambda t:tuple(np.array(zipline(t))+[0,0,.44]),.25,29)
                p=zipline(.92)
                ob.cord('zip',lambda t:(p[0]+s*t*.31,p[1]-t*2.1,p[2]+.74+t*.9),.29,10)
        elif i==8:
            for y,wid in [(100,10.6),(132,9.6)]:
                def pouch(t,u):
                    x=6.2+wid*u;h=y+11*t+.6*abs(2*u-1)**4
                    return s*x,h,front(x,h,ease,loose)+.43+.85*sin(pi*u)**.36-.54*gauss(u,.5,.079)
                def flap(t,u):
                    x=6.1+(wid+.2)*u;h=y+8.75+3.68*t-1.19*(1-t)*(1-abs(2*u-1))
                    return s*x,h,front(x,h,ease,loose)+1.59+.34*(1-t)
                ob.grid('wool',14,18,pouch,flip=s<0);ob.grid('lapel',6,16,flap,flip=s<0)
                ob.cord('rib',lambda t:flap(0,t),.12)
                ob.stud('metal',flap(.35,.5),.55)
            for h in range(102,155,8):
                x=abs(torso(h,gap(h),ease,loose)[0])+1.35
                ob.stud('metal' if s>0 else 'zip',(s*x,h,front(x,h,ease,loose)+.51),.51)
        elif i==9:
            def shawl(t,u):
                h=114+t*(neck-114)
                x=abs(torso(h,gap(h),ease,loose)[0])+(.12+u*5.21)*(.36+.64*t)
                return s*x,h,front(x,h,ease,loose)+.5+sin(pi*u)*1.06
            ob.grid('rib',42,10,shawl,flip=s<0)
            for j in range(7):ob.cord('lapel',lambda t:shawl(t,j/7),.121,42)
            if s>0:
                for h in (102,109,116,123):
                    x=torso(h,gap(h),ease,loose)[0]+1.35
                    ob.stud('bag',(x,h,front(x,h,ease,loose)+.99),.94,depth=.44)
        elif not crop:
            y=114 if not tail else (107 if long else 104)
            def pocket(t,u):
                x=(7.75+9.92*u) if tail else (8.4+8.35*u)
                h=y+u*(.7 if tail else 8)+t*(3.65 if tail else 2.2)
                return s*x,h,front(x,h,ease,loose)+.48+sin(t*pi)*.22
            ob.grid('wool' if tail else 'rib',6,18,pocket,flip=s<0)
            ob.cord('lapel',lambda t:pocket(0,t),.136,20)
            ob.cord('lapel',lambda t:pocket(1,t),.136,20)
        # Side seams continue up the back of the shoulder.
        ob.cord(mat,lambda t:torso(low+.9+(137-low)*t,s*1.69,ease+.048,loose),.106,48)
        ob.cord(mat,lambda t:torso(low+.9+(151-low)*t,s*(2.45+.13*sin(t*pi)),ease+.08,loose),.138,55)
    if i==7:
        # Rolled, double-layer hood with a scooped back and metal-tipped drawcords.
        def hood(t,u):
            a=.597+(2*pi-1.194)*u
            back=(1-cos(a))*.5
            r=9.65+4.7*sin(pi*t)+back*3.05
            h=neck-5.2+t*7.97-19*back*(1-t)+1.37*sin(a*3+t)
            x=r*sin(a)
            z=3.1+(r+2.07+3.12*back)*cos(a)
            if cos(a)>0:z+=max(0,front(x,h,1.53,.51)+.75-z)*sm(.06,.49,cos(a))
            return x,h,z
        ob.grid('wool',22,60,hood)
        ob.cord('rib',lambda t:hood(.99,t),.68,66)
        for side in [0,1]:
            x,h,z=hood(.21,side)
            ob.cord('wool',lambda t:hood(t,side),.58)
            ob.stud('metal',(x,h,z),.64)
            def lace(t):
                y=h-t*(17+2*side)
                return x+.61*sin(5*t),y,max(front(x,y,1.54,.51)+.57,z*(1-t)+(front(x,y,ease,loose)+1.64)*t+2.13*sin(pi*t))
            ob.cord('cream',lace,.255,33)
            ob.cord('metal',lambda t:lace(.91+.09*t),.31,9)
    if i==6:
        # A continuous yoke covers the gap between the last two quilt rows
        # where they turn over the top of the arm.
        for side in (-1,1):
            def yoke(t,u):
                h=(152 if F else 154)+6.1*t
                a=pi*.5+(u-.5)*1.06
                return torso(h,side*a,ease+.12+2.06*(sin(pi*t)*sin(pi*u))**.32,loose)
            ob.grid('wool',12,21,yoke,flip=side<0)
        # Bind the armhole along the puffer's lifted shoulder seam.
        for side in (-1,1):
            def armhole(t,a):
                h=(145 if F else 147)+(11.8+1.16*t)*sin(a)
                angle=pi/2-(.56+.086*t)*cos(a)
                return torso(h,side*angle,ease+1.76+.29*sin(t*pi),loose)
            ob.ring('rib',4,armhole,54,flip=side<0)
        for h in range(112,157,7):
            ob.grid('wool',8,64,lambda t,u:torso(h+6.9*t,gap(h)+(2*pi-2*gap(h))*u,ease+.25+1.32*sin(t*pi),loose))
    else:sleeve(ob,'calf' if i==1 else mat,0,True,'varsity' if i==1 else 'moto' if i==2 else 'simple' if i>=7 else 'tailored',1.63 if tail else 2.57,'rib' if i==1 else mat,ease,loose)
    ob.finish()
def pants(i):
    ob=Piece('Bottom',i,area='leg')
    lo=[0,8.1,7.6,9.6,9.55,62,65,5.6,12.3,6.2,15.8][i]
    if i==6:
        def skirt(t,a):
            h=lo+t*(111-lo);k=sm(107,85,h)
            r=18.2+4.43*k+4.71*(1-t)
            pleat=(1.12*cos(a*19)+.54*sin(a*38)+.31*sin(a*57))*k
            return (r+pleat)*sin(a),h+.41*sin(a*19),3+(13+5*k+7*(1-t)+pleat)*cos(a)
        def swing(p):
            w=sm(104,75,p[1])*.88
            side=sm(-16,16,p[0])
            return {'hips':1-w,'thighL':w*side,'thighR':w*(1-side)}
        ob.ring('denim',34,skirt,228,weight=swing)
        ob.ring('black',6,lambda t,a:(19.44*sin(a),107.3+t*4.26,2.92+13.78*cos(a)),64,weight={'hips':1})
        ob.cord('metal',lambda t:(2.48*sp(sin(2*pi*t),.31),109.34+1.63*sp(cos(2*pi*t),.32),16.95),.216,43,{'hips':1})
        ob.cord('welt',lambda t:skirt(0,t*pi*2),.31,152,swing)
        # Built-in cycling shorts follow each thigh independently from the pleats.
        lo=71
    # Join each leg to a half waistband at the fly and center back.
    for sign,k in [(1,'L'),(-1,'R')]:
        cx=13.1 if F else 11.8
        def leg(h,a,extra=0):
            rx,rz,cz=interp([(7,6.9,6.9,2),(13,6.6,6.4,2.2),(24,6.6,7,2),
                (39,7.7,8.1,1.1),(49,7.3,7.9,2.4),(56,7.3,7.6,3.1),
                (63,8.1,8.6,3.6),(78,9.8,10.6,4.2),(87,10.7,11.3,4.4),(98,10.9,12,3.1),(112,9.7,11.5,3.6)],h)
            t=sm(84,99,h)
            x,z=sin(a),cos(a)
            wide=2.17 if i==7 else 1.31 if i==3 else .78 if i==4 else .1 if i==2 else -.31
            if i==10:wide=2.03+.48*sm(48,17,h)
            wide*=sm(99,75,h)
            if i in [3,4]:wide*=sm(lo,lo+11,h)
            if i==5:wide=1.86*sm(89,70,h)
            if i==8:wide+=.81*sm(92,70,h)
            if i==9:wide+=4.84*sm(54,7,h)
            if i==7:wide+=1.82*sm(84,8,h)
            # Reduce the bag at the knee on straight cuts. A flare still
            # opens below the knee and the wide-leg and gi keep their sweep.
            if i not in (5,6,7,10):
                trim=1.13 if i in (1,2,8,9) else .9
                wide-=trim*sm(18,39,h)*sm(91,73,h)*(.7+.3*gauss(h,55,16))
            elif i==5:
                wide-=.78*sm(89,70,h)
            # Bias folds follow the outside seam and the crease down the shin.
            cloth=.4 if i in (2,7) else .93
            ripple=(.19*sin(a*7+h*.073)+.14*cos(4*a-.085*h))
            q=h-lo
            # The front break sits on the vamp, with a longer drop over the heel.
            if i not in (5,6):
                d=q-2.54*z+1.84*x+.8*sin(2*a)+sign*.54
                wave=1.18*gauss(d,3.9,1.73)-.91*gauss(d,6.14,1.18)+.74*gauss(d,8.47,2.24)
                wave+=1.07*gauss(d-3.76*x+sign,11,1.53)-.48*gauss(d-3.76*x,13,1.09)
                wave+=.64*gauss(d+4.3*x,16.21,1.53)
                ripple+=wave*sm(.04,2.34,q)*(.66 if i==2 else .48 if i==7 else 1.15)
                # Narrow diagonal creases compress on the inside of the knee.
                d=h-52.3+3.5*sin(a-.49*sign)
                wrinkle=(.88*gauss(d,2.4,1.73)-.72*gauss(d,4.44,1.17)+.76*gauss(d,6.28,1.83))
                wrinkle+=.84*gauss(d-7*x,-1,1.84)-.46*gauss(d-7*x,1.21,1.02)
                wrinkle+=.72*gauss(h-45+4*x,0,1.57)
                ripple+=cloth*wrinkle*max(.18,.8-.37*x-.25*z)
            ripple+=.44*cloth*gauss(h,87-5*x,2.14)*sm(-.46,.61,z)
            if i in [2,7]:
                # Pressed center crease and twin front pleats.
                ripple+=.65*abs(z)**101
                ripple+= (.47*gauss(a,.26,.1)-.37*gauss(a,.38,.097))*sm(62,90,h)
            r=(ripple+wide)*(1-t)+extra
            # Pattern the break over the shoe vamp and keep the trouser leg
            # outside high-tops even on the inside of the ankle crease.
            ankle=sm(32,19,h)
            if i not in (5,6):
                room=(7.66-min(rx,rz)+.34*ripple-.17*cos(3*a))*ankle-2*(1-ankle)
                r=max(r,room+extra)
            tx=cx+(10.71-cx)*sm(55,90,h)+(rx+r)*sp(x,.94)
            tz=cz+(rz+r)*sp(z,.9)
            if i not in (5,6):
                tz+=.36*z*gauss(q,7,6)
                h+=(max(1.26,10.45-lo)*max(0,z)**2+.35*sin(3*a+.4*sign))*sm(9,0,q)
            # Gather the inside seam into the crotch.
            ang=(a+pi/2)%(2*pi)-pi/2
            u=max(0.,min(1.,(ang+.48)/(pi+.96)))
            w=sin(pi*u)*(19+(2.6 if F else 1.5)*gauss(h,97,9)+extra)
            q=cos(pi*u)*(12+extra)+(2.3 if F else 2.1)
            if ang<-.48 or ang>pi+.48:
                f=((ang-(pi+.48))%(2*pi))/(pi-.96)
                q=2.25+(2*f-1)*12
            return sign*(tx*(1-t)+w*t),h,(tz+(1.3 if F else 0))*(1-t)+q*t
        def pose(p):
            # Spread the bend over the seat and side seams. Keep the
            # centre seam anchored when only one thigh is raised.
            x,h,z=p
            rise=sm(1.5,10,abs(x))
            left=sm(98+6*rise,78,h)*(1-sm(81,95,h)*(1-rise))
            knee=sm(64,47,h)
            foot=sm(17,8,p[1])
            return {'hips':1-left,'thigh'+k:left*(1-knee),'shin'+k:left*knee-foot,'foot'+k:foot}
        if i==6:
            ob.ring('lining',32,lambda t,a:leg(lo+(105-lo)*t,a,-.53),44,sign<0,pose)
            ob.cord('welt',lambda t:leg(lo+.28,2*pi*t,-.4),.16,44,pose)
        else:
            ob.ring('denim',88,lambda t,a:leg(lo+(111-lo)*t,a),44,sign<0,pose)
        # Turn the hem inward to meet the thigh, sock or bare ankle.
        # Use the same boundary ring and weights as the exterior.
        def turn(t,a):
            x,y,z=leg(lo,a,-.53 if i==6 else 0)
            if i in (5,6):
                target=(sign*(11.4+5.4*sin(a)),lo+4,(5 if F else 4)+5.4*cos(a))
            else:
                ankle=tocm(rig.data.bones['foot'+k].head_local)
                target=(ankle[0]+sign*(.7+2.3*sin(a)),lo+4,ankle[2]+2.5*cos(a))
            return mix((x,y,z),target,t)
        ob.ring('lining',5,turn,44,sign>0,pose)
        if i==6:continue
        if i==10:
            ob.ring('denim',7,lambda t,a:leg(lo+3.74*t,a,.19),44,sign<0,pose)
            for h in (lo+.53,lo+1.16,lo+3.44):
                ob.cord('welt',lambda t:leg(h,2*pi*t,.21),.087,48,pose)
            for a in (1.48,1.54):
                ob.cord('welt',lambda t:leg(lo+(102-lo)*t,a,.13),.084,76,pose)
        if i==8:
            ob.ring('denim',7,lambda t,a:leg(lo-.34+4.23*t,a,.55+sin(pi*t)*.3),44,sign<0,pose)
            ob.cord('welt',lambda u:leg(lo+3.76,2*pi*u,.74),.21,48,pose)
        if i==9:
            for a in (1.38,1.54):ob.cord('stripe',lambda t:leg(lo+t*(100-lo),a,.18),.083,78,pose)
        for h in [lo+.06,lo+1.25]:
            ob.cord('welt',lambda t:leg(h,2*pi*t,.09),.16,48,pose)
        if i in [3,4]:
            ob.ring('welt',5,lambda t,a:leg(lo-1+t*3.4,a,.39),40,sign<0,pose)
        if i in [1,2,3,4,5,7,8,9]:
            for a in ([1.31,1.52] if i==4 else [1.48]):
                ob.cord('stripe' if i==4 else 'welt',lambda t:leg(lo+(105-lo)*t,a,.14),.37 if i==4 else .14,58,pose)
            ob.cord('welt',lambda t:leg(105-t*12,.61+.64*t,.38),.27,24,pose)
        if i in [3,5]:
            bottom=70 if i==3 else 71
            for mat,h,h2,pad in [('denim',bottom,bottom+14,.86),('welt',bottom+10,bottom+15,1.42)]:
                ob.grid(mat,7,14,lambda t,u:leg(h+(h2-h)*t+.45*cos(u*6.28),.45+1.46*u,pad+.31*sin(t*pi)),sign<0,pose)
                ob.cord('welt',lambda t:leg(h+.45*cos(t*6.28),.45+1.46*t,pad+.12),.21,16,pose)
            for a in [.59,1.7]:
                ob.stud('metal',leg(bottom+12.3,a,1.81),.48,pose)
                ob.cord('welt',lambda t:leg(bottom+t*10,a,.99),.13,23,pose)
    if i==6:ob.finish();return
    hips={'hips':1}
    def waist(a,h,pad):
        return (19.5+pad)*sin(a),h,2.19+(12.52+pad)*cos(a)
    ob.ring('denim',6,lambda t,a:waist(a,106.7+5.1*t,.22),64,weight=hips)
    for h in (107.1,111.4):ob.cord('welt',lambda t:waist(t*2*pi,h,.25),.104,80,hips)
    if i in (4,10):
        for s in (-1,1):
            ob.stud('zip',(s*1.31,109,15.33),.39,hips)
            ob.cord('cream',lambda t:(s*(1.32+.84*sin(4.2*t)),109-t*(8.3+s),15.61+.45*t),.19,21,hips)
    else:
        ob.ring('black',6,lambda t,a:waist(a,107.36+3.65*t,.53),80,weight=hips)
        for h in [107.53,110.83]:ob.cord('black',lambda t:waist(2*pi*t,h,.66),.11,83,hips)
        # Buckle, tongue, keeper and belt loops sit over the waistband.
        ob.cord('metal',lambda t:(2.68*sp(sin(2*pi*t),.34),109.15+1.64*sp(cos(2*pi*t),.34),15.67),.251,48,hips)
        ob.cord('metal',lambda t:(-.92+3.68*t,109.15,15.79+.11*t),.11,11,hips)
        for a in [.25,.57,-.57,1.34,-1.34,2.62,-2.62]:
            ob.grid('black' if a==.25 else 'denim',6,4,lambda t,u:waist(a+.079*u,106.7+5.16*t,.57+.33*sin(pi*t)),weight=hips)
        for a in [-.22,-.32,-.42]:ob.stud('sole',waist(a,109.2,.69),.17,hips,.1)
        ob.cord('welt',lambda t:(2.58*sm(0,.39,t),97.5+t*9.65,14.42+.46*t),.145,23,hips)
        if i in [2,7]:
            for s in (-1,1):
                for j in [0,1]:
                    ob.grid('denim',15,4,lambda t,u:waist(s*(.39+.18*j+.062*u-.046*(1-t)),98.5+8.3*t,.077+.38*sin(pi*u)*t),weight=hips)
    ob.finish()

def shoes(i):
    obj=Piece('Footwear',i,area='rigid')
    sport=i in (1,4);high=i in (3,4);last=21 if i==3 else 16 if i in (4,6) else 8.7 if i==5 else 9.2
    for sign,k in [(1,'L'),(-1,'R')]:
        ankle=tocm(rig.data.bones['foot'+k].head_local)
        def transform(x,y,z):return sign*(abs(ankle[0])+x+.08*z),y,ankle[2]+z
        def weight(p):
            toe=sm(14,20,p[2])*.88
            shin=sm(8,17,p[1])
            return {'foot'+k:1-toe-shin,'toes'+k:toe,'shin'+k:shin}
        def foot(y,a,e=0):
            r,back,front=interp([(-3,5.48,-7.48,21.8),(.4,5.68,-7.37,21.76),(1.6,5.5,-7.2,21.54),
              (3.1,5.27,-7.04,19.7),(4.5,4.98,-6.7,14.03),(6.7,4.8,-6.1,9.8),(9.4,4.57,-5.5,6.28),
              (13,4.95,-5.19,5.05),(22,5.43,-6,5.71)],y)
            v=sp(cos(a),.76)
            return transform((r+e+.78*v-.98*abs(v)**3)*sp(sin(a),.76),y,(front+back)*.5+((front-back)*.5+e)*v)
        sole='cream' if sport else 'sole'
        for mat,b,t,e in [('sole',-2.66,-2.09,.45),(sole,-2.09,.43,.64),('welt' if sport else 'black',.33,.65,.75),('shoe',.58,last,0)]:
            obj.ring(mat,16 if mat=='shoe' else 4,lambda q,a:foot(b+(t-b)*q,a,e),44,weight=weight)
        obj.ring('sole',3,lambda q,a:mix(transform(0,-2.64,5),foot(-2.63,a,.44),q),44,weight=weight)
        def sock(q,a):
            return transform((3.92+1.12*q)*sin(a)+.94*q,6+q*17,(4.49+1.17*q)*cos(a)-q*(.8 if F else 1.29))
        obj.ring('sole',9,sock,36,weight=weight)
        for q in [.85,.94]:
            obj.cord('sole',lambda t:sock(q,t*2*pi),.23,40,weight)
        obj.ring('shoe',5,lambda q,a:foot(last-1.23+1.35*q,a,.61*sin(pi*q)),40,weight=weight)
        for side in [-1,1]:
            if sport:
                for j in [0,1]:
                    obj.grid('stripe',5,7,lambda t,u:foot(1.04+4.3*t,side*(1.14+.21*j+.54*t+.131*u),.22),weight=weight)
            obj.cord('cream' if sport else 'black',lambda t:foot(1.05+3.45*t,side*(.45+.48*t),.21),.12,14,weight)
        if i==5:
            obj.grid('shoe',6,20,lambda t,u:foot(4.69+1.36*t,(u-.5)*2.17,.43),weight=weight)
            for side in (-1,1):
                obj.cord('metal',lambda t:foot(5.2+.34*sin(2*pi*t),side*(.355+.141*cos(2*pi*t)),.83),.17,20,weight)
            obj.cord('metal',lambda t:foot(5.2,(t-.5)*.54,.94),.179,19,weight)
        if i==6:
            for side in (-1,1):
                obj.grid('sole',10,14,lambda t,u:foot(6.17+9.31*t+1.2*(2*u-1)**4*(1-t),side*(1.07+.93*u),.26),weight=weight)
                for j in range(8):obj.cord('black',lambda t:foot(7.2+8*t,side*(1.125+.11*j),.28),.082,12,weight)
            obj.cord('shoe',lambda t:foot(last-2+4.8*sin(t*pi),pi+.26*(2*t-1),.5),.32,16,weight)
        for n in range(0 if i>=5 else 8 if high else 4):
            y=3.44+n*(1.55 if high else .88)
            for side in [-1,1]:
                obj.cord('cream' if sport else 'black',lambda t:foot(y+.64*t,side*(2*t-1)*.52,.35),.161,12,weight)
                obj.stud('zip',foot(y,.52*side,.36),.28,weight,.18)
        if high:
            obj.ring('shoe',3,lambda t,a:foot(last-2.1+t*1.1,a,.48),40,weight=weight)
    obj.finish()
def gi():
    # A double wrap with a reinforced collar. The skirt flares out below
    # the obi, with a vent at each side seam to let the leg come forward.
    material('canvas','Shirt',.8,grain=545)
    material('binding','Shirt',.76,shade=.69,grain=725)
    material('obi','Tie',.78,grain=640)
    material('obi edge','Tie',.68,shade=.68,grain=750)
    jacket=Piece('Top',10)
    arm=Piece('Top',10,'Gi jacket sleeves',' and ( Outer == 0 or Outer == 6 )')
    sleeve(arm,'canvas',0,True,'gi',2.34,'binding',1.21,.52)
    arm.finish()
    def wrap(t,u):
        a=2*pi*u
        slit=8.4*gauss(abs(sin(a)),1,.021)*(1-t)**12
        h=92.5+t*(neck-92.5)+slit-2.18*t**8*max(0,cos(a))**4
        return torso(h,a,1.21,.52)
    jacket.grid('canvas',74,84,wrap)
    jacket.cord('binding',lambda u:wrap(0,u),.28,112)
    for v in (.012,.034):jacket.cord('binding',lambda u:wrap(v,u),.09,112)
    # Cross the left panel over the right. Layer the underlap only to the V.
    def facing(t,u):
        x,h=interp([(0,-14.8,94.1),(.24,-13.2,111),(.68,.15,143),(1,6.57,neck-1.8)],t)
        x+=5.35*(u-.5)
        # Flatten the overlap under the belt, including the stitch cords.
        press=sm(105,109,h)*sm(120,115.6,h)
        return x,h,front(x,h,1.21,.52)+(.74+.58*sin(pi*u))*(1-.97*press)
    def under(t,u):
        x,h,z=facing(.659+.341*t,u)
        return -x,h,z-.41
    for fn,rev in [(under,True),(facing,False)]:
        jacket.grid('binding',46,12,fn,flip=rev)
        for j in range(6):
            jacket.cord('canvas',lambda t:fn(t,.055+.178*j),.108 if j in (0,5) else .062,54)
    collar(jacket,'binding',neck-3.3,2.95,7.42 if F else 8.36,.77)
    # Topstitch the facing through the wrap, catching the edge at the hem.
    jacket.cord('binding',lambda t:mix(wrap(.003,.889),facing(0,.46),t),.17,18)
    # Two passes of the belt, a wrapped square knot and flexible hanging ends.
    def band(t,a):
        h=109.4+5.12*t+1.22*(1-cos(a))+.39*sin(a)
        # Cinch the upper edge along the same taper as the jacket beneath.
        x,_,z=torso(h,a,1.21,.52)
        return x+1.03*sin(a),h,z+(1.22+.23*sin(pi*t))*cos(a)
    jacket.ring('obi',9,band,96)
    for t in (.03,.13,.49,.84,.97):
        jacket.cord('obi edge',lambda u:band(t,2*pi*u),.19 if t==.49 else .11,96)
    for side in (-1,1):
        def tail(t,u):
            x=side*(1.33+(7.63+side)*t+2.04*(2*u-1)+1.39*sin(t*pi))
            h=111.6-(17.1+1.86*side)*t+1.41*(2*u-1)
            return x,h,20.03+.84*sin(pi*t)+.45*cos(u*pi)
        jacket.grid('obi',23,7,tail,flip=side>0)
        for u in (.04,.96):jacket.cord('obi edge',lambda t:tail(t,u),.14,26)
        if side==1:
            for d in (.78,.87):
                jacket.grid('stripe',2,9,lambda t,u:tuple(np.array(tail(d+.046*t,u))+[0,0,.13]),flip=True)
        def knot(t,a):
            return side*(t-.5)*8.24,111.8+(t-.5)*2.25+2.03*cos(a),19.58+2.22*sin(a)
        jacket.ring('obi',12,knot,28,flip=side<0)
    jacket.ring('obi edge',12,lambda t,a:((2.43+.32*cos(2*pi*t))*sp(sin(a),.71),
                109.19+5.37*t,20.61+2.15*sp(cos(a),.72)),40)
    jacket.finish()

def bare_feet():
    # The original booted figure stops at the ankles. Extend the calf skin,
    # with a raised arch and individually shaped toes on the existing toe rig.
    obj=Piece('Footwear',7,area='rigid')
    mats['bare']=anatomy.data.materials[1]
    for sign,k in [(1,'L'),(-1,'R')]:
        ankle=tocm(rig.data.bones['foot'+k].head_local)
        def weight(p):
            shin=sm(8,16,p[1])
            toe=sm(11,17,p[2]-ankle[2])*(1-shin)
            return {'foot'+k:1-shin-toe,'toes'+k:toe,'shin'+k:shin}
        def local(x,h,z):
            return sign*(abs(ankle[0])+x+.06*z),h,ankle[2]+z
        def surface(t,a):
            h=-2.65+t*23.1
            w,b,f=interp([(-2.65,3.54,-5.3,15.55),(-1.77,4.61,-6.06,16.94),
              (.16,4.94,-6.37,16.9),(1.44,4.49,-6.04,13.42),(3.6,3.98,-5.7,8.46),
              (7.3,3.62,-5.24,4.57),(10,3.17,-4.98,3.84),(15,3.14,-4.94,3.28),(20.45,3.48,-4.63,3.35)],h)
            z=(b+f)*.5+sp(cos(a),.71)*(f-b)*.5
            x=(w-.98*sm(8,-3,z))*sp(sin(a),.79)+sm(9,21,h)*1.03
            h+=1.42*gauss(z,3.12,4.43)*sm(1,-4,x)*sm(1,-2.65,h)
            return local(x,h,z)
        obj.ring('bare',39,surface,52,sign<0,weight)
        obj.ring('bare',6,lambda t,a:mix(local(0,-2.48,4),surface(0,a),t),52,sign>0,weight)
        for x,r,end in [(-3.35,1.34,20.7),(-.98,1.01,20.92),(1.03,.96,20.07),(2.91,.87,18.95),(4.39,.76,17.41)]:
            def toe(t,a):
                z=13.6+(end-13.6)*t
                d=r*sp(sin(t*pi),.49)
                return local(x+d*sin(a),-1.16+d*cos(a)*1.06,z)
            obj.ring('bare',14,toe,18,sign>0,weight)
    # Sample a continuous patch of the character's own lower-leg albedo.
    calf=min(bm.polygons,key=lambda p: (p.center-Vector(xyz((14.1,33,6)))).length)
    uv=bm.uv_layers.active.data
    center=np.mean([uv[k].uv[:] for k in calf.loop_indices],axis=0)
    obj.uv=[tuple(center+.004*(np.array(p)-.5)) for p in obj.uv]
    obj.finish()

def bag(number,layer,rule,ease,loose):
    # A strap fitted to a shirt will disappear inside a coat. Cut three
    # lengths on the actual torso blocks and let Blender select the right one.
    satchel=number==2
    name=layer+'   /   '+slots['Bag'][number]
    ob=Piece('Bag',number,name,' and '+rule)
    direction=-1 if satchel else 1
    width=2.42 if satchel else 3.68
    padding=1.86 if layer=='Quilted' else .66
    height=98 if satchel else 110
    depth=(17.76 if satchel else 19.48)+(3.67 if ease>2 else 0)
    radius=3.84 if satchel else 4.24
    length=10 if satchel else 12.26
    cx=11 if satchel else 9
    # The stiff crossbody webbing sits on the first quilted channel,
    # below the inward curve at the ribs. Match the vest's side seam.
    quilted=layer=='Quilted' and not satchel
    anchor=5.15 if quilted else 7
    def pouch(t,a):
        u=sp(sin(a),.34)
        return direction*(cx+length*u),height+13*t+1.66*u,depth+radius*sp(cos(a),.36)-3.24*u
    def ribbon(t,u,back=False):
        # Round the strap over the shoulder, then follow the front and
        # back panels. The front ends directly on the top seam of the bag.
        along=t*(2-t) if t<.05 else .0975+(t-.05)*.95
        h=neck-1.34+(height+(anchor if back else 12)-neck+1.34)*along
        x=direction*(-12.61+((26.7 if back else 12.61+cx)*along)+width*(u-.5))
        r=torso(h,pi*.5,ease,loose)[0]
        a=math.asin(sp(max(-.985,min(.985,x/r)),1/.946))
        z=torso(h,pi-a if back else a,ease,loose)[2]
        z+=(-1 if back else 1)*padding
        z=3.04+(z-3.04)*sm(0,.063,t)
        if not back:z+=(depth-z)*sm(.83,1,t)
        return x,h,z
    for rear in (False,True):
        ob.grid('bag',70,6,lambda t,u:ribbon(t,u,rear),flip=rear!=satchel)
        for edge in (.08,.92):
            ob.cord('metal' if satchel else 'stripe',lambda t:ribbon(t,edge,rear),.086,64)
    def sling(t,u):
        # Return around the ribs from the back strap to the side buckle.
        p=ribbon(1,u,True);q=pouch(.42+.23*u,pi*.5)
        # Bend on the surface of the coat. A chord from the shoulder
        # strap to the side seam disappears into the quilted panels.
        r=torso(p[1],pi*.5,ease,loose)[0]+padding
        start=pi-math.asin(sp(min(.985,abs(p[0])/r),1/.946))
        a=start+(.72-start)*t
        y=p[1]+(u-.5)*width*sm(0,.18,t)
        x,_,z=torso(y,a,ease,loose)
        if quilted:
            # Keep the top edge on the same radius as the centre line
            # where the webbing bridges the curved side of the baffle.
            x=max(x,torso(p[1],a,ease,loose)[0])
        arc=direction*(x+padding*sin(a)),y,z+padding*cos(a)
        return mix(mix(p,arc,sm(0,.09,t)),q,sm(.72,1,t))
    ob.grid('bag',33,6,sling)
    ob.ring('bag',12,pouch,56,flip=satchel)
    for t in (0,1):
        ob.ring('bag',4,lambda v,a:mix((direction*cx,height+13*t,depth),pouch(t,a),v),56,flip=bool(t)!=satchel)
        ob.cord('black',lambda q:pouch(t,q*2*pi),.22,56)
    if satchel:
        ob.grid('bag',7,36,lambda t,u:tuple(np.array(pouch(.44+.56*t,(u-.5)*2.74))+[0,0,.38]),flip=True)
        ob.stud('metal',(-cx,height+6.4,depth+radius+.53),1.17,depth=.52)
    else:
        ob.cord('zip',lambda q:pouch(.73,(q-.5)*2.78),.22,35)
        ob.stud('metal',pouch(.69,-.68),.6)
    ob.finish()

def accessories():
    ob=Piece('Neck',1)
    def tie(t,u):
        h=114+t*46;w=3.34-1.79*t
        x=(2*u-1)*w
        return x,h+2.65*abs(u*2-1)*sm(.08,0,t),front(x,h,.4,.06)+.69+.33*sin(pi*u)
    ob.grid('satin',34,8,tie)
    ob.grid('satin',8,8,lambda t,u:((u*2-1)*(1.79+1.23*t),157.9+t*4.58,front(0,157.9+t*4.58,.83,.1)+1+sin(pi*u)))
    ob.finish()
    ob=Piece('Neck',2)
    for j in range(3):
        def loop(t,a):
            r=10.32+j*.91+1.4*sin(pi*t)
            return r*sin(a),neck-6.3+j*2.45+t*5.4-2.1*cos(a)+1.5*sin(a+j),3.8+(r+2.7)*cos(a)
        ob.ring('satin',9,loop)
        ob.cord('stripe',lambda t:loop(.08,t*2*pi),.15,60)
    ob.finish()
    ob=Piece('Neck',3)
    def chain(t):
        a=t*2*pi;h=neck-1.8-17*max(0,cos(a))**2
        x=10.65*sin(a)
        # Roll over the collar instead of jumping between front and back.
        front_z=front(x,h,1.39,.33)+1.08
        # Tuck the return under the jacket at the nape. The front drop
        # still has to clear the shirt and its raised collar.
        rear=7.35 if F else 8.03
        z=2.36+(rear if cos(a)<0 else 10.89)*cos(a)
        z+=(front_z-z)*sm(-.06,.45,cos(a))
        return x,h,z
    ob.cord('metal',chain,.235,92);ob.stud('metal',chain(0),1.16,depth=.38)
    ob.finish()
    for j in [1,2]:
        ob=Piece('Eyewear',j,area='rigid');metal='black' if j==1 else 'metal';w={'head':1}
        eye=tocm(rig.data.bones['eyeL'].head_local)
        for sign in [-1,1]:
            def rim(a,f=1):
                x=eye[0]+2.84*f*sp(cos(a),.67 if j==1 else .94)
                return sign*x,eye[1]+.04+1.98*f*sp(sin(a),.74 if j==1 else 1),eye[2]+3.76-.051*x*x
            ob.ring('glass',5,lambda t,a:rim(a,t),40,weight=w)
            ob.cord(metal,lambda t:rim(2*pi*t),.269 if j==1 else .117,48,w)
            ob.cord(metal,lambda t:mix(rim(.25),(sign*7.64,eye[1]-.02,2.25),t),.21 if j==1 else .14,26,w)
        ob.cord(metal,lambda t:((t-.5)*2.32,eye[1]+1.08+.21*sin(pi*t),eye[2]+3.83),.19,15,w)
        ob.finish()
    for number in (1,2):
        bag(number,'Shirt','Outer == 0',.65,.19)
        bag(number,'Quilted','Outer == 6',3.25,.68)
        bag(number,'Coat','Outer != 0 and Outer != 6',3.25,.73)

    ob=Piece('Neck',4)
    h=neck-5.08
    for side in (-1,1):
        def wing(t,u):
            y=h+(t-.5)*(2.32+u*3.35)
            return side*(1.11+4.74*u),y,front(0,h,1.24,.07)+1.3+.49*sin(3*pi*t)+.78*sin(u*pi)
        ob.grid('satin',13,9,wing,flip=side<0)
        ob.cord('satin',lambda t:wing(t,1),.186)
    ob.ring('satin',7,lambda t,a:(1.46*sp(sin(a),.61),h+3.25*(t-.5),front(0,h,1.36,.07)+1.58+1.06*sp(cos(a),.61)),24)
    ob.finish()
    ob=Piece('Neck',5)
    ob.cord('bag',chain,.21,84)
    x,h,z=chain(0);h-=1.65
    ob.stud('metal',(x,h,z),1.94,depth=.52)
    ob.stud('glass',(x,h,z+.3),1.62,depth=.36)
    for j in range(4):
        a=j*pi/2
        ob.cord('metal',lambda t:(x+1.46*t*sin(a),h+1.46*t*cos(a),z+.65),.11,9)
    ob.stud('metal',(x,h,z+.68),.32)
    ob.finish()
    head={'head':1}
    ob=Piece('Eyewear',3,area='rigid')
    for s in (-1,1):
        def avi(t,a):
            x=eye[0]+t*3.02*sp(cos(a),.8)
            return s*x,eye[1]+.02+2.27*t*sp(sin(a),.76)-.29*t*cos(a),eye[2]+3.95-.048*x*x
        ob.ring('glass',7,avi,48,weight=head)
        ob.cord('metal',lambda t:avi(1,2*pi*t),.144,56,head)
        ob.cord('metal',lambda t:mix(avi(1,.34),(s*7.82,eye[1],3.12),t),.144,18,head)
    for h in (.57,1.82):
        ob.cord('metal',lambda t:((t-.5)*3.97,eye[1]+h+sin(t*pi)*.25,eye[2]+3.93),.127,26,head)
    ob.finish()
    for k in range(1,4):
        ob=Piece('Earrings',k,area='rigid')
        for side in (-1,1):
            x=side*(8.38 if F else 7.86);h=172.91 if F else 174.5;z=5.66 if F else 5.41
            ob.stud('metal',(x,h,z),.63,head,.67)
            if k==1:ob.stud('cream',(x,h,z+.49),.46,head,.43)
            elif k==2:ob.cord('metal',lambda t:(x+1.12*sin(2*pi*t),h-1.73+1.84*cos(2*pi*t),z+1.27*sin(2*pi*t)),.18,38,head)
            else:
                ob.cord('metal',lambda t:(x,h-3.25*t,z),.12,14,head)
                ob.ring('satin',7,lambda t,a:(x+.94*sin(pi*t)*sin(a),h-5.91+3.55*t,z+.94*sin(pi*t)*cos(a)),9,weight=head)
        ob.finish()
        ob=Piece('Wrist',k,area='rigid')
        x,h,z=tocm(rig.data.bones['handL'].head_local)
        hand={'handL':1}
        rad=3.91 if F else 4.14
        def bracelet(t,a):
            return x+rad*sin(a),h-4.51+2.4*t,z+(rad+.35)*cos(a)
        if k==3:
            for j in [0,.38,.91]:
                ob.cord('metal' if j!=.38 else 'zip',lambda t:bracelet(j,t*pi*2),.33,48,hand)
        else:
            ob.ring('bag' if k==1 else 'metal',6,bracelet,42,weight=hand)
            for j in [.06,.94]:ob.cord('metal',lambda t:bracelet(j,t*pi*2),.15,43,hand)
        if k==1:
            x,h,z=bracelet(.5,0)
            ob.stud('metal',(x,h,z),2.24,hand,.74)
            ob.stud('glass',(x,h,z+.45),1.91,hand,.51)
            for j in range(12):
                a=pi*j/6
                ob.cord('cream',lambda t:(x+(1.37+.29*t)*cos(a),h+(1.37+.29*t)*sin(a),z+.85),.075,4,hand)
            for a,length in [(2.63,1),(.58,1.41)]:
                ob.cord('metal',lambda t:(x+length*t*cos(a),h+length*t*sin(a),z+.98),.099,7,hand)
        ob.finish()

for i in range(1,10):top(i);cover(i)
gi()
for i in range(1,11):pants(i)
for i in range(1,7):shoes(i)
bare_feet()
accessories()
module('repertoire.py')['build_actions'](rig,ctrl,sc,here,F,U,drive)
bpy.context.view_layer.update()
for ob in list(bpy.context.selected_objects):ob.select_set(False)
bpy.context.view_layer.objects.active=ctrl;ctrl.select_set(True)
guide=bpy.data.texts.new('00  READ ME   /   WARDROBE');guide.write('\n'.join(readme))
for area in bpy.context.screen.areas:
    if area.type=='PROPERTIES':area.spaces.active.context='OBJECT'
    if area.type=='VIEW_3D':
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.shading.color_type='MATERIAL'
        area.spaces.active.region_3d.view_distance=3.1
        area.spaces.active.region_3d.view_location=(0,0,1)
for screen in bpy.data.screens:
    for a in screen.areas:
        if a.type=='TEXT_EDITOR':
            a.spaces.active.text=panel
            a.spaces.active.top=0
if args:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()),compress=True)
print('WARDROBE',len(root.all_objects),len(bpy.data.actions),[o.name for o in rig.children if not o.hide_render],flush=True)
