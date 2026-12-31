"""Blender 4.3. Run after forms.mjs. Units in meters. Front faces -Y in Blender."""
import bpy, bmesh, sys, json, math, random, os, gzip, base64
from math import sin,cos,pi,tau
from mathutils import Vector,Matrix
from pathlib import Path
src=Path(sys.argv[-1])
out=Path(__file__).resolve().parents[2]/'src/props/regalia'
random.seed(404)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette=dict(iron='393d44',gold='c3914e',velvet='77232a',stone='525560',gem='d74223',wood='382421',light='ffe1a2')
mats={}
for k,h in palette.items():
 m=bpy.data.materials.new(k)
 m.diffuse_color=(*[(int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)],1)
 m.metallic=.85 if k in ('iron','gold') else 0
 mats[k]=m
def pack(name,data):
 raw=json.dumps(data,separators=(',',':')).encode()
 s=base64.b64encode(gzip.compress(raw,mtime=0)).decode()
 (out/(name+'.js')).write_text('// Blender export from scripts/regalia/forge.py\nexport default '+json.dumps(s)+';\n')
def start(name,shift):
 global pieces,group
 pieces={}
 group=bpy.data.collections.new(name)
 bpy.context.scene.collection.children.link(group)
 group.instance_offset=shift
def add(b,k,at,angle=0):
 b.transform(Matrix.Translation(Vector((at[0],-at[2],at[1]))) @ Matrix.Rotation(angle,4,'Z'))
 mesh=pieces.setdefault(k,bmesh.new()) if k not in pieces else pieces[k]
 tmp=bpy.data.meshes.new('tool')
 b.to_mesh(tmp);mesh.from_mesh(tmp);b.free();bpy.data.meshes.remove(tmp)
def block(k,p,s,r=.006,a=0):
 b=bmesh.new();bmesh.ops.create_cube(b,size=1)
 b.transform(Matrix.Diagonal(Vector((s[0],s[2],s[1],1))))
 if r:bmesh.ops.bevel(b,geom=list(b.edges),offset=min(r,min(s)*.4),segments=2,affect='EDGES')
 add(b,k,p,a)
def lathe(k,p,r,h,t=None,n=16,a=0):
 b=bmesh.new();bmesh.ops.create_cone(b,cap_ends=True,cap_tris=False,segments=n,radius1=r,radius2=t if t!=None else r,depth=h)
 add(b,k,p,a)
def ball(k,p,r,n=12):
 b=bmesh.new();bmesh.ops.create_uvsphere(b,u_segments=n,v_segments=6,radius=1)
 if type(r)!=tuple:r=(r,r,r)
 b.transform(Matrix.Diagonal(Vector((r[0],r[2],r[1],1))))
 add(b,k,p)
def loop(k,pts,r,closed=True,n=7):
 b=bmesh.new();rows=[]
 for i,(x,y,z) in enumerate(pts):
  v=Vector(pts[(i+1)%len(pts) if closed else min(i+1,len(pts)-1)])-Vector(pts[i-1 if closed else max(0,i-1)])
  v=Vector((v.x,-v.z,v.y)).normalized()
  u=v.cross(Vector((0,1,0) if abs(v.y)<.9 else (0,0,1))).normalized();w=v.cross(u)
  rows.append([b.verts.new(Vector((x,-z,y))+r*(u*cos(tau*j/n)+w*sin(tau*j/n))) for j in range(n)])
 for i in range(0 if closed else 1,len(rows)):
  for j in range(n):b.faces.new([rows[i-1][j-1],rows[i-1][j],rows[i][j],rows[i][j-1]])
 for f in b.faces:f.smooth=True
 add(b,k,(0,0,0))
def finish(name):
 data={}
 for k,b in pieces.items():
  bmesh.ops.triangulate(b,faces=list(b.faces))
  b.normal_update()
  m=bpy.data.meshes.new(name+' '+k);b.to_mesh(m);b.free()
  o=bpy.data.objects.new(m.name,m);group.objects.link(o);o.location=group.instance_offset;m.materials.append(mats[k])
  p=[];n=[];tri=[];ids={}
  for f in m.polygons:
   for i in f.vertices:
    v=m.vertices[i]
    normal=v.normal if f.use_smooth else f.normal
    key=(i,*[round(q*127) for q in normal])
    if key not in ids:
     ids[key]=len(ids); x,y,z=v.co;p.extend([round(q*100000) for q in (x,z,-y)])
     x,y,z=key[1:];n.extend((x,z,-y))
    tri.append(ids[key])
  data[k]=[p,n,tri]
 pack(name,data)
