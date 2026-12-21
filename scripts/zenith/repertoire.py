"""Author Blender weapon meshes, hand sockets and editable action tracks."""
import bpy, gzip, json
from mathutils import Matrix, Quaternion, Vector as V, Euler
from math import pi, atan2, radians, sin, cos
import numpy as np

def build_actions(rig,ctrl,sc,here,F,U,drive):
    with gzip.open(here/(('female' if F else 'male')+'-actions.json.gz')) as stream:
        motion=json.load(stream)
    arm=rig.data
    names=motion['bones']
    ratio=1.79/1.65 if F else 1.91/1.76
    to_bl=Matrix.Rotation(pi/2,3,'X')
    conversion=to_bl.to_quaternion()
    equipment=bpy.data.collections.new('05   /   EQUIPMENT')
    sc.collection.children.link(equipment)
    def transform(flat):
        return Matrix(np.array(flat).reshape(4,4).T)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for side in 'LR':
        hand='hand'+side
        g=arm.edit_bones.new('Grip.'+side)
        g.parent=arm.edit_bones[hand]
        ref=transform(motion['rest'][side])
        g.head=g.parent.head+to_bl@(ref.translation-V(motion['pivots'][names.index(hand)]))*ratio
        g.tail=g.head+to_bl@ref.to_3x3()@V((0,.125,0))
        g.align_roll(to_bl@ref.to_3x3()@V((0,0,1)))
    bpy.ops.object.mode_set(mode='OBJECT')
    mats=[]
    for name,c,metallic,rough in [
        ('Brushed steel',(.52,.63,.71),.86,.245),('Honed edge',(.85,.95,1),.72,.19),
        ('Oxide',(.037,.055,.081),.74,.3),('Guard',(.65,.342,.095),.8,.24),
        ('Grip',(.035,.011,.01),.04,.48),('Cord',(.216,.05,.018),.1,.46),
        ('Maple',(.52,.22,.074),.045,.37)]:
        m=bpy.data.materials.new('Equipment   /   '+name);m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF');m.diffuse_color=(*c,1)
        p.inputs['Base Color'].default_value=(*c,1);p.inputs['Metallic'].default_value=metallic
        p.inputs['Roughness'].default_value=rough;mats.append(m)
    for side,slot in [('R','Right hand'),('L','Left hand')]:
        ctrl[slot]=0
        ctrl.id_properties_ui(slot).update(min=0,max=4,description='0 Empty   1 Sword   2 Baton   3 Staff   4 Bat')
        bone='Grip.'+side
        rig.pose.bones[bone].rotation_mode='QUATERNION'
        for choice,title in enumerate(('Sword','Baton','Staff','Bat'),1):
            verts=[];faces=[];ids=[]
            def loft(rings,mat,n=20,shape=None):
                b=len(verts)
                for y,x,z in rings:
                    for j in range(n):
                        u,v=shape[j] if shape else (cos(2*pi*j/n),sin(2*pi*j/n))
                        verts.append(arm.bones[bone].matrix_local@(V((x*u,y,z*v))*U))
                for k in range(len(rings)-1):
                    for j in range(n):
                        a=b+k*n+j;d=b+k*n+(j+1)%n
                        faces.append((a,a+n,d+n,d));ids.append(mat[j] if type(mat)==list else mat)
                end=b+(len(rings)-1)*n
                faces.extend([tuple(range(b,b+n)),tuple(reversed(range(end,end+n)))])
                ids.extend([0,0] if type(mat)==list else [mat,mat])
            def rod(y,h,r,mat):
                loft([(y,r*.88,r*.88),(y+.16,r,r),(y+h-.16,r,r),(y+h,r*.88,r*.88)],mat)
            if choice==1:
                cross=[(1,0),(.76,.57),(.24,1),(.13,.64),(-.13,.64),(-.24,1),(-.76,.57),(-1,0),(-.76,-.57),(-.24,-1),(-.13,-.64),(.13,-.64),(.24,-1),(.76,-.57)]
                loft([(6,2.53,.57),(12,2.55,.56),(13.5,2.19,.52),(72,1.64,.41),(81,1.17,.32),(89,.015,.015)],
                     [1,0,0,2,0,0,1]*2,len(cross),cross)
                loft([(4.8,3.2,1.42),(5.52,10,1.23),(6.3,10.51,1.15),(7,9.98,.91),(7.64,2.4,.67)],3,28)
                loft([(4.4,2.1,1.54),(6.33,3.12,1.41),(10.25,1.61,.55)],2,8)
                rod(-20.4,25.8,1.43,4)
                loft([(-23.56,.55,.58),(-22.2,2.25,2.2),(-20.2,2.24,2.19),(-18.9,1.41,1.42)],3)
            if choice==2:
                rod(-19.4,24,1.55,4);rod(4,36.5,1.55,2);rod(40.4,1.2,1.61,3)
                rod(42,9.5,1.49,2);rod(51,2,1.58,0);rod(-21,2.1,1.74,0)
            if choice==3:
                rod(-90,158,1.31,6);rod(-21,26.6,1.48,4)
                for y in [-90,62]:
                    rod(y,6,1.49,2);rod(y+.8,1.1,1.52,3);rod(y+4.3,.57,1.52,3)
            if choice==4:
                loft([(-20.8,2.7,2.7),(-19.8,2.72,2.72),(-18.9,1.34,1.34),(9,1.33,1.33),(34,2.73,2.73),(45,3.27,3.27),(62.56,3.27,3.27),(63.3,3,3),(63.7,2.4,2.4)],6)
                rod(-19,24.3,1.41,4);rod(45,1,3.32,2);rod(46.8,.55,3.33,2)
            for j in range(19):
                rod(-18.66+j*1.24,.88,1.61 if choice in (2,3) else 1.501,5 if j%4==0 else 4)
            for y in (-19,4):rod(y,1,1.69,3 if choice!=4 else 2)
            mesh=bpy.data.meshes.new(title+'.'+side)
            mesh.from_pydata(verts,[],faces);mesh.update()
            for mat in mats:mesh.materials.append(mat)
            mesh.polygons.foreach_set('material_index',np.array(ids,'i'))
            obj=bpy.data.objects.new(mesh.name,mesh);equipment.objects.link(obj)
            obj.parent=rig;obj.vertex_groups.new(name=bone).add(list(range(len(verts))),1,'REPLACE')
            obj.modifiers.new('Grip','ARMATURE').object=rig
            for path in ['hide_viewport','hide_render']:
                drive(obj,path,'gear != '+str(choice),source=ctrl,props={'gear':slot})
    sc.render.fps=30
    dofs=names+['Mantle']
    rest=[arm.bones[n].matrix_local.to_quaternion() for n in dofs]
    palette={n:[] for n in dofs}
    def signed_continuity(q,prev):
        if prev is not None and q.dot(prev)<0:q.negate()
        return q
    def pose_array(clip):
        samples=np.array(clip)
        data=np.zeros((len(clip),len(dofs),7))
        prev=[None]*len(dofs)
        for i,frame in enumerate(samples):
            rot={}
            for j,k in enumerate(dofs):
                if k=='Mantle':
                    ch=rot['hips']@rot['spine']@rot['chest']
                    f=ch@V((0,-1,0))
                    yaw=Quaternion((0,0,1),atan2(f.x,-f.y))
                    lower=Quaternion((1,0,0),radians(3.7+3.6*sin(i/8)))
                    q=ch.inverted()@yaw@lower
                    delta=V((0,0,0))
                else:
                    a=frame[j]
                    q=conversion@Euler(a[:3],'XYZ').to_quaternion()@conversion.inverted()
                    delta=to_bl@V(a[3:6])*ratio
                    rot[k]=q
                rr=rest[j]
                prev[j]=signed_continuity((rr.inverted()@q@rr).normalized(),prev[j])
                data[i,j,:4]=prev[j][:]
                data[i,j,4:]=(rr.inverted()@delta)[:]
        return data
    def smooth_curve(curve):
        for point in curve.keyframe_points:
            point.interpolation='BEZIER'
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
        curve.update()
    def action(label,data):
        a=bpy.data.actions.get(label) or bpy.data.actions.new(label)
        for curve in list(a.fcurves):a.fcurves.remove(curve)
        a.use_fake_user=True
        group_paths={}
        for j,k in enumerate(dofs):
            for nm,offset,num in [('rotation_quaternion',0,4),('location',4,3)]:
                if offset and k not in ['root','hips','chest','head','neck','spine','jaw','lipUpper','lipLower','lipCornerL','lipCornerR','browL','browR'] and np.max(abs(data[:,j,4:]))<.00001:continue
                path='pose.bones["'+k+'"].'+nm
                for axis in range(num):
                    vals=data[:,j,axis+offset]
                    frames=np.arange(len(vals))+1
                    if np.ptp(vals)<.00001:
                        vals=vals[[0,-1]];frames=frames[[0,-1]]
                    fc=a.fcurves.new(data_path=path,index=axis,action_group=k)
                    fc.keyframe_points.add(len(vals))
                    pts=np.stack([frames,vals],axis=1).astype(np.float32).ravel()
                    fc.keyframe_points.foreach_set('co',pts)
                    smooth_curve(fc)
        a.use_frame_range=True;a.frame_start=1;a.frame_end=len(data)
        return a
    def grip_tracks(a,grips):
        for side in 'LR':
            key='Grip.'+side
            inv=arm.bones[key].matrix_local.to_quaternion().inverted()
            qs=[]
            for flat in grips.get(side,[]):
                q=(inv@conversion@transform(flat).to_quaternion()).normalized()
                qs.append(signed_continuity(q,qs[-1] if qs else None))
            if not qs:qs=[Quaternion(),Quaternion()]
            for j in range(4):
                curve=a.fcurves.new('pose.bones["'+key+'"].rotation_quaternion',index=j,action_group=key)
                curve.keyframe_points.add(len(qs))
                for i,q in enumerate(qs):
                    curve.keyframe_points[i].co=(i+1,q[j])
                smooth_curve(curve)
    # Replace the kit's older takes in place so the action picker and
    # existing references both use the corrected hips and foot plants.
    for label,frames in motion['standard'].items():
        action('ME   /   '+label,pose_array(frames))
    for a in bpy.data.actions:grip_tracks(a,{})
    for label,rec in motion['clips'].items():
        a=action('Live / '+label,pose_array(rec['frames']))
        grip_tracks(a,rec['grips'])
        a['gear']=rec['gear']
        a['prop']=4 if label.split(' / ')[1] in ['batter','swing','bunt'] else 1
    reel=motion['reel']
    a=action('02   /   Sword reel',pose_array(reel['frames']))
    grip_tracks(a,reel['grips'])
    a['gear']=reel['gear']
    ctrl['Right hand']=1
    ctrl['Left hand']=int(F)
    ctrl.update_tag()
    rig.animation_data.action=a
    sc.frame_end=len(reel['frames'])
    sc.timeline_markers.clear()
    for label,index in reel['cues']:
        a.pose_markers.new(label).frame=index
        sc.timeline_markers.new(label,frame=index)
    fit_support(rig,motion,ratio,smooth_curve)
    sc.frame_set(1)


