"""Additional portrait keys and Cycles/Eevee skin, eye and lip materials.
All masks are in rest space and follow the animated surface.
"""
import bpy
import numpy as np


def eye_center(female):
    """Centre of the left iris in the 190 cm pattern space."""
    return (3.295, 177.63) if female else (3.093, 178.94)


def refine(body, female, unit):
    """Sculpt the neutral face, keeping the artist's expression deltas intact."""
    xyz = np.array([v.co[:] for v in body.data.vertices]) / unit
    x, depth, y = xyz.T
    a = abs(x)
    lip = y - (170.92 if female else 171.75)
    eye = y - eye_center(female)[1]

    def ridge(v, center, width):
        return np.exp(-((v - center) / width) ** 2)

    # Paired philtrum columns taper into the peaks of the upper lip.
    bow = ridge(a, .56 + .095 * lip, .26)
    pad = ridge(a, 1.03, .6) * ridge(lip, -.94, .38)
    smile = ridge(a, 2.48, .41) * ridge(lip, -.31, .43)
    forward = (.099 * bow - .067 * ridge(a, 0, .26)) * ridge(lip, 1.05, .76)
    forward += .066 * pad - .117 * smile
    # Define the plane change at the nostril wing and the lower orbital rim.
    forward -= .108 * ridge(a, 1.62, .29) * ridge(lip, 2.73, .64)
    forward += .063 * ridge(a, 1.15, .39) * ridge(lip, 2.58, .44)
    forward += (.105 * ridge(eye, -1.12, .38) - .068 * ridge(eye, -1.61, .28)) * ridge(a, 3.32, 1.25)
    forward += .13 * ridge(a, 4.42, 1.46) * ridge(eye, -2.27, 1.12)
    up = .087 * bow * ridge(lip, .62, .45) + .063 * smile
    # Exclude the mouth lining and the rear of the skull.
    mask = np.clip((-depth - 11.4) / 2.85, 0, 1)
    delta = np.column_stack((np.zeros_like(up), -forward, up)) * (mask * unit)[:, None]
    for key in body.data.shape_keys.key_blocks:
        points = np.empty(xyz.size, 'f')
        key.data.foreach_get('co', points)
        points.reshape(-1, 3)[:] += delta
        key.data.foreach_set('co', points)
    basis = body.data.shape_keys.key_blocks[0]
    basis.data.foreach_get('co', points)
    body.data.vertices.foreach_set('co', points)
    body.data.update()