def hoop(k,y,r,d,w):
 loop(k,[(r*sin(i*tau/80),y,d*cos(i*tau/80)) for i in range(80)],w)
for j,name in enumerate(['dawn','thorn','oath']):
 start(name,(.5*j,-1,1))
 count=[12,16,8][j]
 for i in range(count):
  a=tau*i/count
  def radial(t,y=0,r=.1):return (r*sin(t),y,r*1.13*cos(t))
  def point(t,y=0,r=.1):return radial(a+t*tau/count,y,r)
  b=bmesh.new();ht=[.094,.125,.064][j]*(1 if i%2==0 else .68)
  rings=[]
  for r in (.095,.101):
   row=[]
   for t,h in [(-.5,0),(.5,0),(.5,.03),(.25,.036),(0,ht),(-.25,.036),(-.5,.03)]:
    x,y,z=point(t,h,r+(h-.03)*.14);row.append(b.verts.new((x,-z,y)))
   rings.append(row)
  b.faces.new(rings[0][::-1]);b.faces.new(rings[1])
  for q in range(7): b.faces.new([rings[0][q-1],rings[0][q],rings[1][q],rings[1][q-1]])
  bmesh.ops.recalc_face_normals(b,faces=list(b.faces));add(b,'iron' if j==1 else 'gold',(0,0,0))
  loop('gold',[point(t,h,.102+(h-.03)*.14) for t,h in [(-.49,.03),(-.23,.036),(0,ht),(.23,.036),(.49,.03)]],.0016,False)
  ball('gold',point(0,ht,.1+(ht-.03)*.14),.0033)
  ball('gold',point(0,.019,.101),(.012,.015,.012))
  ball('gem',point(0,.019,.104),(.009,.012,.009),8)
  ball('gold',point(.5,.015,.101),.004)
 for y in (0,.005,.029):hoop('gold',y,.101,.114,.0023)
 finish(name)
start('throne',(0,0,0))
for y,w,d,h,k in [(.055,1.48,1.23,.11,'iron'),(.123,1.35,1.1,.03,'gold'),(.17,1.31,1.06,.07,'wood'),(.33,1.14,.92,.28,'wood'),(.465,1.23,1,.047,'gold'),(.54,.92,.82,.14,'velvet')]:
 block(k,(0,y,0),(w,h,d),.045)
for i in range(-8,9):
 x=i*.075;h=1.38+.68*(1-abs(i/8)**.7)
 block('wood',(x,.49+h/2,-.41),(.082,h,.14),.012)
 lathe('iron',(x,.49+h+.1,-.41),.056,.21,0,6)
 lathe('gold',(x,h+.49,-.41),.055,.03)
 if i%2==0:ball('gold',(x,h+.60,-.41),.024)
for side in [-1,1]:
 x=side*.53
 block('wood',(x,.78,0),(.18,.14,.98),.04)
 block('gold',(x,.72,0),(.19,.025,1))
 for z in [-.38,.36]:
  lathe('iron',(x,.51,z),.106,.66,.078,10)
  for y in [.24,.28,.65,.83]:lathe('gold',(x,y,z),.108,.027)
  ball('gold',(x,.86,z),.091)
  ball('gem',(x,.86,z+.072),.036)
 for dx in [0,.059,-.059]:
  lathe('gold',(x+dx,1.43,-.3),.021,1.34)
 for t in range(7):ball('gold',(x,.775,.45-t*.14),.015)
for x in [-.39,-.195,0,.195,.39]:
 block('velvet',(x,1.19,-.294),(.197,1.31,.13),.05)
 for j in range(6):ball('gold',(x,.68+.2*j,-.23),.014)
