"""Create the city building kit from scratch with Blender.

blender --background --factory-startup --python tools/architecture.py
All footprints centered on the origin, front toward Blender -Y, metres.
The single material uses baked corner colors for tinted glass, trim and AO.
"""
from pathlib import Path
from math import sin, cos, pi, hypot
from random import Random
import bpy

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'models' / 'architecture.glb'
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

mat = bpy.data.materials.new('City paint')
mat.use_backface_culling=True
bsdf = mat.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = .87
vcol = mat.node_tree.nodes.new('ShaderNodeVertexColor')
vcol.layer_name = 'Color'
mat.node_tree.links.new(vcol.outputs['Color'], bsdf.inputs['Base Color'])

CREAM = 'fff1d4'
STONE = 'cdbda4'
ROOF = '595465'
GLASS = '30536b'
NAVY = '253649'
BRASS = 'ffb23e'
CORAL = 'c84235'


PANE = ['244355','28495f','334760','3c667a','365971','28506a','507584','e6ab66']


def rgb(c):
    return tuple(int(c[i:i+2],16)/255 for i in (0,2,4)) if isinstance(c,str) else c


def tint(c,s):
    return tuple(min(1,t*s) for t in rgb(c))


def mix(c,d,t):
    return tuple(a*(1-t)+b*t for a,b in zip(rgb(c),rgb(d)))


class Geometry:
    """A mesh built from flat-shaded polygons. All color inputs are sRGB."""
    def __init__(self,name):
        self.name=name
        self.verts=[]
        self.faces=[]
        self.colors=[]
        self.uv=[]
        self.rand=Random(name)

    def add(self,p,c,top=None):
        idx=len(self.verts)
        self.verts.extend(p)
        # Encode the surface family as an offset in UV0. Each pane gets a
        # continuous local 0..1 coordinate for the runtime interior shader.
        if len(p)==4 and (c in PANE or c in (GLASS,'4b8191') or top in (NAVY,GLASS)):
            key=2.+2.*(idx%503)
            self.uv.extend(((key,1.),(key+1.,1.),(key+1.,0.),(key,0.)))
        else:
            tag=-2. if c==ROOF else (-1. if self.name.startswith('House') else 0.)
            self.uv.extend([(tag,0.)]*len(p))
        self.faces.append(tuple(range(idx,idx+len(p))))
        if top is not None:
            lo=min(v[2] for v in p)
            dz=max(.0001,max(v[2] for v in p)-lo)
            self.colors.extend(mix(c,top,(v[2]-lo)/dz) for v in p)
        else:
            self.colors.extend([rgb(c)]*len(p))

    def finish(self):
        mesh=bpy.data.meshes.new(self.name)
        # A sloping block can drop up to ten metres from front to back.
        verts=[(x,y,-10 if z==-3 else z) for x,y,z in self.verts]
        mesh.from_pydata(verts,[],self.faces)
        colors=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
        for entry,c in zip(colors.data,self.colors):
            entry.color_srgb=(*c,1)
        uvs=mesh.uv_layers.new(name='UVMap')
        for entry,p in zip(uvs.data,self.uv): entry.uv=p
        mesh.materials.append(mat)
        mesh.update()
        assert not mesh.validate(),self.name
        obj=bpy.data.objects.new(self.name,mesh)
        scene.collection.objects.link(obj)
        print(self.name,tuple(round(x,2) for x in obj.dimensions),
              sum(len(f)-2 for f in self.faces),'triangles')
        return obj


class Plane:
    """A local wall. X across, Y into the building, Z vertical."""
    def __init__(self,geo,ox=0,oy=0,dx=1,dy=0):
        self.g=geo
        self.ox,self.oy,self.dx,self.dy=ox,oy,dx,dy

    def point(self,x,y,z):
        return (self.ox+self.dx*x-self.dy*y,self.oy+self.dy*x+self.dx*y,z)

    def sub(self,x,y,dx=1,dy=0):
        ox,oy,_=self.point(x,y,0)
        return Plane(self.g,ox,oy,self.dx*dx-self.dy*dy,self.dy*dx+self.dx*dy)

    def edge(self,a,b):
        x,y=a
        X,Y=b
        d=hypot(X-x,Y-y)
        return self.sub((x+X)/2,(y+Y)/2,(X-x)/d,(Y-y)/d),d

    def poly(self,pts,c,top=None):
        self.g.add([self.point(*p) for p in pts],c,top)

    def panel(self,x,y,z,w,h,c,top=None):
        a,b=x-w/2,x+w/2
        self.poly([(a,y,z),(b,y,z),(b,y,z+h),(a,y,z+h)],c,top)

    def slab(self,x,y,z,w,d,c,down=False):
        a,b=x-w/2,x+w/2
        p=[(a,y,z),(b,y,z),(b,y+d,z),(a,y+d,z)]
        self.poly(p[::-1] if down else p,c)

    def box(self,x,y,z,w,d,h,c,top=None,faces='flrtbk'):
        """Origin at middle of lower front edge. k=back, b=underside."""
        a,b=x-w/2,x+w/2
        if 'f' in faces: self.panel(x,y,z,w,h,c,top)
        if 'l' in faces: self.sub(a,y+d,0,-1).panel(d/2,0,z,d,h,c,top)
        if 'r' in faces: self.sub(b,y,0,1).panel(d/2,0,z,d,h,c,top)
        if 'k' in faces: self.sub(x,y+d,-1,0).panel(0,0,z,w,h,c,top)
        if 't' in faces: self.slab(x,y,z+h,w,d,top or c)
        if 'b' in faces: self.slab(x,y,z,w,d,tint(c,.7),True)

    def ring(self,pts,z,h,c,top=None,cap=False):
        for a,b in zip(pts,pts[1:]+pts[:1]):
            s,d=self.edge(a,b)
            s.panel(0,0,z,d,h,c,top)
        if cap:self.poly([(x,y,z+h) for x,y in pts],top or c)

    def stroke(self,x1,z1,x2,z2,y,w,c):
        t=.5*w/hypot(x2-x1,z2-z1)
        dx,dz=(z2-z1)*t,(x1-x2)*t
        self.poly([(x1+dx,y,z1+dz),(x2+dx,y,z2+dz),
                   (x2-dx,y,z2-dz),(x1-dx,y,z1-dz)],c)

    def round(self,x,y,z,r,h,n,c,cap=True):
        self.ring([(x+r*cos(2*pi*i/n),y+r*sin(2*pi*i/n)) for i in range(n)],z,h,c,None,cap)