def portrait(rig,body,F,U,drive,swatch):
    def position(o):
        return np.array([[v.co.x,v.co.z,-v.co.y] for v in o.data.vertices])/U
    p=position(body)
    x,y,z=p.T;ax=abs(x)
    eyeX,h=eye_center(F)
    lip=170.92 if F else 171.75
    G=lambda v,w:np.exp(-(v/w)**2)
    def gate(a,b,v):
        t=np.clip((v-a)/(b-a),0,1)
        return t*t*(3-2*t)
    face=gate(7.5,12,z)*gate(164,167,y)*gate(190,185,y)
    cheek=face*G(ax-4.38,2)*G(y-h+2.27,1.67)
    hollow=face*G(ax-4.9,1.4)*G(y-h+4.66,2.04)
    nose=face*G(x,1.18)*G(y-h+4.17,1.08)*gate(15.,17.2,z)
    chin=face*G(y-167.65,.91)*gate(12.7,15.,z)
    smile=face*G(x-2.41,1.4)*G(y-lip,1.17)
    def slider(k,value,description,minimum=0.,maximum=1.):
        rig[k]=float(value)
        rig.id_properties_ui(k).update(min=minimum,max=maximum,default=float(value),description=description)
    def prop_color(k,color):
        rig[k]=list(swatch(color))
        rig.id_properties_ui(k).update(subtype='COLOR',min=0.,max=1.,default=rig[k][:])
    def sculpt(name,default,dx,dy,dz,tip):
        slider(name,default,tip,-1,1)
        coords=p+np.stack(np.broadcast_arrays(dx,dy,dz),axis=-1)
        sk=body.shape_key_add(name=name,from_mix=False)
        sk.slider_min=-1
        sk.data.foreach_set('co',np.ascontiguousarray(coords[:,(0,2,1)]*[U,-U,U],dtype='f').ravel())
        drive(sk,'value','v',source=rig,props={'v':name})
    sculpt('Cheek plane',.50 if F else .68,np.sign(x)*(.18*cheek-.31*hollow),.085*cheek,.33*cheek-.48*hollow,'Define the cheek ridge and the hollow below it')
    sculpt('Nose tip',.13 if F else -.095,0,.42*nose,.29*nose,'Lift the tip independently of bridge width')
    sculpt('Chin dimple',.14 if F else .59,0,0,chin*(.14*G(ax-.68,.61)-.26*G(x,.36)),'Shape the central cleft and chin pads')
    sculpt('Half smile',.29 if F else .16,.16*smile,.42*smile,-.17*smile,'Lift one corner of the mouth')
    for name,value,desc in [
            ('Freckles',.52 if F else .18,'Scatter fine freckles over the cheeks and nose'),
            ('Stubble',0 if F else .64,'Darken the beard shadow and add individual follicle marks'),
            ('Lip stain',.42 if F else .12,'Blend lip pigment into the original skin texture'),
            ('Lid depth',.53 if F else .56,'Deepen the upper socket and lower lash line'),
            ('Skin grain',.53,'Skin microrelief intensity'),
            ('Eye gleam',.75,'Strength of the small iris catchlights')]:
        slider(name,value,desc)
    prop_color('Lip pigment','A33C4B' if F else '9D4742')
    prop_color('Iris pigment','50877C' if F else '406888')
    # Soft vertex masks. The base mesh and the cropped civilian head share the masks.
    def attribute(obj,k,v):
        a=obj.data.attributes.new(k,'FLOAT_VECTOR' if v.ndim>1 else 'FLOAT','POINT')
        a.data.foreach_set('vector' if v.ndim>1 else 'value',np.asarray(v,dtype='f').ravel())
    attribute(body,'Dermis',p)
    lx=(ax-2.68)
    curve=lip-.085*(ax/2.4)**2
    upper=curve+.12*G(ax-.62,.34)-.1*G(ax,.3)
    lipshape=G(x,2.45)**.5*gate(2.89,2.27,ax)*G(y-upper+.31,(1.02 if F else .96)*np.maximum(.31,1.-.07*x*x))
    attribute(body,'Vermilion',face*np.clip(lipshape*1.66,0,1))
    eye=G(ax-eyeX,1.77)*face
    socket=eye*(G(y-h-.64,.54)*.94+.64*G(y-h+.76,.39))
    attribute(body,'Socket',np.clip(socket,0,1))
    attribute(body,'Malar',np.clip(cheek+.49*nose+.38*eye*G(y-h+1.47,.58),0,1))
    attribute(body,'Freckle zone',face*gate(7,4.75,ax)*G(y-h+2.28+ax*.09,1.7))
    moustache=G(y-(lip+1.10-.08*ax),.59)*gate(3.5,1.85,ax)
    jaw=gate(lip+1.86+.46*ax,lip-.46+.18*ax,y)*gate(166.,167.7,y)
    side=gate(3.7,6.,ax)*gate(h-1.,h-4.,y)*gate(5,8.6,z)*gate(165.1,168.8,y)
    attribute(body,'Follicles',np.clip(np.maximum(face*np.maximum(jaw,moustache),side)*(1-np.clip(lipshape*3,0,1)),0,1))
    attribute(body,'Lip folds',np.column_stack((x*1.8,y*.38,z*.45)))
    # Group small shader operations into named rows in their respective materials.
    def begin(m):
        nonlocal tree,pbr
        tree=m.node_tree
        pbr=tree.nodes['Principled BSDF']
        pbr.location=(2610,600);tree.nodes['Material Output'].location=(3020,600)
    tree=None;pbr=None
    def node(kind,name,x,y):
        n=tree.nodes.new('ShaderNode'+kind);n.label=name;n.location=(x,y);return n
    def plug(a,b):
        if isinstance(a,bpy.types.NodeSocket):tree.links.new(a,b)
        else:b.default_value=a
    def attr(k,x,y,vector=False):
        a=node('Attribute',k,x,y);a.attribute_name=k;return a.outputs['Vector' if vector else 'Fac']
    def op(kind,a,b,x,y):
        q=node('Math',kind.title(),x,y);q.operation=kind
        plug(a,q.inputs[0]);plug(b,q.inputs[1]);return q.outputs[0]
    def product(a,b,x,y):return op('MULTIPLY',a,b,x,y)
    def value(k,x,y):
        q=node('Value',k,x,y)
        q.outputs[0].default_value=rig[k]
        drive(q.outputs[0],'default_value','v',source=rig,props={'v':k})
        return q.outputs[0]
    def pigment(k,x,y):
        q=node('RGB',k,x,y)
        q.outputs[0].default_value=(*rig[k][:],1.)
        for i in range(3):drive(q.outputs[0],'default_value','v',i,source=rig,props={'v':k})
        return q.outputs[0]
    def tint(a,b,w,x,y,kind='MIX'):
        q=node('MixRGB',kind.title(),x,y);q.blend_type=kind
        plug(w,q.inputs[0]);plug(a,q.inputs[1]);plug(b,q.inputs[2])
        return q.outputs[0]
    def ramp(a,lo,hi,x,y,low=0.,high=1.):
        q=node('MapRange','Feather',x,y)
        for i,v in enumerate([a,lo,hi,low,high]):plug(v,q.inputs[i])
        return q.outputs[0]
    def scatter(vector,freq,lo,hi,x,y):
        q=node('TexVoronoi','Seed points',x,y)
        plug(vector,q.inputs['Vector']);q.inputs['Scale'].default_value=freq
        return ramp(q.outputs['Distance'],lo,hi,x+220,y,1.,0.)
    skin=next(m for m in body.data.materials if m.name.startswith('Skin'))
    begin(skin)
    base=pbr.inputs['Base Color'].links[0].from_socket
    coords=attr('Dermis',-1400,-750,True)
    spot=scatter(coords,2.9,.045,.205,-1090,-925)
    noise=node('TexNoise','Pigment clusters',-1020,-550)
    plug(coords,noise.inputs['Vector']);noise.inputs['Scale'].default_value=1.17;noise.inputs['Detail'].default_value=3.8
    freckles=product(spot,ramp(noise.outputs[0],.418,.613,-715,-500),-403,-510)
    freckles=product(freckles,attr('Freckle zone',-527,-813),-201,-515)
    freckles=product(freckles,value('Freckles',-150,-770),42,-518)
    stubble=scatter(coords,8.45,.059,.299,-1040,-1412)
    shadow=op('ADD',.39,product(stubble,1.02,-550,-1442),-325,-1442)
    shadow=product(shadow,attr('Follicles',-297,-1660),-113,-1442)
    shadow=product(shadow,value('Stubble',-65,-1660),125,-1452)
    c=tint(base,(1.,.53,.42,1),product(.38,attr('Malar',-132,1030),65,1030),275,600,'MULTIPLY')
    c=tint(c,(.37,.211,.22,1),product(attr('Socket',247,1065),value('Lid depth',245,1270),488,1141),622,585,'MULTIPLY')
    c=tint(c,(.225,.107,.043,1),freckles,936,598,'MULTIPLY')
    c=tint(c,(.21,.27,.365,1),shadow,1267,568,'MULTIPLY')
    lipmask=attr('Vermilion',935,1215)
    intensity=product(value('Lip stain',969,996),lipmask,1223,1111)
    c=tint(c,pigment('Lip pigment',1328,1589),intensity,1586,585)
    micro=node('TexNoise','Pore scale',971,-163)
    plug(coords,micro.inputs['Vector']);micro.inputs['Scale'].default_value=12;micro.inputs['Detail'].default_value=3.4
    folds=node('TexNoise','Vertical lip creases',675,-1896)
    plug(attr('Lip folds',411,-1896,True),folds.inputs['Vector'])
    folds.inputs['Scale'].default_value=5.3
    relief=tint(micro.outputs[0],folds.outputs[0],lipmask,1262,-504)
    relief=tint(relief,(.92,.92,.92,1),product(stubble,shadow,1169,-1248),1502,-650)
    grainTint=ramp(relief,.25,.75,1675,-250,.82,1.09)
    c=tint(c,grainTint,.68,1935,583,'MULTIPLY')
    plug(c,pbr.inputs['Base Color'])
    grain=node('Bump','Skin pores',2038,-525)
    grain.inputs['Distance'].default_value=.000086
    plug(value('Skin grain',1669,-589),grain.inputs['Strength'])
    plug(relief,grain.inputs['Height']);plug(grain.outputs[0],pbr.inputs['Normal'])
    rough=op('SUBTRACT',ramp(noise.outputs[0],.28,.72,1300,-30,.385,.554),product(.13,lipmask,1297,199),1748,165)
    plug(rough,pbr.inputs['Roughness'])
    pbr.inputs['Subsurface Weight'].default_value=.118;pbr.inputs['Subsurface Scale'].default_value=.00138
    pbr.inputs['Specular IOR Level'].default_value=.346
    # Iris fiber pattern, limbal ring, pupil and glints move with each eyeball.
    eyes=next(o for o in rig.children if o.name.startswith('Eyes '))
    eyeData=position(eyes)
    eyeData[:,0]-=np.sign(eyeData[:,0])*eyeX
    eyeData[:,1]-=h
    eyeData[:,2]=0
    attribute(eyes,'Iris plane',eyeData)
    begin(eyes.data.materials[0])
    uv=attr('Iris plane',-1210,-452,True)
    def distance(point,x,y):
        q=node('VectorMath','Radial falloff',x,y);q.operation='DISTANCE'
        plug(uv,q.inputs[0]);plug(point,q.inputs[1]);return q.outputs['Value']
    radius=distance((0,0,0),-862,-200)
    rim=ramp(radius,.603,.643,-554,-182,1.,0.)
    dark=ramp(radius,.493,.595,-535,-486,.01,.94)
    pupil=ramp(radius,.239,.264,-497,-819,1.,0.)
    fibers=node('TexNoise','Iris filaments',-112,-450)
    norm=node('VectorMath','Ray direction',-437,-1090);norm.operation='NORMALIZE';plug(uv,norm.inputs[0])
    plug(norm.outputs[0],fibers.inputs['Vector']);fibers.inputs['Scale'].default_value=20
    fibers.inputs['Detail'].default_value=3
    iris=tint(pigment('Iris pigment',177,715),(.105,.135,.16,1),ramp(fibers.outputs[0],.34,.67,148,-280),441,521,'MULTIPLY')
    amber=ramp(radius,.263,.42,-118,306,.56,0.)
    iris=tint(iris,(.37,.19,.055,1),product(amber,fibers.outputs[0],263,269),507,865)
    iris=tint(iris,(.007,.009,.014,1),dark,720,500)
    iris=tint(iris,(.002,.002,.004,1),pupil,978,515)
    # Control the sclera falloff separately from the iris. The upper lid
    # casts a narrow shadow across the top of the visible eye.
    axis=node('SeparateXYZ','Lid height',-523,969);plug(uv,axis.inputs[0])
    white=tint((.79,.76,.7,1),(.41,.27,.24,1),ramp(radius,.71,1.46,-87,1134),599,1295)
    c=tint(white,iris,rim,1248,544)
    c=tint(c,(.39,.32,.37,1),ramp(axis.outputs[1],.08,.55,885,1133),1477,504,'MULTIPLY')
    plug(c,pbr.inputs['Base Color'])
    main=ramp(distance((-.194,.145,0),180,-901),.061,.108,541,-930,1,0)
    second=ramp(distance((.26,-.111,0),175,-1321),.026,.059,545,-1356,.55,0)
    glints=product(op('ADD',main,second,921,-885),value('Eye gleam',1094,-1140),1435,-970)
    pbr.inputs['Emission Color'].default_value=(.95,.96,1,1)
    plug(product(glints,2.25,1682,-884),pbr.inputs['Emission Strength'])
    pbr.inputs['Coat Weight'].default_value=.62;pbr.inputs['Coat Roughness'].default_value=.093
    pbr.inputs['Specular IOR Level'].default_value=.25
    return c,glints,relief