for r in [.20,.23,.35]:
 loop('gold',[(r*sin(tau*i/64),1.84+r*cos(tau*i/64),-.19) for i in range(64)],.011)
for i in range(24):
 a=tau*i/24
 loop('gold',[(sin(a+w)*r,1.84+cos(a+w)*r,-.18) for w,r in [(-.13,.20),(0,.45 if i%2==0 else .32),(.13,.2)]],.01,False)
ball('gold',(0,1.84,-.18),(.155,.155,.05),24);ball('gem',(0,1.84,-.13),(.085,.085,.04))
for i in range(-6,7):ball('gold',(i*.08,.327,.468),.022)
finish('throne')
# Four bays of the king's open-air high court are placed by the stage.
start('arcade',(0,5,0))
for x in [-1.8,1.8]:
 for r,h,y,k in [(.41,.26,.13,'stone'),(.355,.09,.305,'gold'),(.325,.23,.455,'stone'),(.294,.09,.61,'iron'),(.26,2.86,2.075,'stone'),(.32,.16,3.49,'stone'),(.37,.04,3.583,'gold'),(.42,.18,3.69,'stone')]:
  lathe(k,(x,y,0),r,h,n=12)
 for i in range(12):lathe('iron',(x+.25*sin(tau*i/12),2.08,.25*cos(tau*i/12)),.026,2.81,n=8)
for q in [-1,1]:
 for r in [3.18,3.31,3.44]:
  t=math.acos((r-1.8)/r)
  loop('gold' if r==3.31 else 'stone',[(q*(1.8-r+r*cos(t*i/40)),3.75+r*sin(t*i/40),.1) for i in range(41)],.025 if r==3.31 else .102,False,10)
block('stone',(0,.26,0),(3.5,.51,.34),.035)
block('stone',(0,.54,0),(3.6,.11,.42),.012)
block('gold',(0,.465,0),(3.6,.017,.35))
for i in range(15):
 x=(i-7)*.197
 for side in [-1,1]:loop('iron',[(x,.075,.178),(x+side*.089,.264,.178),(x,.438,.178)],.019,False)
finish('arcade')
start('brazier',(2,0,0))
# Wrought stand with split scroll feet and a pierced elliptical coal bowl.
def polar(a,y,r):return (r*sin(a),y,r*cos(a))
for y,r,h,t,k in [(.64,.167,.046,.209,'iron'),(.677,.207,.024,.239,'gold'),(.71,.232,.05,.276,'iron'),(.761,.276,.06,.308,'iron'),(.804,.309,.033,.326,'iron'),(.824,.32,.018,.33,'light')]:
 lathe(k,(0,y,0),r,h,t,40)
for y,r,w,k in [(.22,.209,.017,'iron'),(.24,.203,.006,'gold'),(.54,.147,.016,'iron'),(.63,.174,.01,'gold'),(.73,.272,.013,'gold'),(.788,.306,.01,'iron'),(.823,.33,.014,'iron'),(.948,.377,.022,'iron'),(.967,.379,.006,'gold')]:
 hoop(k,y,r,r,w)
for i in range(4):
 a=i*tau/4+pi/4
 path=[(.027,.333),(.021,.3),(.054,.27),(.19,.216),(.37,.173),(.52,.135),(.623,.17),(.766,.311),(.89,.367),(.977,.387),(1.008,.405),(.983,.431),(.95,.425)]
 loop('iron',[polar(a,y,r) for y,r in path],.028,False,10)
 loop('gold',[polar(a,y,r+.027) for y,r in path[1:-2]],.004,False)
 ball('iron',polar(a,.025,.319),(.054,.024,.054))
 ball('gold',polar(a,.951,.407),.015)
 for q in [-1,1]:
  loop('iron',[polar(a+t*q,y,r) for t,y,r in [(0,.198,.211),(.16,.289,.195),(.48,.389,.184),(.703,.523,.166),(.785,.627,.158)]],.011,False)
  loop('gold',[polar(a+q*(.47+.205*cos(t)),.46+.043*sin(t),.16) for t in [tau*j/24 for j in range(25)]],.005)