def fit_support(rig,motion,ratio,smooth_curve):
    """Keep both grip centers on the prop despite hero-specific limb lengths."""
    names=motion['bones']
    conversion=Matrix.Rotation(pi/2,3,'X')
    bones=rig.data.bones
    for side in 'LR':
        for stem in ('clavicle','arm','fore','hand'):
            name=stem+side
            bone=bones[name]
            parent=bone.parent
            span=V(motion['pivots'][names.index(name)])-V(motion['pivots'][names.index(parent.name)])
            correction=(conversion@span)*ratio-(bone.head_local-parent.head_local)
            local=bone.matrix_local.to_quaternion().inverted()@correction
            if local.length<.000001:continue
            path='pose.bones["'+name+'"].location'
            for a in bpy.data.actions:
                rec=motion['reel'] if a.name.startswith('02   /') else motion['clips'].get(a.name.removeprefix('Live / '),{})
                support=rec.get('support',[0,0])
                for j in range(3):
                    fc=a.fcurves.find(path,index=j)
                    if fc and not any(support):continue
                    if fc is None:fc=a.fcurves.new(path,index=j,action_group=name)
                    values=[(fc.evaluate(i+1) if fc.keyframe_points else 0)+v*local[j] for i,v in enumerate(support)]
                    fc.keyframe_points.clear()
                    if np.ptp(values)<.000001:values=[values[0],values[0]]
                    fc.keyframe_points.add(len(values))
                    for i,v in enumerate(values):
                        fc.keyframe_points[i].co=(i+1,v)
                    smooth_curve(fc)