def glass(g):
    return g.rand.choice(PANE)


def window(f,x,z,w,h,trim=CREAM,detail=1):
    f.panel(x,-.024,z-.11,w+.3,h+.25,tint(trim,.72),trim)
    tone=glass(f.g)
    f.panel(x,-.05,z,w,h,tone,tint(tone,.66))
    if detail:
        f.panel(x,-.074,z+h*.59,w,.09,trim)
        f.panel(x,-.074,z+h*.89,w,h*.11,tint(tone,.54))
        f.box(x,-.19,z-.16,w+.45,.19,.13,trim,faces='flrtb')
    if detail>1:
        f.panel(x,-.076,z,.08,h,trim)
        f.panel(x,-.049,z+h+.14,w+.42,.14,trim)


def service_walls(f,w,d,n,floor,dz,trim,wall):
    # Keep side and back walls inexpensive and readable across narrow alleys.
    for k,(side,width) in enumerate([(f.sub(w/2,d/2,0,1),d),
          (f.sub(0,d,-1,0),w),(f.sub(-w/2,d/2,0,-1),d)]):
        side.panel(0,-.024,0,width,1.2,tint(wall,.69),wall)
        for j in range(n):
            for x in (-width*.29,0,width*.29):
                window(side,x,floor+j*dz+.7,1.2,1.8,trim,0)
        side.panel(0,-.025,floor+n*dz-.24,width,.3,tint(wall,.52))
        if k==1:
            side.panel(-2,-.05,0,1.5,2.4,NAVY)


def vent(f,x,y,z):
    f.box(x,y,z,1.75,1.48,1,'8a8a92','c3bfbf',faces='flrtk')
    f.panel(x,y-.04,z+.16,1.37,.66,'595b68')
    for i in range(3):
        f.panel(x,y-.075,z+.3+i*.19,1.3,.055,'acaaa5')


def planter(f,x,y,z,w,trim):
    f.box(x,y-.34,z,w,.34,.29,tint(trim,.73),trim,faces='flrtb')
    for j in range(5):
        cx=x+(j-2)*w/5
        h=f.g.rand.uniform(.27,.49)
        f.box(cx,y-.28,z+.29,w*.199,.22,h,'29604b','659657',faces='flrt')
        f.panel(cx,y-.32,z+.24+h,.15,.14,f.g.rand.choice([BRASS,'fc6a54','fff1d4']))


def distant_house(f,i,w,d,floor,dz,n,wall,trim,accent,door,sign,bx,edge):
    """Keep the bay silhouette and roof pitch intact when swapping to a distant mesh."""
    eave=floor+n*dz
    f.box(0,0,-3,w,d,eave+3.54,tint(wall,.56),wall,faces='flrk')
    f.slab(0,0,eave+.54,w,d,ROOF)
    f.panel(0,-.26,eave-.1,w,.61,trim)
    p=f.sub(-sign*3.24,0)
    p.panel(0,-.2,floor,2.2,2.89,door,accent)
    p.poly([(-1.4,-3.36,0),(1.4,-3.36,0),(1.4,-.33,floor),(-1.4,-.33,floor)],STONE)
    p.panel(0,-3.36,-3,2.8,3,STONE)
    for x in (-1.36,1.36):p.panel(x,-1.2,floor,.28,3.05,trim)
    bay=f.sub(bx,0)
    bay.ring(edge,-3,eave+3.45,tint(wall,.55),wall,True)
    if floor>2:bay.panel(0,-1.77,-.64,2.7,2.64,STONE)
    for j in range(n):
        z=floor+j*dz
        for a,b in zip(edge,edge[1:]):
            s,width=bay.edge(a,b)
            s.panel(0,-.16,z+.51,width-.57,2.44,mix(GLASS,trim,.41),NAVY)
            s.panel(0,-.18,z,width,.3,trim)
        if j: p.panel(0,-.18,z+.5,3.02,2.34,mix(GLASS,trim,.38),GLASS)
    bay.ring([(x*1.05,y*1.17) for x,y in edge],eave-.11,.5,accent,trim)
    if i in (2,6):
        rim=[(3.28*cos(pi*j/4+pi/8),1.05+3.28*sin(pi*j/4+pi/8)) for j in range(8)]
        for a,b in zip(rim,rim[1:]+rim[:1]):
            bay.poly([(*a,eave+.43),(*b,eave+.43),(0,1.05,eave+4.32)],accent,ROOF)
    elif i in (1,3,5,8):
        z=eave+.42
        for k in (-1,1):
            bay.poly([(k*3.44,-1.9,z),(k*3.44,6,z),(0,6,z+2.68),(0,-1.9,z+2.68)][::k],ROOF)
            bay.stroke(k*3.44,z,0,z+2.68,-2.06,.34,trim)
        bay.poly([(-3.45,-1.89,z),(3.45,-1.89,z),(0,-1.89,z+2.68)],wall)
        bay.poly([(3.45,6,z),(-3.45,6,z),(0,6,z+2.68)],wall)
    else:
        bay.box(0,-1.87,eave+.34,6.56,2.28,.55,trim,faces='flrtk')
    f.box(3.7,7.6,eave+.54,.96,1,2,'955c50',faces='flrtk')
    for side in (f.sub(w/2,d/2,0,1),f.sub(-w/2,d/2,0,-1)):
        for x in (-3.33,0,3.33):
            side.panel(x,-.17,floor+1,1.38,n*dz-1.8,mix(wall,GLASS,.58))
    f.g.finish()


