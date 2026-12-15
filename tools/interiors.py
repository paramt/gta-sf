"""Build six walkable neighborhoods' interiors for Bayline.

blender --background --factory-startup --python tools/interiors.py

This file uses the flat-shaded geometry helpers from architecture.py. All mesh
coordinates are authored in Blender metres, with Z up and the room's entry at
negative Y. Every room stores its floor plan, fixtures, occupants, activity
locations and lighting as glTF extras so its gameplay and art stay in sync.
"""
import sys
import json
import base64
from pathlib import Path
from math import cos, sin, radians, pi, sqrt, tau
from random import Random
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode=True
from architecture import Geometry, Plane, tint, mix, disc, label, FONT, ROOT, STONE

OUT=ROOT / 'public' / 'models' / 'interiors.glb'
FONT.update({
    'D':'000404343443434141303000', 'J':'0444404400400001',
    'W':'0400002222404044', 'Q':'00040444444040002240',
    '0':'0004044444404000', '1':'20241024', '2':'04444442420202000040',
    '3':'0444444000400242', '4':'040202424440',
    '5':'44040402024242404000','6':'44040400004040424202',
    '7':'04444410', '8':'00040444444040000242', '9':'4202020404444440',
    '+':'02422024','-':'0242','/':'0044'
})
INK='191722'
BLACK='0b101b'
STEEL='686776'
CHROME='c0d9e0'
GOLD='e9983b'
SUN='ffcc69'
RED='cc3e29'
WHITE='f9e9cf'
WOOD='a56b41'
DARKWOOD='5a3129'
LEAF='408344'
BLUE='1a6bac'
CYAN='41f9f6'
PINK='ff438d'
VIOLET='8057f4'
R=Random(61073)


def lightmap(opaque):
    """Bake short-range diffuse occlusion per corner, including contact shadows."""
    tree=BVHTree.FromPolygons(opaque.verts,opaque.faces)
    rings=[]
    for i in range(16):
        z=2*(i+.5)/16-1
        t=2.399963*i
        r=sqrt(1-z*z)
        rings.append(Vector((r*cos(t),r*sin(t),z)))
    cache={}
    offset=0
    for face in opaque.faces:
        a,b,c=(Vector(opaque.verts[j]) for j in face[:3])
        normal=(b-a).cross(c-a).normalized()
        dirs=[d for d in rings if d.dot(normal)>.11]
        for index in face:
            p=Vector(opaque.verts[index])
            key=tuple(round(v,3) for v in (*p,*normal))
            if key not in cache:
                origin=p+normal*.025
                hits=0
                for d in dirs:
                    depth=tree.ray_cast(origin,d,1.4)[3]
                    if depth is not None:hits+=1/(1+1.75*depth)
                cache[key]=1-.53*hits/max(1,len(dirs))
            opaque.colors[offset]=tint(opaque.colors[offset],cache[key])
            offset+=1
    return tree


def floor_ambient(tree,w,d):
    """Compact contact shadow field. Include small feet, bench legs and rails."""
    n=144
    samples=[Vector((cos(i*2.4),sin(i*2.4),.33+i%4*.41)).normalized() for i in range(14)]
    data=bytearray()
    for j in range(n):
        for i in range(n):
            point=Vector((w*((i+.5)/n-.5),d*(.5-(j+.5)/n),.045))
            blocked=0
            for direction in samples:
                distance=tree.ray_cast(point,direction,1.62)[3]
                if distance is not None:blocked+=1/(1+1.28*distance)
            data.append(int(255*(1-.9*blocked/len(samples))))
    return base64.b64encode(data).decode('ascii')


def bevel_normals(mesh):
    """Blend adjacent planes on rolled edges, leaving room corners sharp."""
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.000001)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    assert not mesh.validate(),mesh.name
    by_position={}
    for face in mesh.polygons:
        normal=face.normal.copy()
        face.use_smooth=True
        for j in face.loop_indices:
            position=mesh.vertices[mesh.loops[j].vertex_index].co
            key=tuple(round(x,5) for x in position)
            by_position.setdefault(key,[]).append((normal,j))
    normals=[None]*len(mesh.loops)
    for group in by_position.values():
        for normal,j in group:
            normals[j]=sum((n for n,_ in group if normal.dot(n)>.54),Vector()).normalized()
    mesh.normals_split_custom_set(normals)


class Room:
    def __init__(self,name,w=16,d=18,h=5,wall='dfb486',trim=WOOD,top='ebe2ce',
                 floor='wood',mood='fff7d5',light=1.16,skirt=True):
        self.name=name
        self.w,self.d,self.h=w,d,h
        self.layout=dict(w=w,d=d,h=h,walls=[],guests=[],lights=[],fixtures=[],zones=[],mood=mood,light=light)
        self.solid=Plane(Geometry(name))
        self.glow=Plane(Geometry(name+'Lights'))
        self.far=Plane(Geometry(name+'Backdrop'))
        self.entry=self.solid.sub(0,-d/2,-1,0)
        self.back=self.solid.sub(0,d/2)
        self.left=self.solid.sub(-w/2,0,0,1)
        self.right=self.solid.sub(w/2,0,0,-1)
        p=self.solid
        p.slab(0,-d/2,h,w,d,top,True)
        for face,width in ((self.entry,w),(self.back,w),(self.left,d),(self.right,d)):
            if (name=='penthouse' and face!=self.entry) or (name=='diner' and face==self.left): continue
            for i in range(8):
                face.panel(width*(i-3.5)/8,0,0,width/8,h,tint(wall,.67),wall)
            face.box(0,-.08,h-.18,width,.09,.18,trim)
            if skirt:
                face.panel(0,-.014,0,width,1.08,trim,tint(trim,1.26))
                face.box(0,-.068,1.08,width,.075,.06,tint(trim,1.4))
            face.box(0,-.055,0,width,.06,.16,tint(trim,.57))
        if floor=='wood':
            p.slab(0,-d/2,-.018,w,d,DARKWOOD)
            for i in range(w*3):
                y=-d/2
                while y<d/2-.004:
                    length=min(R.uniform(2.38,3.93),d/2-y)
                    p.slab(i/3-w/2+1/6,y,0,.33,length-.004,tint(WOOD,R.uniform(.71,1.05)))
                    y+=length
        else:
            for i in range(w*2):
                for j in range(d*2):
                    c=floor
                    if c=='check':c=WHITE if (i+j)%2 else '2d363c'
                    p.slab(i*.5+.25-w/2,j*.5-d/2,0,.5,.5,tint(c,R.uniform(.95,1.035)))
        door=self.entry
        door.box(0,-.14,0,2.53,.17,2.87,INK)
        for x in (-.56,.56):
            door.panel(x,-.17,.07,1.08,2.61,STEEL,BLACK)
            door.panel(x,-.21,1.24,.87,1.29,'3a495b','1e2d40')
            door.box(x,-.28,1.03,.89,.11,.06,CHROME)
        door.box(0,-.25,2.99,1.14,.28,.39,'155c4b')
        label(self.lit(door),'EXIT',0,-.29,3.08,.22,'a7ffd6')
        self.zone('exit',0,-d/2+.55,1.75)
        self.spot(0,-d/2+1,2.93,'ffca98',4,6)

    def lit(self,p):
        return Plane(self.glow.g,p.ox,p.oy,p.dx,p.dy)

    def box(self,x,y,w,d,h):
        self.layout['walls'].append([x,-y,w,d,h])

    def zone(self,kind,x,y,r=2,*meta):
        self.layout['zones'].append([kind,x,-y,r,*meta])

    def display(self,p,x,y,z,w,h):
        screen=Plane(Geometry(self.name+'Display'),p.ox,p.oy,p.dx,p.dy)
        screen.panel(x,y,z,w,h,WHITE)
        screen.g.finish()

    def spot(self,x,y,z,color,intensity,radius):
        self.layout['lights'].append([x,z,-y,color,intensity,radius])

    def guest(self,id,x,y,yaw,role='chat',floor=0):
        self.layout['guests'].append([id,x,-y,radians(yaw),role,floor])
        self.box(x,y,.45,.45,1.8)

    def fin(self):
        bvh=lightmap(self.solid.g)
        self.layout['ambient']=floor_ambient(bvh,self.w,self.d)
        obj=self.solid.g.finish()
        bevel_normals(obj.data)
        obj['layout']=json.dumps(self.layout,separators=(',',':'))
        self.glow.g.finish()
        if self.far.g.verts:self.far.g.finish()


