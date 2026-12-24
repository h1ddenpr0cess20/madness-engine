"""Five sculpted hairstyles, fitted directly to each character's head in Blender."""
import bpy,math,random
import numpy as np
from math import sin,cos,pi,sqrt,exp
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
STYLES=['Fade','Coils','Sweep','Knot','Waves']

def viewport_dye(material,rig,drive,gain=1.):
    # Solid shading reads the material color instead of the shader graph.
    for j in range(3):
        drive(material,'diffuse_color',f'v * {gain}',j,source=rig,props={'v':'Hair'})

def dye_cards(material,rig,drive):
    """Keep the original alpha and convert baked strand color to neutral detail."""
    nt=material.node_tree
    texture=next(n for n in nt.nodes if n.type=='TEX_IMAGE')
    color=next(n for n in nt.nodes if n.type=='RGB' and n.label=='Hair')
    pixels=np.empty(len(texture.image.pixels),dtype='f')
    texture.image.pixels.foreach_get(pixels)
    rgba=pixels.reshape(-1,4)
    # Blender samples the image in linear light. Measure only visible strands.
    gray=rgba[:,:3]@np.array([.2126,.7152,.0722],dtype='f')
    mean=float(np.dot(gray,rgba[:,3])/max(1.,rgba[:,3].sum()))
    for node in list(nt.nodes):
        if node.type=='MIX_RGB':nt.nodes.remove(node)
    luminance=nt.nodes.new('ShaderNodeRGBToBW');luminance.location=(-830,520)
    detail=nt.nodes.new('ShaderNodeMapRange');detail.location=(-625,520)
    detail.label='Strand shading';detail.clamp=True
    detail.inputs['From Max'].default_value=max(.001,2*mean)
    detail.inputs['To Min'].default_value=.36
    dye=nt.nodes.new('ShaderNodeMixRGB');dye.location=(-300,455)
    dye.blend_type='MULTIPLY';dye.inputs[0].default_value=1.
    nt.links.new(texture.outputs['Color'],luminance.inputs[0])
    nt.links.new(luminance.outputs[0],detail.inputs[0])
    nt.links.new(color.outputs[0],dye.inputs[1])
    nt.links.new(detail.outputs[0],dye.inputs[2])
    nt.links.new(dye.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
    viewport_dye(material,rig,drive)

def build_hair(rig,body,F,U,drive):
    rng=random.Random(77)
    coll=next(o for o in rig.children if o.name.startswith('Hair ')).users_collection[0]
    for obj in rig.children:
        if obj.name.startswith('Hair '):dye_cards(obj.data.materials[0],rig,drive)
    rig.id_properties_ui('Haircut').update(min=0,max=8,description='0 Quiff    1 Crop    2 Bob    3 Ponytail    4 Fade    5 Coils    6 Sweep    7 Knot    8 Waves')
    def cm(p):return Vector((p.x,p.z,-p.y))/U
    def world(p):return (p[0]*U,-p[2]*U,p[1]*U)
    def smooth(a,b,x):
        t=max(0,min(1,(x-a)/(b-a)))
        return t*t*(3-2*t)
    def gauss(x,c,r):return exp(-((x-c)/r)**2)
    def mix(a,b,t):return a*(1-t)+b*t
    pts=[cm(v.co) for v in body.data.vertices]
    skull=BVHTree.FromPolygons(pts,[f.vertices[:] for f in body.data.polygons if all(pts[v][1]>163 for v in f.vertices)])
    kd=KDTree(len(pts))
    for i,pt in enumerate(pts):
        if pt[1]>167:kd.insert(pt,i)
    kd.balance()
    center=Vector((0,179.8,5.55))
    def mat(title,gain,rough):
        m=bpy.data.materials.new(title);m.use_nodes=True
        m.diffuse_color=(*(c*gain for c in rig['Hair'][:]),1)
        viewport_dye(m,rig,drive,gain)
        nt=m.node_tree;bs=nt.nodes['Principled BSDF']
        bs.inputs['Roughness'].default_value=rough;bs.inputs['Specular IOR Level'].default_value= .135
        bs.inputs['Sheen Weight'].default_value=.008
        rgb=nt.nodes.new('ShaderNodeRGB');rgb.location=(-765,469);rgb.label='Hair'
        rgb.outputs[0].default_value=(*rig['Hair'][:],1)
        for j in range(3):drive(rgb.outputs[0],'default_value','v',j,source=rig,props={'v':'Hair'})
        uv=nt.nodes.new('ShaderNodeTexCoord');uv.location=(-1260,-95)
        scale=nt.nodes.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.location=(-1050,-110)
        scale.inputs[1].default_value=(280,12,1) if title.endswith('roots') else (76,4,1)
        nt.links.new(uv.outputs['UV'],scale.inputs[0])
        noise=nt.nodes.new('ShaderNodeTexNoise');noise.location=(-861,-99)
        noise.inputs['Scale'].default_value=1.47;noise.inputs['Detail'].default_value=2.4
        nt.links.new(scale.outputs[0],noise.inputs['Vector'])
        tone=nt.nodes.new('ShaderNodeMapRange');tone.location=(-571,135)
        for i,v in enumerate((.24,.76,gain*.55,gain*1.35)):tone.inputs[i+1].default_value=v
        nt.links.new(noise.outputs[0],tone.inputs[0])
        mul=nt.nodes.new('ShaderNodeMixRGB');mul.location=(-276,388);mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1
        nt.links.new(rgb.outputs[0],mul.inputs[1]);nt.links.new(tone.outputs[0],mul.inputs[2])
        nt.links.new(mul.outputs[0],bs.inputs['Base Color'])
        bump=nt.nodes.new('ShaderNodeBump');bump.location=(-277,-203);bump.inputs['Distance'].default_value=.00025;bump.inputs['Strength'].default_value=.52
        nt.links.new(noise.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],bs.inputs['Normal'])
        if title.endswith('roots'):
            fade=nt.nodes.new('ShaderNodeAttribute');fade.attribute_name='Fade';fade.location=(-552,-492)
            nt.links.new(fade.outputs['Fac'],bs.inputs['Alpha'])
        m['shade']=gain
        return m
    # The fade has no highlight strands, so its single material takes the
    # full dye. The other cuts keep darker roots and intermediate fibers.
    fade_root=mat('Atelier hair   /   fade roots',1.,.75)
    root=mat('Atelier hair   /   roots',.129/.218,.75)
    fiber=mat('Atelier hair   /   fiber',.179/.218,.59)
    sheen=mat('Atelier hair   /   ribbon',1.,.58)
    for n,name in enumerate(STYLES,4):
        vertices=[];faces=[];uv=[];pat=[];fade=[]
        def grid(mat,rows,cols,fn,alpha=None):
            offset=len(vertices)
            for i in range(rows+1):
                for j in range(cols):
                    t=i/rows;a=j*2*pi/cols
                    vertices.append(fn(t,a))
                    fade.append(alpha(t,a) if alpha else 1.)
            for i in range(rows):
                for j in range(cols):
                    a=offset+i*cols+j;b=offset+i*cols+(j+1)%cols
                    faces.append((a,b,b+cols,a+cols));pat.append(mat)
                    uv.extend([(j/cols,i/rows),((j+1)/cols,i/rows),((j+1)/cols,(i+1)/rows),(j/cols,(i+1)/rows)])
        def rootpt(t,a):
            a=(a+pi)%(2*pi)-pi
            # The hairline rises above the ear and falls down the nape.
            k=abs(a)
            elev=.39+.111*gauss(k,.45,.29)-.167*gauss(k,.93,.142)
            elev-=.41*smooth(.68,1.23,k)
            elev-=.278*gauss(k,1.207,.068)
            elev+=.158*gauss(k,1.58,.193)-.782*smooth(1.72,2.63,k)
            if F:elev-=.046
            elev+=.014*sin(a*17)+.007*cos(a*46)
            b=mix(elev,pi*.5-.001,t)
            ray=Vector((.716*sin(a)*cos(b),sin(b),cos(a)*cos(b))).normalized()
            point,normal,index,distance=skull.ray_cast(center,ray,17)
            if point is None:point=center+ray*10.45
            # Keep the cap behind the outer ear shell.
            if 1.26<k<1.93 and point[1]<181:point.x=max(-8.05 if F else -7.5,min(8.05 if F else 7.5,point.x))
            swell=.12+.33*smooth(0,.57,t)
            if n==5:swell+=1.17*smooth(.01,.34,t)
            if n==6:swell+=1.04*smooth(.14,.42,t)+.67*max(0,cos(a))
            if n in (7,8):swell+=.71*smooth(.0,.34,t)
            swell+=.083*sin(a*57-2*t)*sin(pi*t)
            return point+ray*swell
        grid(0,21,104,rootpt,lambda t,a:.27+.73*smooth(-.014,.32 if n in (4,5) else .09,t))
        def lock(points,w,d,style=1,twist=0,rows=16,cols=10,taper=True,axis=(0,0,1)):
            controls=[Vector(p) for p in points]
            def path(t):
                if len(controls)==4:
                    a,b,c,e=controls
                    return a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+e*t**3
                i=min(len(controls)-2,int(t*(len(controls)-1)))
                f=t*(len(controls)-1)-i
                a=controls[max(0,i-1)];b=controls[i];c=controls[i+1];e=controls[min(i+2,len(controls)-1)]
                return b+.5*f*((c-a)+f*((2*a-5*b+4*c-e)+f*(3*(b-c)+e-a)))
            normal=Vector(axis)
            frames=[]
            for i in range(rows+1):
                t=i/rows;pt=path(t)
                tangent=(path(min(1,t+.003))-path(max(0,t-.003))).normalized()
                if abs(normal.dot(tangent))>.979:normal=tangent.orthogonal()
                normal=(normal-tangent*normal.dot(tangent)).normalized()
                cross=tangent.cross(normal).normalized()
                frames.append((pt,normal.copy(),cross))
            def curve(t,a):
                pt,norm,cr=frames[round(t*rows)]
                scale=(.06+.94*sin(pi*t)**.53) if taper else 1.
                v=a+twist*t
                return pt+scale*(w*cr*cos(v)+d*norm*sin(v))*(1+.088*sin(5*a+2*t))
            grid(style,rows,cols,curve)
        if n==5:
            # Packed, irregular clusters of short, coiled locks.
            for row in range(14):
                count=int(48*cos(row*.111))+1
                for j in range(count):
                    a=2*pi*(j+(row%2)*.5+rng.uniform(-.23,.23))/count
                    t=.099+.067*row+rng.uniform(-.031,.031)
                    if t<.23 and cos(a)<.57:continue
                    p=rootpt(t,a);rad=(p-center).normalized()
                    if p[1]<179.5 and cos(a)>.07:continue
                    u=rad.orthogonal().normalized();v=rad.cross(u)
                    size=rng.uniform(.61,1.04)*(.57+.46*smooth(.08,.26,t))
                    p+=rad*size*.55
                    phase=rng.uniform(-pi,pi)
                    def coil(k,b):
                        lat=pi*(k-.5);q=b+.81*lat
                        return p+size*(rad*1.22*sin(lat)+cos(lat)*(u*cos(q)+v*sin(q)))*(1+.14*sin(4*q+phase)*cos(lat)+.087*cos(5*lat+b))
                    grid(1 if j%4 else 2,7,8,coil)
        if n==6:
            for j in range(29):
                q=j/28;x=-6.75+13.5*q
                p=rootpt(.094+rng.uniform(-.042,.042),(q-.5)*2.3)
                R=rng.uniform(-.56,.56)
                lock([p-(p-center).normalized()*.66,
                      (x-1.51,188.77+sin(q*pi)*4.83+R,17.8-2.14*q+R),
                      (x+3.7,193.88+2.16*sin(pi*q)+R,8.15+R),
                      (x*.88+1.65,185.6+R,-2.24)],
                     rng.uniform(.75,1.33),1.1+R*.27,2 if j%5==0 else 1,.71+R,24,10)
        if n==7:
            for j in range(42):
                a=j*2*pi/42
                tracks=[rootpt(t,a+.117*t) for t in (.035,.16,.31,.49,.68,.79)]
                tracks.extend([Vector((2.6*sin(a),190.8,-.68+2.5*cos(a))),Vector((.45*sin(a),191.25,-.62))])
                lock(tracks,.685,.418,2 if j%6==0 else 1,.08,19,10,axis=(sin(a),.13,cos(a)))
            for j in range(12):
                a=j*2*pi/12
                lock([(sin(a)*2.61,189.1,-1.57+cos(a)*2.61),(sin(a+.6)*5.82,191.4,-1.6+cos(a+.6)*5.82),
                      (sin(a+1.36)*5.58,197.3,-1.8+cos(a+1.36)*5.58),(sin(a+1.92)*.62,195.28,-1.91+cos(a+1.92)*.62)],
                     1.55,1.34,2 if j%6==0 else 1,1.29,18,12)
            for side in (-1,1):
                lock([(side*6.24,183.47,12),(side*8.51,180.29,11.52),(side*6.81,175.5,12.5),(side*7.22,172,10.4)],.244,.13)
        if n==8:
            for side in [-1,1]:
                for j in range(23):
                    f=j/22
                    angle=1.01+2.16*f
                    xx=(10.87 if F else 10.62)*sin(angle)*side
                    zz=4.37+12.35*cos(angle)
                    a=angle*side
                    offset=1.25*sin(4.9*j)
                    control=[(side*-.22,185.97+sin(pi*f)*4.87,15.5-18.4*f),
                       (side*(4.17+1.15*sin(pi*f)),187.72+sin(pi*f)*3.68,15.5-19.7*f),
                       (xx*.773,185.38+offset*.28+1.67*sin(pi*f),zz+.65*max(0,cos(a))),
                       (xx,181.6,zz-.35),(xx*.94,175.9,zz-.91+offset*.26),
                       (xx*1.18,169.78,zz+.93),(xx*1.15,165.7+offset,zz+1.2),
                       (xx*1.36,160.7+1.7*offset,zz+3.41*max(0,cos(a)))]
                    lock(control,1.57+offset*.22,1.37,2 if j%7==0 else 1,.69,31,12,axis=(sin(a),.3,cos(a)))
                for j in range(3):
                    lock([(side*.4,185.93,15),(side*5,186.6,16.45),(side*7.69,181.9,14.09),
                         (side*(8.41+j*.5),177.52,10.63),(side*8.22,170.32,11.78),(side*(9.64+j*.43),165.55-j*1.91,13.09)],
                         .69,.39,1,.55,24,10)
        title='Hair   /   '+name
        mesh=bpy.data.meshes.new(title);mesh.from_pydata([world(v) for v in vertices],[],faces);mesh.update()
        for m in [fade_root if name=='Fade' else root,fiber,sheen]:mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index',np.asarray(pat,'i'))
        mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
        mesh.uv_layers.new(name='Fibers').data.foreach_set('uv',np.asarray(uv,'f').ravel())
        mesh.attributes.new('Fade','FLOAT','POINT').data.foreach_set('value',np.asarray(fade,'f'))
        obj=bpy.data.objects.new(title,mesh);coll.objects.link(obj);obj.parent=rig
        obj.vertex_groups.new(name='head').add(list(range(len(vertices))),1.,'REPLACE')
        mod=obj.modifiers.new('Follow head','ARMATURE');mod.object=rig;mod.use_deform_preserve_volume=True
        obj['cut']=name.lower()
        obj.shape_key_add(name='Basis')
        ids=np.array([kd.find(v)[1] for v in vertices])
        for k in ['Mass','Muscle','Face shape']:
            sk=obj.shape_key_add(name=k,from_mix=False);sk.slider_min=-1.
            delta=np.array([v.co[:] for v in body.data.shape_keys.key_blocks[k].data])-np.array([v.co[:] for v in body.data.vertices])
            fitted=np.asarray([world(v) for v in vertices])+delta[ids]
            sk.data.foreach_set('co',np.asarray(fitted,'f').ravel())
            drive(sk,'value','v',source=rig,props={'v':k})
        for path in ['hide_viewport','hide_render']:
            drive(obj,path,'cut != '+str(n)+' or not active',source=rig,props={'cut':'Haircut','active':'Show hair'})