def victorian(i,low):
    g=Geometry(f'House{i}')
    f=Plane(g,0,-4.55)
    wall,trim,accent,door=[
        ('68b4ba','fff1d4','266583','e65239'),
        ('edaa79','fff0c5','a64745','24535f'),
        ('abb4d9','fff0d2','56487e','ad3c53'),
        ('ffc76a','fff9dd','b05435','126565'),
        ('ec9691','ffeac9','82344b','1d4d5f'),
        ('9ac48d','ffe5a8','2c6865','842f44'),
        ('83aace','fff7e4','39466c','f1ae47'),
        ('ecd4ab','fff5d8','2e7670','b24337')
    ][i-1]
    w=11.43
    d=11.62
    floor=2.35 if i%2 else 1.45
    n=3 if i in (3,6) else 2
    dz=3.43
    eave=floor+n*dz
    sign=1 if i in (2,4,5,8) else -1
    bx=sign*1.89
    edge=[(-3.04,.01),(-1.55,-1.6),(1.55,-1.6),(3.04,.01)]
    if low:
        return distant_house(f,i,w,d,floor,dz,n,wall,trim,accent,door,sign,bx,edge)
    f.box(0,0,-3,w,d,3+floor,tint(wall,.37),tint(wall,.85),faces='flrk')
    f.box(0,0,floor,w,d,eave-floor,tint(wall,.87),wall,faces='flrtk')
    service_walls(f,w,d,n,floor,dz,trim,wall)
    f.box(0,-.1,floor-.22,w+.2,d+.2,.22,trim,faces='flrtkb')
    f.box(0,-.26,eave-.05,w+.52,d+.54,.38,accent)
    f.box(0,-.25,eave+.33,w+.5,d+.5,.25,trim)
    f.slab(0,.01,eave+.59,w-.15,d-.2,ROOF)
    f.panel(0,-.04,eave-.6,w,.55,tint(wall,.8),tint(wall,.46))
    f.box(3.7,7.6,eave+.58,.85,.95,1.89,'955c50',faces='flrtk')
    f.box(3.7,7.5,eave+2.37,1.09,1.15,.19,STONE)
    for x in (-5.46,5.46):
        f.panel(x,-.066,floor,.37,n*dz,trim)
    for j in range(n):
        z=floor+j*dz
        f.panel(0,-.08,z+dz-.34,11.42,.13,accent)
        if j:f.panel(0,-.08,z-.11,11.42,.22,trim)

    # Build the faceted bay, with a separate sash on each face.
    bay=f.sub(bx,0)
    bay.ring(edge,-3,floor+3,tint(wall,.46),tint(wall,.85))
    bay.ring(edge,floor,n*dz,wall)
    for j in range(n):
        z=floor+j*dz
        for a,b in zip(edge,edge[1:]):
            s,v=bay.edge(a,b)
            s.panel(0,-.028,z,v,.36,tint(wall,.68),wall)
            s.panel(v/2-.092,-.044,z,.19,dz,trim)
            if a==edge[0]: s.panel(-v/2+.092,-.044,z,.19,dz,trim)
            win=v-.71
            s.panel(0,-.052,z+.53,win+.26,2.49,trim)
            s.panel(0,-.074,z+.64,win,2.19,glass(g),NAVY)
            s.panel(0,-.1,z+2.14,win,.09,trim)
            if v>2.35:
                s.panel(0,-.107,z+.64,.1,2.19,trim)
            s.panel(0,-.084,z+.36,win+.44,.16,accent)
            if i in (1,2,3,6,7):
                s.panel(0,-.094,z+2.97,win+.49,.105,trim)
                for k in (-1,0,1):
                    cx=k*win*.32
                    s.poly([(cx-.11,-.103,z+3.04),(cx,-.103,z+2.92),
                            (cx+.11,-.103,z+3.04),(cx,-.103,z+3.15)],accent)
            if j==0 and v>2.35 and i in (2,4,5,8):
                planter(s,0,-.03,z+.34,2.39,trim)
        bay.ring([(x*1.02,y*1.08) for x,y in edge],z-.05,.21,trim)
        bay.ring([(x*1.025,y*1.08) for x,y in edge],z+dz-.19,.14,accent)
    bay.ring([(x*1.06,y*1.17) for x,y in edge],eave-.05,.44,accent,trim,True)
    for x in (-1.33,-.8,-.27,.27,.8,1.33):
        bay.panel(x,-1.9,eave-.01,.24,.32,trim)
    if i in (2,6):
        # Turret with an octagonal slate roof and brass finial.
        rim=[(3.28*cos(pi*j/4+pi/8),1.05+3.28*sin(pi*j/4+pi/8)) for j in range(8)]
        bay.ring(rim,eave+.35,.31,trim)
        for a,b in zip(rim,rim[1:]+rim[:1]):
            bay.poly([(*a,eave+.66),(*b,eave+.66),(0,1.05,eave+4.0)],accent,ROOF)
        bay.round(0,1.05,eave+3.88,.14,.71,5,BRASS)
    elif i in (1,3,5,8):
        z=eave+.4
        for k in (-1,1):
            a,b=(k*3.44,z),(0,z+2.68)
            bay.poly([(k*3.44,-1.9,z),(k*3.44,6,z),(0,6,z+2.68),(0,-1.9,z+2.68)][::k],ROOF)
            bay.stroke(*a,*b,-1.95,.31,trim)
            bay.stroke(k*2.82,z,0,z+2.2,-1.952,.12,accent)
        bay.poly([(-3.45,-1.89,z),(3.45,-1.89,z),(0,-1.89,z+2.68)],tint(wall,.81),wall)
        bay.poly([(3.45,6,z),(-3.45,6,z),(0,6,z+2.68)],wall)
        bay.panel(0,-1.935,z-.04,6.9,.2,trim)
        for radius,col,y in [(.64,trim,-1.95),(.48,accent,-1.98)]:
            bay.poly([(radius*cos(j*pi/4),y,z+1+radius*sin(j*pi/4)) for j in range(8)],col)
        for j in range(3):
            bay.panel(0,-2,z+.76+.2*j,.66,.055,trim)
    else:
        bay.box(0,-1.88,eave+.34,6.52,3,.48,trim)
        bay.box(0,-1.9,eave+.78,6.66,3,.17,accent)
        for x in (-2.9,0,2.9):bay.box(x,-1.84,eave+.95,.44,.48,.51,trim,faces='flrtk')

    for a,b in ((edge[0],edge[1]),(edge[-2],edge[-1])):
        side,v=bay.edge(a,b)
        side.panel(0,-.035,-1,.46,floor+.97,accent)
        side.panel(0,-.06,-1,.35,floor+.93,trim)
    if floor>2:
        bay.panel(0,-1.644,-.55,2.8,2.53,accent)
        bay.panel(0,-1.671,-.54,2.5,2.35,tint(trim,.8),trim)
        for j in range(5): bay.panel(0,-1.702,.15+j*.34,2.5,.044,tint(trim,.57))
    else:
        bay.panel(0,-1.65,.27,2.17,.72,accent)
        for x in (-.58,0,.58):bay.panel(x,-1.68,.38,.49,.48,NAVY)
    # Front steps, porch, railings and entry.
    p=f.sub(-sign*3.24,0)
    for j in range(1,n):
        for x in (-.89,.89):window(p,x,floor+j*dz+.54,1.23,2.25,trim)
    p.panel(0,-.05,floor,3.71,3.15,tint(accent,.97),tint(accent,.44))
    p.panel(0,-.09,floor,2.1,2.96,trim)
    p.panel(0,-.13,floor,1.71,2.47,door)
    p.panel(0,-.14,floor+2.56,1.71,.29,GLASS)
    for x in (-.39,.39):
        p.panel(x,-.16,floor+1,.57,1.22,NAVY,GLASS)
        p.panel(x,-.16,floor+.23,.57,.55,tint(door,.7))
    p.panel(.59,-.2,floor+.83,.14,.14,BRASS)
    p.panel(0,-.194,floor+.82,.62,.1,BRASS)
    for x in (-1.48,1.48):
        p.box(x,-.44,floor+1.77,.24,.34,.49,'ffd38b',CREAM,faces='flrtb')
        for k in (1.7,2.25):
            p.box(x,-.47,floor+k,.32,.38,.12,accent,faces='flrtb')
    p.box(0,-1.29,floor+2.98,3.67,1.29,.31,trim,faces='flrtb')
    p.panel(0,-1.32,floor+3.12,3.67,.09,accent)
    h=floor/10
    p.panel(0,-3.31,-3,2.4,3,tint(STONE,.48),STONE)
    for j in range(10):
        y=-3.31+j*.244
        p.panel(0,y,j*h,2.4,h,tint(STONE,.73),STONE)
        p.slab(0,y,(j+1)*h,2.4,.244,CREAM)
    p.box(0,-.87,-3,2.4,.87,3+floor,STONE,faces='lrt')
    for k in (-1,1):
        x=1.26*k
        p.box(x,-3.36,-3,.27,.27,4,accent,faces='flrtk')
        p.box(x,-3.4,.94,.37,.36,.15,trim,faces='flrtkb')
        p.box(x,-1.19,-3,.31,.32,floor+6,trim,faces='flrk')
        p.box(x,-1.24,floor+2.57,.46,.46,.29,accent)
        for a in (-1,1):
            xx=x+a*.117
            p.poly([(xx,-3.22,-3),(xx,-1,-3),(xx,-1,floor+.75),(xx,-3.22,.68)][::a],tint(wall,.62),wall)
        p.poly([(x-.134,-3.22,.68),(x+.134,-3.22,.68),(x+.134,-1,floor+.75),(x-.134,-1,floor+.75)],trim)
    g.finish()