def bake_portrait(actor, rig, body, unit):
    """Use Cycles to bake the Blender portrait on its own rest UVs."""
    from pathlib import Path
    from tempfile import TemporaryDirectory
    import base64

    def linear(hex_color):
        return [((int(hex_color[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)]

    female = actor["sex"] == "female"
    skin = next(m for m in body.data.materials if m.name.startswith("Skin"))
    # Leave the player's skin dye out of the bake. It is applied once at draw time.
    tree = skin.node_tree
    shader = tree.nodes['Principled BSDF']
    tree.links.new(tree.nodes['Image Texture'].outputs[0], shader.inputs['Base Color'])
    # Material inputs already hold the portrait defaults. No live drivers in a still bake.
    color, gleam, relief = portrait(rig, body, female, unit, lambda *args, **kw: None, linear)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.cycles.bake_type = 'EMIT'
    scene.render.bake.use_selected_to_active = False
    scene.render.bake.margin = 12
    scene.render.bake.margin_type = 'EXTEND'

    def bake(obj, mat, source, key, size, data=False):
        bpy.ops.object.select_all(action='DESELECT')
        obj.hide_render = False
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        tree = mat.node_tree
        emission = tree.nodes.new('ShaderNodeEmission')
        tree.links.new(source, emission.inputs['Color'])
        tree.links.new(emission.outputs[0], tree.nodes['Material Output'].inputs['Surface'])
        target = tree.nodes.new('ShaderNodeTexImage')
        image = bpy.data.images.new(key, size, size, alpha=False, is_data=data)
        target.image = image
        tree.nodes.active = target
        bpy.context.view_layer.update()
        print('Cycles', key, size, flush=True)
        if 'FINISHED' not in bpy.ops.object.bake(type='EMIT'):
            raise RuntimeError(key)
        with TemporaryDirectory() as temp:
            image.filepath_raw = str(Path(temp) / key)
            image.file_format = 'PNG'
            image.save()
            actor['textures'][key] = base64.b64encode(Path(image.filepath_raw).read_bytes()).decode()
        tree.nodes.remove(target)
        tree.nodes.remove(emission)
        bpy.data.images.remove(image)

    # Include the skin under sleeves and the civilian neckline in the same atlas.
    body.data.materials.clear()
    body.data.materials.append(skin)
    body.data.polygons.foreach_set('material_index', np.zeros(len(body.data.polygons), 'i'))
    skin_map = next(g['map'] for g in actor['groups'] if g['swatch'] == 'Skin')
    bake(body, skin, shader.inputs['Base Color'].links[0].from_socket, skin_map, 3072)
    bake(body, skin, relief, 'pores.png', 2048, data=True)

    # Both corneas share the same planar projection in their own eye space.
    # Bake a flat swatch so overlapping eye shells cannot overwrite one another.
    bpy.ops.mesh.primitive_plane_add(size=2, calc_uvs=True)
    card = bpy.context.object
    plane = card.data.attributes.new('Iris plane', 'FLOAT_VECTOR', 'POINT')
    for item, vertex in zip(plane.data, card.data.vertices):
        item.vector = vertex.co * 2
    eye = next(o for o in rig.children if o.name.startswith('Eyes '))
    iris = eye.data.materials[0]
    card.data.materials.append(iris)
    pigment = next(n for n in iris.node_tree.nodes if n.label == 'Iris pigment')
    for key, rgb in [('lightblue', '6098BD'), ('bluegreen', '50A694'), ('brown', '985A34')]:
        pigment.outputs[0].default_value = (*linear(rgb), 1.)
        bake(card, iris, color, key + '_eye.png', 512)
    bake(card, iris, gleam, 'gleam.png', 512, data=True)