for i in range(24):
 a=i*tau/24
 loop('iron',[polar(a+t,y,r) for t,y,r in [(0,.724,.275),(.022,.822,.334),(.118,.95,.377)]],.012,False)
 ball('gold',polar(a+.118,.951,.397),.009,8)
 if i%3==0:
  loop('iron',[polar(a+t,y,r) for t,y,r in [(-.064,.949,.379),(.012,1.056,.397),(.064,.949,.379)]],.009,False)
for i in range(102):
 a=i*2.399963;r=.307*math.sqrt(i/102)
 y=.857+.06*(1-r/.32)+random.uniform(-.026,.015)
 ball('iron' if i%3 else 'light',polar(a,y,r),(.048,.041,.049),7)
for i in range(7):
 a=tau*i/7
 block('iron',polar(a,.915,.163),(.222,.046,.064),.018,a+.31)
finish('brazier')

# Keep every seam welded in motion by retaining the source vertex ID.
for figure in ['male','female']:
 start(figure,(-2 if figure=='male' else -3,0,0))
 d=json.loads((src/(figure+'.json')).read_text())
 P,N,I=d['p'],d['n'],d['i']
 verts=[];elev=[];types=[];faces=[];groups=[[] for _ in range(5)]
 male=figure=='male'
 for i in range(0,len(P),3):
  x,y,z=P[i:i+3];nx,ny,nz=N[i:i+3]
  X=abs(x);Y=y if male else y*1.087
  Z=z if male else z-.016
  arm=X>(.21 if male else .194) and Y>.7
  # Recessed mail at bends. Fluted plate along the ribs. Scalloped lames at the shoulder, belt and hip.
  k=0;h=.002
  if arm:
   t=Y-.36*(X-.22)
   if t>1.323:
    w=(t-1.32)% .074
    h=.016+.031*min(1,max(0,(t-1.32)*10))+.010*(1-w/.074)
    k=2 if w<.013 else 1
   elif 1.0<t<1.161:
    k=2 if t<1.019 or t>1.146 else 1;h=.01
   elif t<1:k=3;h=.001
  elif Y>1.537+.38*X:
   k=4;h=.01+.006*sin(Y*190+X*15)
  elif Y>1.264-.5*X:
   k=1; h=.018+.018*max(0,nz)*(max(0,1-12*X)**2)+.003*cos(X*157+Y*10)
   if Y>1.516+.38*X or Y<1.282-.5*X:k=2
  elif Y>1.128:
   w=(Y+.23*X)% .051
   k=1 if w>.011 else 2;h=.011+.006*(1-w/.051)
  elif Y>1.043:
   k=3;h=.013
   if Y>1.112 or Y<1.055 or (X<.048 and nz>.6):k=2;h=.017
  elif Y>.808:
   if abs(x)<.073 and nz>.23:k=4;h=.012
   else:
    w=(Y+.055*cos(21*x))% .078
    k=2 if w<.012 else 1;h=.012+.009*(1-w/.078)
  elif Y>.655:k=3;h=.003
  elif Y>.19 and nz>-.25:
   k=2 if abs(Y-.506)<.016 or abs(Y-.623)<.009 or Y<.216 else 1;h=.009+.006*max(0,nz)
  elif Y<.35:k=3
  verts.append((x+nx*h,-z-nz*h,y+ny*h));types.append(k);elev.append(round(h*100000))
 for j in range(0,len(I),3):
  f=I[j:j+3];faces.append(f);ks=[types[i] for i in f];k=max(ks,key=ks.count);groups[k]+=f
 m=bpy.data.meshes.new('Lamellar '+figure);m.from_pydata(verts,[],faces);m.update()
 for k in ['iron','stone','gold','wood','velvet']:m.materials.append(mats[k])
 for f in m.polygons:
  ks=[types[i] for i in f.vertices];f.material_index=max(ks,key=ks.count);f.use_smooth=True
 o=bpy.data.objects.new(m.name,m);group.objects.link(o);o.location=group.instance_offset
 uvs=m.uv_layers.new(name='Harness')
 for li,lp in enumerate(m.loops):
  v=lp.vertex_index;uvs.data[li].uv=d['uv'][2*v:2*v+2]
 pack(figure,[elev,groups])
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name('Regalia.blend')),compress=True)