# Hand-lettered sign glyphs. Strokes are defined on a 5 by 5 grid.
FONT={
    'A':'0004044444400242','B':'00040444444040000242',
    'C':'440404000040','D':'0004043443410030','E':'0004044400400232',
    'F':'000404440232','G':'00040444004040422242','H':'000440440242',
    'I':'004020240444','J':'0444404400400001','K':'000402440240',
    'L':'00040040','M':'0004404404222244','N':'000404404044',
    'O':'0004044444404000','P':'0004044444424202','R':'00040444444242022240',
    'S':'44040402024242404000','T':'04442024','U':'040000404044',
    'V':'04202044','X':'04400044','Y':'042222442220','Z':'044400440040'
}


def label(f,text,x,y,z,h,c):
    u=h/5
    for n,ch in enumerate(text):
        xx=x+(n-(len(text)-1)/2)*u*6
        glyph=FONT.get(ch,'')
        for j in range(0,len(glyph),4):
            a,b,d,e=[int(k) for k in glyph[j:j+4]]
            if (a,b)==(d,e):continue
            if a==d:
                f.panel(xx+(a-2)*u,y,z+min(b,e)*u,u*.94,(abs(e-b)+1)*u,c)
            elif b==e:
                f.panel(xx+(a+d-4)*.5*u,y,z+b*u,(abs(a-d)+1)*u,u*.94,c)
            else:
                f.stroke(xx+(a-2)*u,z+(b+.5)*u,xx+(d-2)*u,z+(e+.5)*u,y,u,c)