def sign(room,p,title,x,z,w,h,color=SUN,bg=BLACK,border=True):
    p.box(x,-.125,z,w,.13,h,bg)
    glow=room.lit(p)
    if border:
        for k in (.06,h-.1):glow.panel(x,-.16,z+k,w-.14,.037,color)
    size=min((w-.46)/max(1,len(title)*1.2),h*.64)
    label(glow,title,x,-.18,z+(h-size)*.5,size,color)


def tube(p,a,b,r,c,n=8,r2=None):
    """Tapered prism between two points in the local frame."""
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    ring=[u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
    for i in range(n):
        j=(i+1)%n
        p.poly([a+ring[i]*r,a+ring[j]*r,b+ring[j]*(r2 or r),b+ring[i]*(r2 or r)],c)
    p.poly([b+t*(r2 or r) for t in ring],c)
    p.poly([a+t*r for t in reversed(ring)],c)


def revolve(p,x,y,z,rows,n=18,cap=True):
    """Turn a radial profile into a shaded metal, glass or ceramic object."""
    for (a,r,c),(b,s,_) in zip(rows,rows[1:]):
        for j in range(n):
            t,u=j*tau/n,(j+1)*tau/n
            color=tint(c,.89+.09*cos(2*t)+.045*cos(6*t)) if c==CHROME else c
            p.poly([(x+r*cos(t),y+r*sin(t),z+a),(x+r*cos(u),y+r*sin(u),z+a),
                    (x+s*cos(u),y+s*sin(u),z+b),(x+s*cos(t),y+s*sin(t),z+b)],color)
    a,r,c=rows[-1]
    if cap:p.poly([(x+r*cos(j*tau/n),y+r*sin(j*tau/n),z+a) for j in range(n)],c)


def cushion(p,x,y,z,w,d,h,c,r=.06):
    """Molded vinyl over a padded core, with rolled corners and piped seams."""
    r=min(r,.43*h,.43*d,.27*w)
    def section(t):
        rr=r-t
        points=[]
        for i,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for j in range(4):
                a=(i+j/3)*pi/2
                points.append((x+u*(w/2-r)+rr*cos(a),y+v*(d/2-r)+rr*sin(a)))
        return points
    rows=[(0,.91,.54),(.3*r,.29,.64),(r,0,.79),(h-r,0,.95),
          (h-.42*r,.16,1),(h-.13*r,.46,1.09),(h,.95,1.06)]
    for (a,t,f),(b,u,g) in zip(rows,rows[1:]):
        lo,hi=section(r*t),section(r*u)
        for j in range(len(lo)):
            p.poly([(*lo[j-1],z+a),(*lo[j],z+a),(*hi[j],z+b),(*hi[j-1],z+b)],tint(c,f),tint(c,g))
    p.poly([(*v,z+h) for v in section(r*.95)],tint(c,1.06))
    p.poly([(*v,z) for v in section(r*.92)[::-1]],tint(c,.54))


def pot(room,x,y,size=1,c=WHITE):
    p=room.solid.sub(x,y)
    d=Random(12+int(99*x))
    h=.48*size
    revolve(p,0,0,0,[(0,.196,c),(.037,.215,tint(c,.8)),(.056,.225,c),
             (h-.06,.27,c),(h-.039,.29,c),(h,.291,c),(h+.016,.279,tint(c,.85)),
             (h+.017,.245,DARKWOOD)],20)
    for i in range(14):
        a=i*tau/14+d.uniform(-.24,.24)
        q=p.sub(0,0,cos(a),sin(a))
        reach=d.uniform(.29,.7)*size
        width=d.uniform(.056,.117)*size
        height=d.uniform(.39,1.42)*size
        col=tint(LEAF,d.uniform(.49,1.25))
        droop=d.uniform(.31,.67)*reach
        def point(t,s):
            r=reach*(.25*t+.75*t*t)
            breadth=width*sin(t*pi)**.68
            return (r,s*breadth,h+height*(1-(1-t)**2)-droop*t**4-abs(s)*breadth*.36)
        for k in range(6):
            t,u=k/6,(k+1)/6
            for side in (-1,1):
                quad=[point(t,0),point(u,0),point(u,side),point(t,side)][::side]
                leaf=mix(tint(col,.73 if side>0 else .87),tint(col,1.19),u)
                q.poly(quad,leaf)
                q.poly(quad[::-1],tint(leaf,.69))
    room.box(x,y,.55*size,.55*size,1.28*size)


def pendant(room,x,y,z,c=RED,bulb='ffedb8',large=1):
    p=room.solid
    p.round(x,y,z+.31,.012,room.h-z-.31,9,BLACK)
    p.round(x,y,room.h-.052,.104,.051,14,CHROME)
    revolve(p,x,y,z,[(0,.343*large,CHROME),(.014,.347*large,c),(.04,.332*large,c),
               (.183,.264*large,c),(.264,.188*large,c),(.298,.123,c),(.303,.073,CHROME),
               (.374,.071,STEEL),(.39,.049,BLACK),(.411,.036,BLACK)],20)
    tube(room.glow,(x,y,z-.014),(x,y,z+.006),.321*large,bulb,20,.329*large)
    room.layout['fixtures'].append([x,z-.08,-y,bulb,.86])


def condiments(p,x,y,h):
    p.box(x,y-.12,h,.314,.253,.031,CHROME)
    for i,color in enumerate(('aa2424','edaa26')):
        u=x-.068+i*.136
        revolve(p,u,y+.038,h+.027,[(0,.05,color),(.161,.051,color),(.19,.036,color),
                (.193,.035,WHITE),(.211,.036,WHITE),(.212,.017,color),(.26,.006,color)],10)
    for s,c in [(-1,'eadfc8'),(1,'5a493d')]:
        u=x+.038*s
        revolve(p,u,y-.065,h+.031,[(0,.031,c),(.068,.031,c),(.08,.026,CHROME),
                      (.102,.028,CHROME),(.109,.019,CHROME)],9)
    p.box(x+.084,y-.098,h+.024,.046,.067,.092,CHROME)
    p.box(x+.084,y-.093,h+.117,.041,.051,.029,WHITE)


def tableware(p,x,y,z):
    p.slab(x,y-.134,z,.127,.261,'f3ebcf')
    for i in (-1,1):
        u=x+i*.023
        p.box(u,y-.117,z+.004,.013,.154,.007,CHROME)
        p.box(u,y+.032,z+.004,.02,.031,.008,CHROME)
        for j in (-1,0,1):p.box(u+j*.008,y+.059,z+.004,.004,.044,.007,CHROME)


def stool(p,x,y,c):
    revolve(p,x,y,.01,[(0,.286,BLACK),(.026,.292,STEEL),(.048,.259,CHROME),
             (.069,.118,CHROME),(.104,.076,STEEL),(.129,.065,CHROME),(.652,.065,CHROME),
             (.674,.159,STEEL),(.68,.286,CHROME),(.723,.302,CHROME),(.731,.308,c),
             (.836,.307,c),(.864,.287,tint(c,1.11)),(.883,.231,tint(c,1.13))],20)
    for side in (-1,1):
        tube(p,(x+.043*side,y,.29),(x+.223*side,y,.29),.011,STEEL)
    revolve(p,x,y,.281,[(0,.224,STEEL),(.01,.236,CHROME),(.026,.224,CHROME),
             (.01,.213,STEEL),(0,.224,BLACK)],18,False)


def mirror_ball(room):
    p=room.solid
    x,y,z=0,-.2,4.41
    p.round(x,y,z,.019,1.17,8,CHROME)
    faceted=Plane(Geometry('clubBall'))
    rnd=Random(1058)
    for k in range(14):
        v=(k/14-.5)*pi
        for j in range(28):
            a=j*tau/28
            def pos(u,t):
                f=a+u*tau/28
                b=v+t*pi/14
                return (.471*cos(f)*cos(b),.471*sin(f)*cos(b),.471*sin(b))
            color=rnd.choice(['c1e9f7','8fc1de','453148','323454','827882','eac5eb','636378'])
            faceted.poly([pos(.02,.02),pos(.98,.02),pos(.98,.98),pos(.02,.98)],color)
    obj=faceted.g.finish()
    obj.location=(x,y,z)


def tire(p,x,y,z):
    # Rolled shoulders, inset sidewalls, steel rim and raised lugs.
    revolve(p,x,y,z,[(0,.46,INK),(.035,.526,BLACK),(.089,.536,INK),(.104,.536,BLACK),
             (.176,.536,INK),(.191,.536,BLACK),(.249,.534,INK),(.266,.508,BLACK),
             (.271,.437,INK),(.275,.409,BLACK),(.266,.316,STEEL),(.271,.293,CHROME),
             (.256,.277,INK),(.245,.23,STEEL),(.246,.116,BLACK)],21)
    for j in range(5):
        t=tau*j/5
        p.round(x+.081*cos(t),y+.081*sin(t),z+.247,.028,.024,6,CHROME)


def artwork(room,face,x,z,w,h,idx):
    """Original screen-print compositions with stacked ink layers."""
    p=face.sub(x,0)
    p.box(0,-.095,z,w,.13,h,DARKWOOD)
    p.panel(0,-.115,z+.04,w-.085,h-.08,WHITE)
    w-=.42
    h-=.42
    z+=.21
    palette=[
        ('d03523','fb8f37','ffdf8e','253553','527588'),
        ('1e4f75','7bc9bc','ffc659','e84239','6c1536'),
        ('9b454d','e6a991','fff2de','334134','707a42'),
        ('5e32a6','fb9dbc','affeec','292e57','4643ab'),
        ('26afc8','f8d698','ff622e','135372','207a99'),
        ('131935','1a4583','ffb056','ec4241','37235b'),
    ][idx%6]
    sky,fog,sun,ink,sea=palette
    p.panel(0,-.14,z,w,h,fog,sky)
    disc(p,-w*.12,-.155,z+h*.665,min(w,h)*.23,sun,40)
    if idx%3==0:
        # Bridge silhouette and reflected cable lines.
        p.panel(0,-.17,z,w,h*.33,ink,sea)
        for i in (-1,1):
            tx=w*i*.22
            p.panel(tx,-.19,z+h*.27,w*.045,h*.49,ink)
            p.panel(tx,-.21,z+h*.25,w*.08,h*.074,ink)
        p.panel(0,-.22,z+h*.4,w,h*.043,ink)
        def point(t):return w*t,z+h*(.47+.285*(1-abs(abs(t)-.22)*4)**2)
        for i in range(20):
            a,b=point(i/20-.5),point((i+1)/20-.5)
            p.stroke(*a,*b,-.24,.025*w,ink)
            p.stroke(a[0]+.01,z+h*.44,a[0]+.01,a[1],-.241,.005*w,ink)
        for i in range(24):
            p.panel(R.uniform(-.34,.34)*w,-.21,z+R.uniform(.07,.21)*h,w*R.uniform(.07,.23),.013,fog)
    elif idx%3==1:
        for n in range(3):
            col=ink if n==2 else mix(fog,sea,.42+n*.4)
            points=[(-w*.5,z+h*(.39-.06*n)),(-w*.16,z+h*(.48-.11*n)),
                    (w*.17,z+h*(.37-.06*n)),(w*.5,z+h*(.65-.17*n))]
            for a,b in zip(points,points[1:]):
                y=-.18-.03*n
                p.poly([(a[0],y,z),(b[0],y,z),(b[0],y,b[1]),(a[0],y,a[1])],col)
        for j in range(12):
            a,b=R.uniform(-.4,.4)*w,z+R.uniform(.09,.33)*h
            p.panel(a,-.28,b,.023,h*.21,ink)
            disc(p,a,-.29,b+h*.21,w*.041,ink,9)
    else:
        p.panel(0,-.18,z,w,h*.22,ink)
        for j in range(18):
            x=w*((j+.5)/18-.5)
            height=h*R.uniform(.13,.38)
            c=mix(ink,sea,R.random())
            p.panel(x,-.2,z+h*.22,w/18,height,c)
            for k in range(3):
                p.panel(x,-.22,z+h*.22+height*(k+1)*.21,w*.033,.023,sun)
        p.poly([(w*.03,-.23,z+h*.17),(w*.26,-.23,z+h*.17),(w*.14,-.23,z+h*.84)],ink)
        p.panel(0,-.25,z+h*.09,w,.014,sun)


def coast_view(room,side=False):
    """Multi-plane sky, skyline, bridge and open water beyond actual windows."""
    panes=Plane(Geometry(room.name+'Glass'))
    panes.sub(-room.w/2-.65,0,0,1).panel(0,0,-.21,room.d+1.33,room.h+.54,WHITE)
    if not side:
        panes.sub(room.w/2+.65,0,0,-1).panel(0,0,-.21,room.d+1.33,room.h+.54,WHITE)
        panes.panel(0,room.d/2+.65,-.21,room.w+1.33,room.h+.54,WHITE)
    panes.g.finish()
    p=room.far.sub(-2,0,0,1) if side else room.far
    p.slab(0,-60,-9,210,192,'4088ab')
    hills=[R.uniform(-.8,1.68)+.92*sin(k*.26) for k in range(92)]
    for i in range(90):
        x=(i-45)*2.1
        p.poly([(x,86,-9),(x+2.1,86,-9),(x+2.1,86,hills[i+1]),(x,86,hills[i])],'485482','c39b9e')
    # Terraced waterfront, warehouses, piers and low rooftops. Keep a clear
    # shipping lane between the piers and the island landmarks.
    local=Random(971)
    p.box(0,-20,-9.2,108,44,.86,'6d5d6c','86747c',faces='flrtk')
    for s in (-1,1):
        p.box(s*35,23,-9.2,24,40,.86,'685665','84757d',faces='flrtk')
    for i in range(-7,8):
        x=i*3.31
        p.box(x,23,-9.1,1.12,local.uniform(2,5),.97,'806658','bb8f78',faces='flrtk')
        for j in range(3):
            p.slab(x,23+j*.7,-8.105,1.03,.044,STONE)
    for j in range(73):
        x=(j%24-11.5)*3.86
        y=local.uniform(28,54) if abs(x)>24 else 13+(j//24)*3.71
        h=local.uniform(2.43,6.27)+max(0,(abs(x)-9)*.34)
        c=local.choice(['bb7c6b','656083','ac7c6a','676075','cfaa8d'])
        p.box(x,y,-8.42,3.14,2.95,h,tint(c,.71),c,faces='flrtk')
        top=h-8.42
        p.box(x,y-.06,top,3.31,3.06,.13,'494355',faces='flrtk')
        p.box(x+.41,y+.64,top+.14,.93,1.09,.39,tint(c,.87),faces='flrtk')
        for n in range(int(h)-1):
            for dx in (-1,0,1):
                p.panel(x+dx*.84,y-.042,n-7.78,.52,.46,SUN if local.random()<.13 else mix(c,BLACK,.58))
    for x,y,width,depth in ((-18,39,3.67,2.47),(14,52,9.43,3.47)):
        p.ring([(x+width*cos(i*tau/16),y+depth*sin(i*tau/16)) for i in range(16)],
               -9.04,1.13,'735657','987664',True)
    # The game reuses the main city's Golden Gate mesh beyond these foothills.
    for sign in (-1,1):
        ridge=[R.uniform(.32,1.53)+1.41*cos(k*.4) for k in range(28)]
        for i in range(27):
            x=sign*(29+i*2.3)
            n=x+sign*2.3
            p.poly([(x,62,-9),(n,62,-9),(n,62,ridge[i+1]),(x,62,ridge[i])][::sign],'544e72','bd8087')
    for s in (-1,1):
        for i in range(13):
            y=i*5-20
            h=R.uniform(5,18)
            p.box(s*R.uniform(32,38),y,-9,4,4,h,'38375b','85637d')
    # The outer towers need lit windows facing the room as well as the water.
    for s in (-1,1):
        for i in range(11):
            y=i*4.7-16
            x=s*local.uniform(24,29)
            high=local.uniform(4.9,12.7)
            p.box(x,y,-8.3,3.61,3.9,high,'585568',local.choice(['908886','ac9183','758999']))
            p.box(x,y-.06,-8.32+high,3.74,4.05,.172,'75665c')
            p.box(x+.42,y+.3,-8.16+high,1.28,1.51,.54,'615f6b')
            wall=p.sub(x-s*1.82,y+1.98,0,-s)
            for j in range(int(high)-1):
                q=-7.83+j
                wall.panel(0,-.024,q,3.38,.56,'36495b','526575')
                for k in (-1.06,0,1.06):
                    wall.panel(k,-.033,q,.049,.56,'949699')
                    if local.random()<.17:wall.panel(k+.51,-.029,q,.89,.52,'dba164')


def stripe_windows(room,face,width,bottom=.24):
    h=room.h
    face.box(0,-.2,0,width,.23,bottom,STEEL)
    face.box(0,-.2,h-.34,width,.23,.34,INK)
    count=round(width/2.6)
    for j in range(count+1):
        x=width*(j/count-.5)
        face.box(x,-.15,bottom,.088,.16,h-bottom-.3,INK)
    face.box(0,-.12,h-1.03,width,.14,.092,INK)


def drink(p,x,y,z,c=RED):
    revolve(p,x,y,z,[(0,.046,c),(.018,.048,c),(.06,.053,WHITE),(.075,.055,c),
            (.16,.065,WHITE),(.172,.069,CHROME),(.185,.068,WHITE),(.192,.041,WHITE)],12)
    tube(p,(x,y,z+.18),(x+.021,y,z+.284),.006,RED,7)
    tube(p,(x+.021,y,z+.278),(x+.055,y,z+.316),.006,RED,7)


def sofa(room,x,y,w,c=RED,direction=1):
    p=room.solid.sub(x,y,direction,0)
    p.box(0,-.47,.1,w,.94,.26,tint(c,.69))
    cushion(p,0,.369,.28,w,.24,.68,tint(c,.82))
    count=round(w/.74)
    for i in range(count):
        q=w/count
        x0=(i+.5-count*.5)*q
        cushion(p,x0,-.101,.353,q-.016,.72,.161,c,.047)
        cushion(p,x0,.22,.47,q-.016,.179,.51,c)
        tube(p,(x0-q*.43,-.464,.455),(x0+q*.43,-.464,.455),.006,tint(c,1.28),6)
        for k in (-1,1):
            disc(p,x0+k*.141,.127,.76,.027,tint(c,.62),9)
            disc(p,x0+k*.141,.123,.76,.019,tint(c,1.13),9)
    for k in (-1,1):
        cushion(p,k*(w*.5-.1),.025,.084,.2,.91,.61,c)
        for v in (-.33,.33):p.round(k*(w*.5-.15),v,.011,.059,.112,9,CHROME)
    room.box(x,y,w,.95,.99)


def low_table(room,x,y,w=1.92,d=.9,c=DARKWOOD,h=.51):
    p=room.solid
    for k in (-1,1):
        for j in (-1,1):
            p.box(x+k*(w*.5-.11),y+j*(d*.5-.15),.012,.096,.096,h,INK)
    cushion(p,x,y,h-.082,w,d,.082,c,.021)
    if c==WHITE:cushion(p,x,y,h-.068,w+.012,d+.012,.037,CHROME,.012)
    room.box(x,y,w,d,h)


def rug(p,x,y,w,d,c,trim):
    for s,col,z in [(0,c,.006),(.14,trim,.011),(.19,c,.016),(.31,trim,.021),(.33,c,.026)]:
        p.slab(x,y-d/2+s,z,w-s*2,d-s*2,col)


def diner():
    room=Room('diner',14,16,4.6,'ffdfb7','269488','fff5d5','check',light=1.17)
    p=room.solid
    g=room.glow
    stripe_windows(room,room.left,16,.9)
    coast_view(room,True)
    # Ribbed counter, marble edge and neon rail.
    p.box(1,3.8,0,8.8,1.12,1,'066a67','28a497')
    p.box(1,3.7,.99,9,1.31,.13,CHROME)
    p.slab(1,3.7,1.125,9,1.31,'faf1d3')
    for i in range(45):
        p.panel(-3.34+i*.194,3.776,.07,.033,.86,'095b5b')
    for h in (.13,.21,.86):g.panel(1,3.753,h,8.79,.034,'fff1b4')
    room.box(1,4.35,9,1.31,1.12)
    room.box(1,6.58,9,3.35,2)
    p.box(.5,7.12,0,10,.83,1.02,STEEL,CHROME)
    p.box(.5,7.01,.99,10.25,.94,.11,INK)
    sign(room,room.back,'SUNDIAL',.3,2.56,7.51,1.61,'ffbc62','912732')
    for k in (-1,1):
        for n in range(3):g.panel(.3+k*4.9,7.81,3.1+n*.23,1.77-.29*n,.064,'ffc666')
    for j in range(7):
        x=j*1.23-2.69
        stool(p,x,3.02,RED)
        room.box(x,3.02,.55,.55,.9)
        if j%2==0:drink(p,x,4.05,1.13)
    p.box(.6,4.32,1.13,.72,.43,.14,'324044')
    p.box(.6,4.52,1.26,1.12,.13,.78,INK)
    room.display(p,.6,4.489,1.31,1.02,.68)
    for k in (-1,1):
        face=room.back.sub(2.35*k,0)
        sign(room,face,'COFFEE    4' if k<0 else 'PIE     6',0,1.61,3.49,.74,WHITE,'284944')
        for n in range(8):
            x=k*(1.3+n*.27)
            p.round(x,7.35,1.095,.083,.23,9,R.choice((RED,WHITE,CHROME,GOLD)))
    p.box(4.46,6.9,1.12,1.38,.76,1.1,CHROME)
    p.panel(4.46,6.87,1.27,1.19,.64,INK)
    for n in range(3):
        p.round(4.04+n*.41,6.82,1.14,.135,.26,10,RED)
        p.round(4.04+n*.41,6.82,1.61,.06,.24,8,CHROME)
    # Upholstered booths with ketchup, pie and shakes.
    for j,y in enumerate((-5,-1,3)):
        for k in (-1,1):
            sofa(room,-5.64,y+k*1.13,2.32,'c63837',k)
        low_table(room,-5.64,y,2.06,.94,WHITE,.79)
        for n in (-1,1):
            p.round(-5.36,y+.23*n,.795,.19,.021,12,CHROME)
            p.round(-5.36,y+.23*n,.816,.147,.081,9,'c27338')
            drink(p,-5.85,y+.2*n,.795)
        condiments(p,-6.27,y,.794)
        tableware(p,-5.04,y,.794)
        pendant(room,-5.67,y,2.41,'19807e')
    for y in (-4.8,-1.96,.83):
        low_table(room,5.36,y,2,.88,WHITE,.81)
        sofa(room,5.36,y-.95,2.12,'1c8a83',-1)
        drink(p,5.13,y,.81,'118695')
        condiments(p,5.93,y,.814)
        tableware(p,4.88,y,.814)
        artwork(room,room.right,-y,1.49,2.09,1.77,int(abs(y)))
        pendant(room,5.36,y,2.56,RED)
    for x in (-2.18,1.03,4.22):
        pendant(room,x,4.03,2.57,RED)
        room.spot(x,3.92,2.38,'ffb762',4.7,4.8)
    room.zone('coffee',.6,2.67,2.29)
    room.zone('jukebox',2.64,-5.6,1.74)
    sign(room,room.entry,'MUSIC',-2.81,2.42,1.72,.54,PINK)
    p.box(2.77,-7.73,.05,1.09,.81,1.72,DARKWOOD)
    front=room.entry.sub(-2.77,0)
    disc(front,0,-1.1,1.68,.54,GOLD,18)
    front.panel(0,-1.12,.16,.96,1.6,'602939')
    for r,c in ((.5,PINK),(.41,CYAN),(.32,BLACK),(.12,RED)):
        disc(room.lit(front),0,-1.18+r*.05,1.67,r,c,24)
    for j in range(8):room.lit(front).panel(-.31+j*.09,-1.2,.34,.035,.63,SUN)
    room.box(2.77,-7.3,1.12,.92,2.24)
    room.guest(5,-.77,5.47,0,'serve')
    room.guest(2,-2.58,2.26,180,'idle')
    room.guest(3,4.56,1.86,-80)
    room.guest(4,-3.79,-1.13,85)
    room.guest(6,3.74,-2.48,-90)
    room.spot(-4,.7,3.7,'ffdda6',16,12)
    room.spot(.6,-3.2,3.9,'fff0c7',14,11)
    room.spot(.9,2,3.75,'ffefe2',13,10)
    pot(room,-5.58,6.68,1.56,RED)
    pot(room,-3,-6.96,1.3,RED)
    room.fin()


def arc_cab(room,p,index,main=False):
    c=[CYAN,PINK,SUN,'8cff6a'][index%4]
    case=['1c5792','ab2870','aa5825','0f7043'][index%4]
    g=room.lit(p)
    p.box(0,-.46,.045,1.18,.98,.97,INK)
    p.box(0,-.46,1.02,1.18,.98,.23,case)
    p.box(0,-.25,1.25,1.18,.77,.86,BLACK)
    p.box(0,-.46,2.11,1.18,.98,.36,case)
    for k in (-1,1):
        p.box(k*.59,-.49,.01,.064,1.04,2.48,case)
        g.panel(k*.59,-.514,.06,.034,2.4,c)
        side=p.sub(k*.627,0,0,k)
        side.panel(0,-.008,.1,.91,2.21,'252444')
        disc(room.lit(side),0,-.03,1.46,.37,c,18)
        for dx in (-1,1):
            side.stroke(0,.26,dx*.31,.76,-.06,.076,c)
    p.panel(0,-.516,2.125,1.08,.31,INK)
    label(g,['ORBIT','NOVA','SPEED','WAVE'][index%4],0,-.563,2.21,.15,c)
    p.panel(0,-.51,.38,.35,.36,'292436')
    for dx in (-1,1):
        g.panel(dx*.064,-.534,.47,.069,.137,'ff4531')
    p.round(-.29,-.36,1.25,.025,.069,7,CHROME)
    p.round(-.29,-.36,1.319,.061,.058,9,RED)
    for j in range(3):g.round(.07+.16*j,-.37,1.25,.052,.04,8,c)
    if main:
        p.panel(0,-.264,1.29,1.075,.801,BLACK)
        room.display(p,0,-.291,1.325,1.015,.735)
    else:
        p.panel(0,-.277,1.28,1.04,.789,'16214b','0f1023')
        disc(g,-.12,-.31,1.76,.18,c,16)
        for m in range(9):
            g.panel(R.uniform(-.41,.41),-.344,R.uniform(1.51,1.98),.021,.021,R.choice((c,WHITE)))
        for m in range(4):
            g.panel(0,-.33,1.37+.045*m,.93,.009,c)
        for k in (-1,1):
            for m in range(4):
                g.stroke(k*(.047+.076*m),1.53,k*(.095+.115*m),1.32,-.38,.008,c)


def arcade():
    room=Room('arcade',16,16,4.43,'242050','303972','1b182d','211f3c','b49dff',.67)
    p,g=room.solid,room.glow
    for s in (-1,1):
        for j in range(5):
            y=4.4-2.05*j
            f=p.sub(s*6.35,y,0,-s)
            arc_cab(room,f,j+(s+1)//2)
            room.box(s*6.35,y,1.03,1.27,2.51)
        wall=room.left if s<0 else room.right
        sign(room,wall,'FREE PLAY' if s<0 else 'HIGH SCORE',0,2.86,7.38,1,CYAN if s<0 else PINK)
        for j in range(4):
            c=PINK if s<0 else CYAN
            g.box(s*(1.35+.57*j),-7.9,.007,.059,14.28,.008,c)
            g.box(s*(2.89+.82*j),-7.89,4.21,.051,15.73,.047,c)
        for y in (-4.6,.6,5.44):
            room.spot(s*4.5,y,2.72,'ff439b' if s<0 else '35aaff',7.55,7.9)
    for j in range(5):
        x=(j-2)*1.85
        arc_cab(room,p.sub(x,5.99),j-2,j==2)
        room.box(x,6,1.27,1.07,2.51)
    sign(room,room.back,'PIXEL PIER',0,2.73,10.91,1.43,'ff72c6','1d133e')
    for k in (-1,1):
        for i in range(5):
            g.stroke(k*(.92+i*.28),2.52,k*(1.39+i*.28),2.78,6.43,.1,CYAN)
        for n in range(3):g.panel(k*6.73,7.84,2.82+n*.31,1.51,.09,CYAN)
        for j in range(4):
            x=k*(3.41+j*.49)
            g.panel(x,7.92,.39,.11,1.42+j*.41,PINK)
    room.zone('orbit',0,4.8,1.79)
    room.spot(0,4.81,2.9,'c491ff',5.8,6.8)
    room.spot(.3,-1.9,3.4,'7b85ff',8.35,9.54)
    for y in (-6,-1.25,3.42):
        p.box(0,y,4.26,15.8,.26,.17,BLACK)
        g.box(0,y,4.235,4.44,.165,.035,'dfcaff')
    for j in range(4):
        s=1 if j%2 else -1
        y=2.45-(j//2)*4.34
        room.guest(j+1,5.26*s,y,90*s,'play')
    room.guest(5,3.21,-4.52,20)
    room.guest(6,3.12,-5.57,167)
    room.guest(7,-3.57,4.82,175,'play')
    room.guest(8,3.56,4.89,179,'play')
    for x in (-5.12,5.12):
        sofa(room,x,-6.63,3.23,'5d258e',-1)
        sign(room,room.entry,'CONTINUE',-x,1.95,4.27,.92,CYAN)
    room.fin()


def speaker(room,x,y,z):
    p=room.solid.sub(x,y)
    g=room.lit(p)
    p.box(0,0,z,1.53,.93,2.68,'12101f')
    for h,r in ((.77,.63),(1.93,.48)):
        for j,(c,scale) in enumerate(((STEEL,1),(BLACK,.9),('36314c',.77),('141121',.44))):
            disc(p,0,-.036*j-.024,z+h,r*scale,c,18)
        disc(g,0,-.18,z+h,r*.21,'ee5fc1',15)
    for k in (-1,1):
        p.box(.688*k,-.08,z,.067,.132,2.68,STEEL)
    room.box(x,y+.45,1.53,.96,z+2.68)


def club():
    room=Room('club',18,20,5.8,'312238','1d1c32','131327','191724','a093ff',.54)
    p,g=room.solid,room.glow
    for j in range(58):
        x=(j-28.5)*.307
        p.box(x,9.66,0,.234,.3,5.79,'2c162a',tint('84284f',R.uniform(.66,1.02)))
    for r,c,y in [(2.37,PINK,9.43),(2.28,'202040',9.36),(2.09,'ff9c54',9.31),(1.96,'290e37',9.26)]:
        disc(g,0,y,3.07,r,c,64)
    for k in (-1,1):
        for n in range(4):
            x=k*(3.21+n*.72)
            g.stroke(x,2.21,x+k*1,4.91,9.31,.15,PINK if n%2 else VIOLET)
    sign(room,p.sub(0,9.21),'LUNA',0,2.66,6.73,1.35,'ffa8de','260f37',False)
    mirror_ball(room)
    # Main stage, DJ console, records and lights.
    p.box(0,5.44,0,14.5,4.56,.61,'24152e')
    room.box(0,7.75,14.51,4.57,2.03)
    for z in (.04,.41,.56):g.panel(0,5.397,z,14.47,.043,PINK)
    p.box(0,6.23,.61,5.5,1.22,1.09,BLACK)
    for j in range(31):
        x=(j-15)*.169
        g.panel(x,6.18,.74,.079,.22+.49*abs(sin(j*.53)),mix(PINK,CYAN,j/30))
    p.box(0,6.085,.65,1.79,.14,1.03,BLACK)
    room.display(p,0,6.045,.69,1.71,.95)
    for k in (-1,1):
        x=k*1.42
        p.box(x,6.31,1.69,1.5,1.03,.091,STEEL)
        p.round(x,6.83,1.79,.493,.027,19,BLACK)
        g.round(x,6.83,1.82,.144,.022,13,PINK if k<0 else CYAN)
        speaker(room,k*4.53,5.61,.61)
        speaker(room,k*6.17,5.61,.61)
        room.spot(k*3.4,5.6,3.02,'ff429c',14.6,8.5)
    p.box(0,6.28,1.7,.96,.91,.083,STEEL)
    for j in range(5):
        for n in range(4):
            g.round((j-2)*.151,6.49+n*.153,1.78,.043,.052,7,CYAN if n%2 else PINK)
    room.zone('dj',0,4.98,2.58)
    room.guest(3,0,7.77,0,'dj',.61)
    # Central dance floor and canopy of luminous bars.
    for i in range(10):
        for j in range(10):
            x=(i-4.5)*.78
            y=(j-5)*.78
            p.slab(x,y,.021,.76,.76,'422c62' if (i+j)%2 else '312349')
            c=CYAN if (i+j)%2 else PINK
            if i in (0,9) or j in (0,9):g.slab(x,y,.032,.71,.033,c)
    for j in range(9):
        y=4.3-j*1.34
        width=5+abs(4-j)*.76
        p.box(0,y,5.05,width,.165,.156,BLACK)
        g.box(0,y,5,width-.13,.143,.082,CYAN if j%2 else PINK)
    for s in (-1,1):
        for y in (2.04,-2.1,-6.23):
            sofa(room,s*6.67,y+.93,3,'9c2a57')
            low_table(room,s*6.67,y,1.82,.81,GOLD,.54)
            for x in (-.63,.41):drink(p,s*6.67+x,y,.54,'7138a0')
            pendant(room,s*6.67,y,2.16,INK,'ff7bd8')
            room.spot(s*6.67,y,2.05,'ff407c',4.44,5.58)
        for j in range(6):
            z=1.6+.47*j
            side=room.left if s<0 else room.right
            room.lit(side).panel(0,-.076,z,19.86,.067,CYAN if j%2 else VIOLET)
    dancers=[(-2.81,2.4),(.88,1.5),(-1.24,1.13),(3.19,2.31),(-2.27,-1.12),
             (1.66,-2.04),(-3.05,-2.78),(3.36,-.34)]
    for j,(x,y) in enumerate(dancers):room.guest([1,2,3,4,5,6,7,1][j],x,y,R.uniform(35,270),'dance')
    room.spot(-2.41,-1.43,3.63,'3edfff',15,8.6)
    room.spot(2.41,.88,3.72,'9244ff',19,9.63)
    room.spot(0,-5.67,2.7,'ff509b',9,7.22)
    room.fin()


def gallery():
    room=Room('gallery',18,20,5.36,'fff8ef','b59c81','e4e6e3','c2bbb5','fff6ee',1.38,False)
    p,g=room.solid,room.glow
    for x in (-6,-2,2,6):
        p.box(x,-9.98,4.92,.12,19.86,.12,INK)
        for y in range(-8,10,3):
            tube(p,(x,y,4.92),(x+.2,y,4.56),.13,BLACK,10)
            tube(g,(x+.2,y,4.57),(x+.24,y,4.52),.119,'fff4dd',10)
    for s in (-1,1):
        w=room.left if s<0 else room.right
        for j in range(3):
            y=5.81-j*5.6
            index=j+(3 if s>0 else 0)
            artwork(room,w,-y*s,1.11,4.28,2.82,index)
            room.zone('art',s*7.35,y,2.46,index)
            sign(room,w,'0'+str(index+1),-y*s,.51,.98,.39,'f4f2e9',INK,False)
            room.spot(s*6.94,y,3.9,'ffe4c5',9.6,7.6)
    sign(room,room.back,'CHROMATIC',0,3.1,9.6,1.24,'fff5e3','252435',False)
    room.spot(0,6.21,4.53,'fff3dd',13.4,9.3)
    room.spot(0,-4.63,4.53,'cceaff',18.3,12.41)
    # Folded-metal standing sculpture.
    p.box(0,2.75,.015,4.1,3.79,.47,'cec8bb',WHITE)
    room.box(0,4.645,4.1,3.79,4.35)
    for i in range(29):
        theta=i/28*tau
        a=Vector((1.56*cos(theta),4.61+.79*sin(theta),2.3+1.43*sin(theta)))
        c=Vector((.72*cos(theta),4.61+.52*sin(theta)+.8*cos(theta*2),2.3+1.76*sin(theta+.83)))
        tube(p,a,c,.109,mix('cc2f24','ff9252',i/28),5,.155)
    for k in (-1,1):
        x=k*3.06
        low_table(room,x,-2.61,3.43,.78,WOOD,.49)
        pot(room,x*2,8.3,1.69,'c2b49b')
        p.box(x,-8.7,.02,1.27,1.27,1.2,'fefcfa')
        room.box(x,-8.07,1.27,1.27,3)
        for j in range(7):
            a=j*.31
            r=p.sub(x,-8.04,cos(a),sin(a))
            r.box(0,-.32,1.22+.18*j,1.09,.64,.18,tint('387371',.66+j*.12))
    room.guest(2,-5.27,6.26,82)
    room.guest(6,5.69,.36,-82)
    room.guest(1,1.42,-5.91,191)
    room.guest(3,-2.31,3.42,-65)
    room.fin()


def penthouse():
    room=Room('penthouse',18,18,5.12,'77553b','322224','ecdfc6','wood','ffe9dd',1.07)
    p,g=room.solid,room.glow
    for side in (room.left,room.right,room.back):stripe_windows(room,side,18)
    coast_view(room)
    # Brass balcony rail and spotting scope at the viewpoint.
    p.box(0,8.41,.92,17.9,.1,.06,GOLD)
    for x in range(-8,9):
        p.box(x,8.43,0,.059,.054,.93,INK)
    room.box(0,8.77,18,.64,1.19)
    for k in range(3):
        theta=k*tau/3
        tube(p,(.48*cos(theta),6.65+.48*sin(theta),.02),(0,6.65,1.25),.054,DARKWOOD,6,.069)
    tube(p,(0,6.22,1.35),(0,7.17,1.59),.089,GOLD,12,.171)
    tube(p,(0,6.18,1.34),(0,6.53,1.43),.075,BLACK,12,.11)
    room.box(0,6.61,.91,1.07,1.62)
    room.zone('view',0,5.89,2.12)
    # Lounge, coffee table, books, planters and fireplace.
    rug(p,4.63,1.46,6.63,7.12,'8d402b','e2b378')
    for y in (-.95,3.87):sofa(room,4.71,y,4.65,'cb954e',1 if y>1 else -1)
    low_table(room,4.76,1.51,2.75,1.36,'342326',.48)
    for j in range(3):
        p.box(4.36,1.22,.48+j*.079,.64,.47,.071,[RED,WHITE,INK][j])
    p.round(5.41,1.66,.48,.17,.35,12,'cfceae')
    for i in range(6):
        theta=i*tau/6
        tube(p,(5.41,1.66,.71),(5.41+.33*cos(theta),1.66+.33*sin(theta),1.18),.037,LEAF,6,.027)
    for k in (-1,1):
        pot(room,7.91,k*6.97,1.5,'debf80')
        pot(room,-7.87,k*7.09,1.58,'e3d2a2')
    p.box(5.11,-8.91,.02,5.83,.65,3.18,'56443b','544843')
    room.entry.panel(-5.11,-.786,.38,4.89,1.11,BLACK)
    for i in range(49):
        x=2.74+i*.097
        g.poly([(x+.06,-8.19,.39),(x,-8.19,.39),(x+.097,-8.19,.39+R.uniform(.13,.56))],GOLD,'ff5927')
    room.spot(5,-7.46,.96,'ff8e4b',5.82,5.3)
    room.box(5.11,-8.57,5.91,.83,3.19)
    # Sunken bar and record corner.
    p.box(-5.41,-2.86,.04,5.51,1.36,1.04,'5d352a',WOOD)
    p.box(-5.41,-2.94,1.08,5.66,1.56,.127,WHITE)
    for j in range(28):
        p.panel(-8.04+.196*j,-2.884,.17,.051,.88,'3e2724')
    room.box(-5.41,-2.18,5.66,1.56,1.26)
    for j in range(4):
        x=-7.26+j*1.24
        stool(p,x,-3.69,'2a2f3e')
        room.box(x,-3.69,.67,.67,.91)
        pendant(room,x,-2.18,2.54,GOLD)
    for j in range(6):
        x=-7.73+j*.32
        p.round(x,-2.24,1.21,.087,.31,9,'1c4945')
        p.round(x,-2.24,1.52,.043,.11,9,'1c4945')
        p.round(x,-2.24,1.29,.09,.16,9,WHITE)
    p.box(-5.33,-8.81,.04,4.68,.77,.91,'5b3724')
    room.box(-5.33,-8.47,4.68,.77,1)
    for s in (-1,1):
        x=-5.33+s*1.75
        p.box(x,-8.63,.98,.69,.51,.98,BLACK)
        for k in range(2):
            tube(p,(x,-8.15,1.24+k*.42),(x,-8.06,1.24+k*.42),.165,STEEL,12)
    p.round(-5.33,-8.42,.98,.34,.042,18,BLACK)
    p.round(-5.33,-8.42,1.022,.09,.012,12,RED)
    artwork(room,room.entry,5.33,1.61,2.37,2.09,1)
    room.zone('records',-5.33,-7.17,2.5)
    room.zone('time',-4.96,-3.41,2.51)
    room.spot(4.6,1.6,3.85,'ffcd9c',19.41,11.11)
    room.spot(-4.92,-2.44,3.01,'ffc298',14.57,9.42)
    room.spot(0,4.68,4.63,'ffcfbe',14.99,12.21)
    room.guest(8,-4.31,-.97,0,'serve')
    room.guest(4,6.51,6.83,-85)
    room.guest(1,7.59,6.43,89)
    room.fin()


def garage():
    room=Room('garage',18,20,6.1,'868a8c','263144','3c4147','545457','dce6f5',1.23)
    p,g=room.solid,room.glow
    for s in (-1,1):
        face=room.left if s<0 else room.right
        face.panel(0,-.068,1.14,19.89,.58,'ef5b2c')
        face.panel(0,-.072,2,19.89,.071,'f2eed2')
        sign(room,face,'SERVICE' if s==1 else 'DETAIL SHOP',.03,3.59,7.11,1.12,'ffbc69',INK)
        for k in range(6):
            x=-7.24+k*2.89
            g.box(x,s*4.48,5.46,1.82,.19,.091,'fffae7')
            p.box(x,s*4.48,5.55,2.04,.3,.24,INK)
    for j in range(5):
        p.box(0,-9.88+j*4.08,5.81,18,.21,.23,INK)
    # Box truss, row of hanging lights and panel garage door.
    p.box(.03,9.72,0,11.8,.3,4.28,INK)
    for i in range(15):
        p.panel(.03,9.67,.02+i*.276,11.46,.248,'58616a','83868b')
    for i in range(8):
        p.panel((i-3.5)*1.32,9.62,2.62,1.05,.42,'939f9b','b9e7f2')
    sign(room,room.back,'WESTSIDE CUSTOMS',0,4.49,12.73,1.32,SUN,'913327')
    for x in (-4.22,4.22):
        # Chassis alignment lift and striped work zone.
        p.box(x,.14,.014,4.36,7.64,.139,'232733')
        for k in (-1,1):
            p.box(x+k*1.91,2.83,.14,.4,.49,3.66,'ae3a2c','f3582b')
            p.box(x+k*1.91,2.75,.65,.24,.16,2.85,INK)
            p.box(x+k*1.91,2.66,1.11,.15,.14,.32,GOLD)
            g.panel(x+k*1.91,2.63,1.34,.068,.066,'8eff79')
            p.box(x+k*.92,1.09,.16,.72,5.61,.16,STEEL)
            p.slab(x+k*2.45,-1.16,.024,.105,9.82,SUN)
        for i in range(14):
            p.slab(x-2.11+i*.316,.15,.163,.165,.51,SUN)
        room.box(x,3.95,4.37,7.65,1.82)
        room.spot(x,3.13,4.39,'fff6e5',22.31,14)
    # Tool chests, pegboards, shelves, pressure gauges, tires.
    for s in (-1,1):
        for j in range(3):
            x=s*7.93
            y=-6.3+j*3.66
            tool=p.sub(x,y,0,-s)
            tool.box(0,-.43,.09,2.34,1.1,1.03,'af2d17')
            for k in range(5):
                tool.panel(0,-.47,.14+.19*k,2.25,.152,'cb3d26')
                tool.panel(0,-.53,.183+.19*k,1.09,.059,'e6d4c5')
            tool.box(0,-.52,1.1,2.45,1.27,.082,INK)
            tool.box(0,.63,1.2,2.37,.19,1.86,'3e434e')
            for n in range(9):
                xx=.228*(n-4)
                length=R.uniform(.36,.93)
                tool.panel(xx,.59,2.81-length,.052,length,CHROME)
                disc(tool,xx,.58,2.79,.081,CHROME,7)
                disc(tool,xx,.56,2.79,.046,INK,7)
                tool.panel(xx,.55,2.84-length,.075,.167,RED if n%2 else GOLD)
            for n in range(4):
                xx=.35*n-.41
                tool.round(xx,-.09,1.2,.109,.35,8,'f0e4d2')
                tool.round(xx,-.09,1.27,.114,.17,8,BLUE)
                tool.round(xx,-.09,1.55,.093,.06,8,RED)
            room.box(x,y,1.43,2.52,3.12)
        for j in range(4):
            x=s*7.97
            y=3.36+1.28*j
            for k in range(3+j%2):
                z=.06+k*.29
                tire(p,x,y,z)
            room.box(x,y,1.12,1.12,1.35)
    # Front desk and diagnostic monitor.
    p.box(4.73,-5.44,.03,4.14,1.69,1.08,'7d2827','cb3e22')
    p.box(4.73,-5.51,1.09,4.21,1.84,.124,INK)
    sign(room,p.sub(4.73,-5.51),'PAINT',0,.28,2.17,.51,'ffce70',INK)
    p.box(4.46,-4.73,1.2,.14,.08,.25,STEEL)
    p.box(4.46,-4.85,1.42,1.05,.23,.61,INK)
    g.panel(4.46,-4.9,1.48,.95,.49,'2a5471')
    for j in range(4):
        g.panel(4.42,-4.93,1.53+j*.091,.75-.1*j,.043,'7cf8dd')
    room.box(4.73,-4.63,4.21,1.84,2.05)
    for n in range(4):
        x=5.4+n*.26
        p.round(x,-4.95,1.22,.11,.26,10,CHROME)
        p.round(x,-4.95,1.29,.12,.132,10,[RED,GOLD,BLUE,WHITE][n])
    room.zone('paint',4.65,-6.39,2.5)
    room.zone('paint',4.2,-.67,2.57)
    room.zone('inspect',-4.2,-.67,2.57)
    room.guest(1,4.44,-3.18,0,'serve')
    room.guest(2,-2.89,-1.05,133,'idle')
    room.guest(4,6.68,1.94,-90,'play')
    room.guest(5,-6.52,-5.99,87)
    room.spot(4.67,-5.13,3.74,'fff4da',17.6,12.81)
    room.spot(-3.69,-4.28,3.86,'c9ddff',16,13)
    room.fin()


if __name__=='__main__':
    for make in (diner,arcade,club,gallery,penthouse,garage):make()
    # A local +Z normal lets the in-game reflector align its plane to the floor.
    plane=Plane(Geometry('lacquer'))
    plane.panel(0,0,-.5,1,1,WHITE)
    plane.g.finish()
    beam=Plane(Geometry('beam'))
    tube(beam,(0,0,0),(0,0,-1),.018,WHITE,18,.23)
    beam.g.finish()
    bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_extras=True,
                              export_vertex_color='ACTIVE',export_texcoords=False,
                              export_animations=False,export_yup=True,export_cameras=False)