def disc(f,x,y,z,r,c,n=10):
    f.poly([(x+cos(j*2*pi/n)*r,y,z+sin(j*2*pi/n)*r) for j in range(n)],c)


def storefront(f,x,z,w,name,awning,sign,light,canopy=True):
    p=f.sub(x,0)
    p.panel(0,-.048,z,w,4.8,sign,NAVY)
    p.panel(0,-.077,z+.49,w-.62,3.05,'4b8191',NAVY)
    p.panel(0,-.095,z+.44,w-.45,.24,STONE)
    for k in (-1,1):
        p.box(k*(w/2-.17),-.23,z,.33,.25,4.57,CREAM,faces='flr')
        p.panel(k*w*.31,-.127,z+.65,.11,2.88,CREAM)
        p.panel(k*.98,-.127,z,.12,3.5,CREAM)
        p.panel(k*w*.31,-.136,z+2.72,w*.3,.09,'ffd785')
        for j in range(5):
            x=k*(1.42+j*.76)
            p.panel(x,-.117,z+.68,.69,p.g.rand.uniform(.25,.93),p.g.rand.choice([awning,'ad7155',BRASS,'6eabb4']))
        # A glint in each pane, and hand-painted window displays.
        p.stroke(k*4.25-.38,z+1.42,k*4.25+.38,z+2.51,-.153,.19,'568092')
        p.stroke(k*4.25+.01,z+1.42,k*4.25+.77,z+2.51,-.153,.095,'568092')
        if name=='RECORDS':
            disc(p,k*2.3,-.158,z+1.94,.68,'1c2334',14)
            disc(p,k*2.3,-.186,z+1.94,.28,light)
            disc(p,k*2.3,-.21,z+1.94,.063,CORAL)
        elif name=='CINEMA':
            p.panel(k*2.3,-.168,z+.88,1.33,1.72,CREAM)
            p.panel(k*2.3,-.2,z+.97,1.17,1.54,CORAL,BRASS)
            disc(p,k*2.3,-.23,z+1.93,.38,CREAM)
            p.panel(k*2.3,-.26,z+1.09,1.01,.23,NAVY)
        elif name=='SURF':
            for j in (-1,1):
                x=k*2.3+j*.31
                p.poly([(x-.23,-.21,z+.73),(x+.23,-.21,z+.73),
                        (x+.23,-.21,z+1.67),(x,-.21,z+2.58),(x-.23,-.21,z+1.67)],
                        'f8754a' if j>0 else BRASS,CREAM)
                p.panel(x,-.23,z+.73,.042,1.73,CREAM)
        elif name=='MARKET':
            for j in range(4):
                x=k*(1.41+.54*j)
                p.panel(x,-.163,z+.73,.52,.53,'bc7c52')
                disc(p,x,-.192,z+1.33,.27,'c2d753' if j%2 else 'f55c32',6)
        elif k<0:
            p.panel(k*2.3,-.16,z+1.61,1.82,.74,CORAL)
            p.panel(k*2.3,-.19,z+1.66,1.69,.63,NAVY)
            label(p,'OPEN',k*2.3,-.224,z+1.84,.29,'ffb680')
        else:
            p.panel(k*2.3,-.16,z+.79,1.49,1.63,STONE)
            p.panel(k*2.3,-.19,z+.87,1.31,1.47,'274e50')
            title={'MOTEL':'RATES','BOOKS':'SALE'}.get(name,'MENU')
            label(p,title,k*2.3,-.216,z+1.97,.19,CREAM)
            for r in range(4):
                p.panel(k*2.3,-.216,z+1.1+.2*r,.95,.053,STONE)
    p.panel(0,-.156,z,1.86,2.99,sign)
    p.panel(0,-.186,z+.2,1.62,2.53,GLASS,NAVY)
    p.panel(0,-.21,z,.09,2.94,CREAM)
    p.panel(0,-.227,z+1.08,.59,.095,BRASS)
    if canopy:
        seg=16
        p.slab(0,-1.71,z+2.88,w,1.6,tint(awning,.68),True)
        for j in range(seg):
            a,b=-w/2+j*w/seg,-w/2+(j+1)*w/seg
            c=awning if j%2==0 else CREAM
            p.panel((a+b)/2,-1.71,z+2.88,b-a,.32,tint(c,.76),c)
            p.poly([(a,-1.71,z+3.2),(b,-1.71,z+3.2),(b,-.19,z+3.96),(a,-.19,z+3.96)],c)
        for k in (-1,1):p.poly([(k*w/2,-1.71,z+3.2),(k*w/2,0,z+3.2),(k*w/2,0,z+3.96)][::k],awning)
    else:
        p.box(0,-1.82,z+3.2,w,1.82,.64,awning)
        p.panel(0,-1.854,z+3.33,w,.19,light)
    p.box(0,-.4,z+3.85,w,.42,1.51,sign,faces='flrtb')
    p.panel(0,-.47,z+5.17,w,.1,light)
    p.panel(0,-.47,z+3.95,w,.1,light)
    label(p,name,0,-.51,z+4.16,.91,light)


def shop(i,low):
    g=Geometry(f'Shop{i}')
    f=Plane(g,0,-6)
    name,wall,awn,sign,light,levels=[
        ('CAFE','f4ce93','ce4f39','22686c',CREAM,1),
        ('RECORDS','b55942','373040','b12d37','ffdd57',2),
        ('MARKET','e8d89f','378863','265846',CREAM,1),
        ('SURF','77b8c3','259698','076687','ffe66d',0),
        ('MOTEL','eebba4','a64750','3c5870','ffca66',2),
        ('CINEMA','e4c890','bc4034','6b2f3d','ffda77',1),
    ][i-1]
    h=5.85+levels*3.54
    f.box(0,0,-3,11.55,13.4,h+3,tint(wall,.72),wall,faces='flrtk')
    if low:
        f.slab(0,0,h+.17,11.55,13.4,ROOF)
        f.panel(0,-.23,h-.26,11.55,.43,sign)
        f.panel(0,-.26,.39,11.28,3.2,GLASS,NAVY)
        f.panel(0,-.4,3.56,11.5,1.8,sign,mix(sign,light,.33))
        for j in range(levels):
            for x in (-4.22,-1.4,1.4,4.22):
                f.panel(x,-.15,6.14+3.54*j,1.87,2.25,mix(GLASS,CREAM,.29),GLASS)
        for side in (f.sub(-5.78,6.7,0,-1),f.sub(5.78,6.7,0,1)):
            side.panel(0,-.16,1.85,11.6,2.73,mix(wall,sign,.63))
        if i in (2,5,6):
            f.box(0,-1.82,3.2,11.55,1.82,.64,awn,faces='flrt')
            f.box(-4.82 if i==2 else 4.82,-1.88,5.36,.48,1.92,6.93,awn,faces='flrt')
        else:
            c=mix(awn,CREAM,.46)
            f.panel(0,-1.71,2.88,11.54,.32,c)
            f.poly([(-5.77,-1.71,3.2),(5.77,-1.71,3.2),(5.77,-.19,3.96),(-5.77,-.19,3.96)],c)
        if i==4:f.box(0,.39,h+.86,6.1,.27,2.23,light,faces='fk')
        if i==6:f.panel(0,-.67,5.37,3.67,5.01,mix(CREAM,awn,.32))
        return g.finish()
    f.box(0,-.18,h-.33,11.92,13.75,.25,CREAM)
    f.box(0,-.14,h-.11,11.87,13.72,.34,sign)
    f.slab(0,.13,h+.25,11.25,13.06,ROOF)
    service_walls(f,11.55,13.4,levels,5.85,3.54,CREAM,wall)
    vent(f,-3,6,h+.26)
    vent(f,2.4,9,h+.26)
    storefront(f,0,0,11.54,name,awn,sign,light,i in (1,3,4))
    for j in range(levels):
        z=5.45+3.54*j
        for x in (-4.22,-1.4,1.4,4.22):
            window(f,x,z+.69,1.87,2.25,CREAM,2)
        f.panel(0,-.063,z,11.5,.12,tint(wall,.67))
    if i in (5,6,2):
        x=-4.82 if i==2 else 4.82
        f.box(x,-1.88,5.36,.48,1.92,6.93,awn)
        for side in (-1,1):
            p=f.sub(x+side*.241,-1.04,0,side)
            p.panel(0,-.026,5.55,1.41,6.55,sign)
            for j,l in enumerate(name):
                d=6.54/len(name)
                label(p,l,0,-.077,12.02-(j+1)*d+.16,d*.74,light)
    if i==6:
        for x in (-1.91,-.96,0,.96,1.91):
            f.box(x,-.42,5.37,.66,.47,(5.74-abs(x)*.89),CREAM,faces='flrtk')
            f.panel(x,-.475,5.58,.24,5.31-abs(x)*.89,awn)
    if i==4:
        for k in (-1,1):
            f.box(k*2.15,.58,h+.25,.15,.15,2.45,NAVY)
        f.box(0,.39,h+.86,6.1,.27,2.23,light)
        label(f,name,0,.27,h+1.51,1.08,sign)
    # Faded painted signs on matching side walls visible at block corners.
    for side in [f.sub(-5.78,6.7,0,-1),f.sub(5.78,6.7,0,1)]:
        side.panel(0,-.031,.64,12.21,4.67,tint(wall,.63),wall)
        side.panel(0,-.062,1.85,11.6,2.73,mix(wall,sign,.86))
        side.panel(0,-.11,4.62,11.6,.12,light)
        side.panel(0,-.11,1.66,11.6,.12,light)
        label(side,name,0,-.145,2.55,1.32,mix(wall,light,.84))
    g.finish()


def apartment(i,low):
    g=Geometry(f'Apartment{i}')
    f=Plane(g,0,-10.1)
    color,trim,accent,n,name=[
        ('bd6a51','f1d3aa','33334a',5,'PIZZA'),
        ('eab880','fff1d1','90634f',6,'GRILL'),
        ('a2ccca','fff9e5','276264',4,'DELI'),
        ('d79889','ffedc8','79354a',7,'BOOKS')][i-1]
    w,d=22.68,21.58
    dz=3.38
    h=5.58+dz*n
    f.box(0,0,-3,w,d,h+3,tint(color,.74),color,faces='flrtk')
    if low:
        f.slab(0,0,h+.14,w,d,ROOF)
        f.box(1.54,11,h+.16,6,6.18,3.84,tint(color,.82),faces='flrtk')
        f.panel(0,-1.8,3.18,w,2.19,mix(accent,trim,.22))
        for s,width in walls(f.sub(0,d/2),corners(w,d,0)):
            s.panel(0,-.17,.57,width-.42,3.81,GLASS,NAVY)
            s.panel(0,-.25,h-.56,width,.81,accent,trim)
            for j in range(n):
                s.panel(0,-.15,6.07+dz*j,width-1.37,2.11,mix(GLASS,trim,.3),GLASS)
            for j in range(5):
                s.panel((j-2)*width/6,-.32,5.56,1.37,h-6.17,color)
        return g.finish()
    f.box(0,-.22,5.25,w+.44,d+.44,.33,trim)
    f.box(0,-.26,h-.62,w+.52,d+.52,.28,accent)
    f.box(0,-.39,h-.34,w+.78,d+.78,.46,trim)
    f.box(0,-.25,h+.12,w+.5,d+.5,.45,color)
    f.slab(0,0,h+.61,w,d,ROOF)
    f.box(1.54,11,h+.63,6,6.18,3.37,tint(color,.82),faces='flrtk')
    for a in (-1,1):vent(f,7*a,14,h+.61)
    for k in (-1,1):
        storefront(f,k*5.67,0,11.31,name if k==1 else ('CAFE' if i%2 else 'COFFEE'),accent,accent,CREAM,i%2==1)
    for k,(side,width) in enumerate([(f,w),(f.sub(w/2,d/2,0,1),d),
                  (f.sub(0,d,-1,0),w),(f.sub(-w/2,d/2,0,-1),d)]):
        if k:
            side.panel(0,-.036,-3,width,8.15,tint(accent,.75),trim)
            for x in (-7.5,-2.5,2.5,7.5):
                side.panel(x,-.09,.68,3.66,3.58,GLASS,NAVY)
                side.panel(x,-.12,.68,.17,3.58,trim)
        for z in range(n):
            y=5.58+dz*z
            for x in range(6):
                xx=(x-2.5)*width/6
                window(side,xx,y+.45,2.31,2.01,trim,0)
                if k==0:
                    side.panel(xx,-.084,y+.45,.11,2.01,trim)
                    side.panel(xx,-.084,y+1.92,2.31,.1,trim)
            if i in (2,3):
                side.panel(0,-.084,y-.14,width,.22,trim)
        if i==4:
            for j in range(7):
                side.box((j-3)*width/6,-.16,5.61,.46,.17,h-6.26,trim,faces='flr')
    if i in (1,4):
        # Stepped iron fire escape across the center window pair.
        for j in range(n):
            z=5.83+j*dz
            f.box(0,-1.47,z,6.3,1.47,.15,accent)
            for hh in (.36,.72,1.08):f.panel(0,-1.48,z+hh,6.3,.084,accent)
            for x in range(-5,6):f.panel(x*.622,-1.482,z,.075,1.16,accent)
            if j<n-1:
                for x in (-.49,.49): f.stroke(x-1.74,z,x+1.74,z+dz,-1.39,.17,accent)
                for r in range(9):f.panel(-1.69+.398*r,-1.394,z+r*.386,1.04,.084,accent)
    if i==3:
        for j in range(n):
            for x in (-7.47,7.47):
                z=5.66+dz*j
                f.box(x,-1.63,z,6.83,1.63,.27,trim)
                f.box(x,-1.6,z+.27,6.72,.17,.78,accent)
                f.panel(x,-1.649,z+.83,6.7,.12,trim)
    g.finish()


def corners(w,d,c):
    a,b=w*.5,d*.5
    if not c:return [(-a,-b),(a,-b),(a,b),(-a,b)]
    return [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),
            (a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]


def walls(f,shape):
    for a,b in zip(shape,shape[1:]+shape[:1]):
        yield f.edge(a,b)


def distant_tower(f,i,wall,base,sky,detail,tiers):
    lobby=corners(21.8,21.8,1.5 if i in (1,2,4) else 0)
    f.ring(lobby,-3,9.25,mix(wall,GLASS,.68),GLASS,True)
    z=6.25
    for count,w,d,c in tiers:
        dz=3.72
        shape=corners(w,d,0 if i==1 else c)
        total=dz*count
        lo=mix(base,sky,min(1,(z-6.25)/80))
        hi=mix(base,sky,min(1,(z+total-6.25)/80))
        for side,length in walls(f,shape):
            if i in (1,6):
                side.panel(0,0,z,length,total,lo,hi)
                for j in range(count):
                    side.panel(0,-.29,z+j*dz,length,.92 if i==1 else 1.25,wall)
                slots=round(length/2.4)
                for j in range(slots+1):
                    side.panel((j/slots-.5)*(length-.74),-.52,z,.74,total+.42,wall)
            elif i in (2,3):
                side.panel(0,0,z,length,total,lo,hi)
                # Long reflections and dark reveals survive at skyline scale.
                for j in (-1,1):
                    side.panel(length*j*.28,-.34,z,length*.17,total,tint(lo,.85),tint(hi,1.09))
                if length>8:
                    for j in range(0,count,4):
                        side.panel(0,-.49,z+dz*j,length,.47,mix(lo,hi,j/count))
            elif i==4:
                side.panel(0,0,z,length,total,lo,hi)
                for j in range(count):
                    side.panel(0,-.41,z+dz*j,length,1.29,wall)
            else:
                side.panel(0,0,z,length,total,lo,hi)
                for j in range(3):
                    z0=z+j*total/3
                    side.panel(0,-.31,z0,length,.9,detail)
                    for k in (-1,1):
                        side.stroke(-k*10,z0+.41,k*10,z0+total/3,-.38,1,detail)
                for k in (-1,1):
                    side.panel(k*(length/2-.54),-.55,z,1.18,total,detail)
        z+=total
        f.ring(corners(w+1.14,d+1.14,0 if i==1 else c),z-.39,.84,wall,detail,True)
    f.box(0,-3.3,z+.45,7,6.6,3.18,detail,faces='flrtk')
    if i in (1,3,5):
        f.box(0,-2,z+3.61,4,4,2.4,wall,faces='flrtk')
        f.round(0,0,z+6,.39,10.5,4,CREAM)
    f.g.finish()


def tower(i,low):
    g=Geometry(f'Tower{i}')
    f=Plane(g)
    # Each tier specifies the floor count, width, depth and corner chamfer.
    wall,base,sky,detail,tiers=[
       ('efdbb3','364153','8199a3','c6a179',[(10,22,22,1.2),(8,18,19,1.2),(4,14,15,1.15),(3,10,10,1)]),
       ('b6d6e4','214261','80c5df','6a95b0',[(28,22.6,22.6,4)]),
       ('9b643f','382c34','b67154','d8a470',[(14,22,22,0),(6,18,18,0)]),
       ('ded7c8','334051','7990a0','7d6d65',[(12,21.4,21.4,3.5)]),
       ('a0b6bc','273c54','52819e','dbe8e8',[(21,21,21,0)]),
       ('f6d4b0','4e3f54','9895a5','db9975',[(8,22,22,0),(5,22,15,0),(3,22,9,0)]),
    ][i-1]
    if low:return distant_tower(f,i,wall,base,sky,detail,tiers)
    lobby=corners(21.8,21.8,1.5 if i in (1,2,4) else 0)
    f.ring(lobby,-3,3.76,tint(wall,.49),wall)
    f.ring(lobby,.76,5.24,GLASS,NAVY,True)
    for s,d in walls(f,lobby):
        if d<4:continue
        width=d/7
        for j in range(-3,4):
            x=j*width
            s.panel(x,-.055,4.6,width-.16,.12,BRASS)
            s.box(x+width*.5-.23,-.49,.01,.45,.5,6.12,wall,faces='flr')
            s.panel(x,-.058,.76,.13,5.23,wall)
        s.panel(0,-.15,-.1,4.81,4,detail)
        s.panel(0,-.2,0,4.49,3.7,NAVY,base)
        for x in (-1.06,0,1.06):
            s.panel(x,-.23,0,.09,3.71,wall)
        s.box(0,-1.02,3.9,6.78,1.05,.31,wall)
        s.panel(0,-1.054,3.96,6.7,.11,detail)
    z=6.25
    f.ring(corners(23.6,23.6,1.85 if i in (1,2,4) else 0),z-.25,.7,wall,detail,True)
    for count,w,d,c in tiers:
        dz=3.72
        shape=corners(w,d,c)
        total=count*dz
        for side,length in walls(f,shape):
            # Low-slung horizon and sky bounce in facade glass.
            lo=mix(base,sky,min(1,(z-6.25)/80))
            hi=mix(base,sky,min(1,(z+total-6.25)/80))
            side.panel(0,0,z,length,total,lo,hi)
            for j in range(count):
                tone=mix(lo,hi,j/count)
                band=wall if i in (1,4,6) else mix(tone,wall,.29)
                side.panel(0,-.085,z+j*dz,length,[.92,.37,.56,1.29,.3,1.25][i-1],band,tint(band,.81))
                if i in (2,4):
                    side.panel(0,-.051,z+j*dz+dz-.34,length,.34,tint(tone,.68))
            if length<3:
                side.panel(0,-.11,z,length,total,wall)
                continue
            if i in (1,6):
                num=round(length/2.4)
                for j in range(num+1):
                    x=(j/num-.5)*(length-.54)
                    side.box(x,-.49,z,.53,.5,total+.46,wall,faces='flrt')
                    side.panel(x,-.545,z+total-1.59,.32,1.16,detail)
            elif i in (2,3):
                num=round(length/1.67)
                for j in range(num):
                    x=((j+.5)/num-.5)*length
                    side.panel(x,-.043,z,length/num-.11,total,
                               tint(lo,g.rand.uniform(.81,1.14)),tint(hi,g.rand.uniform(.91,1.1)))
                    side.panel(x+length/num*.5-.05,-.117,z,.1,total,detail)
            elif i==4:
                for j in range(1,round(length/2)):
                    x=((j/round(length/2))-.5)*length
                    side.panel(x,-.05,z,.16,total,GLASS)
            elif i==5:
                for j in range(1,9):
                    side.panel(j*length/9-length*.5,-.055,z,.16,total,detail)
                for j in range(3):
                    basez=z+j*total/3
                    side.panel(0,-.125,basez,length,.89,detail)
                    for k in (-1,1):
                        side.stroke(-k*10,basez+.41,k*10,basez+total/3,-.16,.94,detail)
                for k in (-1,1):
                    side.box(k*(length/2-.54),-.64,z,1.18,.72,total,detail,faces='flrt')
        z+=total
        f.ring(corners(w+1.14,d+1.14,c),z-.39,.84,wall,detail,True)
        f.poly([(x,y,z+.49) for x,y in shape],ROOF)
    f.box(0,-3.3,z+.45,7,6.6,3.18,detail,wall,faces='flrtk')
    if i in (1,3,5):
        f.box(0,-2,z+3.61,4,4,2.4,wall,faces='flrtk')
        f.round(0,0,z+6,.36,6,6,detail)
        f.round(0,0,z+12,.14,4,6,CREAM)
        f.round(0,0,z+16,.3,.6,6,CORAL)
    else:
        vent(f,-6,-.8,z+.52)
        vent(f,5,-.8,z+.52)
    g.finish()


def build(low=False):
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    for fn,count in [(victorian,8),(shop,6),(apartment,4),(tower,6)]:
        for i in range(1,count+1):fn(i,low)
    for obj in scene.objects:
        sx,sy=(12,16) if obj.name.startswith(('House','Shop')) else (24,24)
        for v in obj.data.vertices:
            assert abs(v.co.x)<=sx/2+.001 and abs(v.co.y)<=sy/2+.001,(obj.name,tuple(v.co))
    export_path=OUT.with_stem('architecture-low') if low else OUT
    bpy.ops.export_scene.gltf(filepath=str(export_path),export_format='GLB',
                              export_vertex_color='ACTIVE',export_texcoords=True,
                              export_animations=False,export_yup=True,export_cameras=False)


if __name__=='__main__':
    build()
    build(low=True)
