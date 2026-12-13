"""Blender 5 asset generator. Run with blender -b -t 4 -P tools/landmarks.py.

Each local mesh stands alone at Blender's origin with Z up, and +Y points in
the direction of travel. Blender's glTF conversion makes those +Y and -Z.
"""
import random
from functools import lru_cache
from math import sin, cos, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
OUTPUT = Path(__file__).resolve().parent.parent / "public/models/landmarks.glb"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

mat = bpy.data.materials.new("Paint")
if not mat.node_tree:
    mat.use_nodes = True
shading = mat.node_tree.nodes.get("Principled BSDF")
shading.inputs['Roughness'].default_value = 0.79
attr = mat.node_tree.nodes.new('ShaderNodeVertexColor')
attr.layer_name = 'Color'
mat.node_tree.links.new(attr.outputs['Color'], shading.inputs['Base Color'])

verts, faces, colors = [], [], []


@lru_cache(maxsize=None)
def rgb(code):
    return tuple(int(code[i:i+2], 16)/255 for i in (0, 2, 4)) + (1,)


def face(pts, color):
    n = len(verts)
    verts.extend(pts)
    idx = tuple(range(n, len(verts)))
    faces.append(idx)
    colors.extend(rgb(color) * len(pts))


def mesh(name):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    assert not data.validate(), f"Invalid object {name}"
    data.materials.append(mat)
    data.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    layer = data.color_attributes['Color']
    layer.data.foreach_set('color_srgb', colors)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    print(f"{name:15} {sum(len(f)-2 for f in faces):6} triangles")
    verts.clear()
    faces.clear()
    colors.clear()


def panel(x,y,z,w,h,col,s=1):
    """A facade detail with normal (0,s,0). All exported materials are double-sided."""
    face([(x+s*u*w/2,y,z+v*h/2) for u,v in [(1,-1),(-1,-1),(-1,1),(1,1)]],col)


def post(x,y,z,w,h,col):
    """Distant verticals use two intersecting, double-sided quads."""
    panel(x,y,z,w,h,col)
    face([(x,y+u*w/2,z+v*h/2) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],col)


def loft(bot, top, col, caps=True):
    if caps:
        face(bot[::-1], col)
        face(top, col)
    for i in range(len(bot)):
        face((bot[i-1], bot[i], top[i], top[i-1]), col)


def rect(x, y, z, w, d, corner=0):
    a, b = w * 0.5, d * 0.5
    if corner:
        p, q = a - corner, b - corner
        return [(x+i, y+j, z) for i,j in [(-p,-b),(p,-b),(a,-q),(a,q),(p,b),(-p,b),(-a,q),(-a,-q)]]
    return [(x-a,y-b,z), (x+a,y-b,z), (x+a,y+b,z), (x-a,y+b,z)]


def box(x, y, z, w, d, h, col, corner=0):
    loft(rect(x,y,z-h/2,w,d,corner), rect(x,y,z+h/2,w,d,corner), col)


def frustum(x,y,z1,z2,w1,d1,w2,d2,col,corner=0):
    loft(rect(x,y,z1,w1,d1,corner), rect(x,y,z2,w2,d2,corner), col)


def circle(x,y,z,r,n=8,ang=0):
    return [(x+r*cos(i*tau/n+ang), y+r*sin(i*tau/n+ang), z) for i in range(n)]


def cyl(x,y,z1,z2,r,col,n=8,r2=None,ang=0,caps=True):
    loft(circle(x,y,z1,r,n,ang), circle(x,y,z2,r if r2 is None else r2,n,ang), col, caps)


def beam(a,b,w,col,d=None,rounds=0,end=1,cap=True):
    """Oriented beam. For horizontal beams width faces up, depth is transverse."""
    a,b = Vector(a),Vector(b)
    normal = (b-a).normalized()
    u = normal.orthogonal() if abs(normal.z) > 0.999 else Vector((0,0,1)).cross(normal)
    u.normalize()
    v = normal.cross(u)
    if rounds:
        offsets = [(u*cos(tau*i/rounds) + v*sin(tau*i/rounds))*w/2 for i in range(rounds)]
    else:
        offsets = [(u*i*(d or w)+v*j*w)/2 for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    loft([a+off for off in offsets], [b+off*end for off in offsets], col, cap)


def bridge():
    vermilion, red, dark, orange = "EC482C", "D43822", "963025", "F9673E"
    amber, white, stone = "FFC145", "FFF2D6", "837C75"
    # The road surface is the local XY plane. Continuous lane edge and center lines.
    box(0,0,-.38,22,640,.76,'545563')
    box(0,0,-1.85,18.8,640,2.7,dark)
    for s in [-1,1]:
        for x, width, color in [(.19,.146,amber),(7.4,.14,white)]:
            face(rect(s*x,0,.026,width,640),color)
        for y in range(-315,320,10):
            face(rect(s*3.9,y,.026,.155,4.8), white)
        box(s*9.5,0,.105,3,640,.21,'BFA594')
        box(s*8.1,0,.205,.2,640,.18,'E1CEAA')
        # The outer edge exposes the under-deck diagonal truss.
        for z,w,h,c in [(-.35,.9,.85,red),(-3.9,.8,.55,red),(-2,.26,.26,vermilion)]:
            box(s*10.7,0,z,w,640,h,c)
        for i in range(80):
            y = -320+8*i
            for a,b in [(y,y+4),(y+8,y+4)]:
                beam((s*10.7,a,-3.9),(s*10.7,b,-.42),.4,vermilion,.36,cap=False)
            box(s*10.72,y+4,-2,.38,.28,3.8,red)
        # Two open sidewalks, art deco guardrails and curbs.
        for x in [8.25,10.8]:
            for z,w,t,c in [(.38,.17,.27,red),(1.18,.15,.12,vermilion),(.78,.08,.075,red)]:
                box(x*s,0,z,w,640,t,c)
            for j in range(-318,320,4):
                post(x*s,j,.76,.154,.97,red)

    for y in (-170,170):
        # Piers under the waterline, stepped concrete shoulders and ribbed towers.
        box(0,y,-43,36,19,40,stone,3.5)
        box(0,y,-23,32,16,4,'9D9787',2)
        box(0,y,-20.9,31.8,16.1,.7,'C9BD9C',2)
        for s in [-1,1]:
            x = 10.9*s
            box(x,y,-19,8.1,10,4,'AC9682',.5)
            frustum(x,y,-17,0,6.9,8.4,5.1,6.6,red,.44)
            frustum(x,y,-1,94,5,6.7,4.15,5.65,vermilion,.43)
            for t in [-1,1]:
                # Vertical strips on all four tower faces.
                for j in [-1,1]:
                    a = (x+j*1.55,y+t*3.32,0)
                    b = (x+j*1.36,y+t*2.79,93.9)
                    beam(a,b,.48,orange,.44)
                    beam((x+t*2.48,y+j*2.14,0),(x+t*2.04,y+j*1.92,94),.4,red,.38)
                for z in range(4,92,4):
                    r = 3.35 - z*.0056
                    panel(x,y+t*(r+.031),z,2.81,.105,red,t)
                for z in [29,55,78,91]:
                    r = 3.35-z*.0056
                    box(x,y+t*r,z,2,.18,2.8,dark)
                    for j in range(-1,2):
                        box(x+j*.52,y+t*(r+.1),z,.13,.18,2.65,vermilion)
            for z,w,d,h,c in [(1,5.45,7.12,2,red),(93.6,4.7,6.5,1.2,red),(94.55,4.35,5.9,.9,orange),(95.6,3,4.8,1.4,red)]:
                box(x,y,z,w,d,h,c,.2)
            cyl(x,y,96.25,96.8,.55,"3E4245")
            cyl(x,y,96.8,97.42,.39,"FF8E45",8,.25)
        # Five tapered portals above the deck and one below.
        for z in [-14,20,39,57,74,90.7]:
            w = 18.4
            box(0,y,z,w,3.6,3.9,red)
            box(0,y,z,w,4.24,2.82,vermilion)
            for t in [-1,1]:
                box(0,y,z+1.9*t,w,4.98,.48,orange if t>0 else red)
                for j in range(-7,8):
                    panel(j,y+t*2.148,z,.105,2.8,red,t)
                for s in [-1,1]:
                    beam((s*9.2,y,z+4.55*t),(s*5.01,y,z+.6*t),1.48,red,3.8)
                    beam((s*9.2,y,z+3.55*t),(s*6.1,y,z+.75*t),1.8,vermilion,3.9)
        box(0,y,-5.6,24,6,4.5,red)
        box(0,y,-7.6,23.6,6.4,.68,vermilion)

    # Main cables run in a continuous varying-height profile through the saddles.
    def height(y):
        u = abs(y)
        if u <= 170:
            return 7.7 + 85*(u/170)**2
        return 1.05 + 91.65*((320-u)/150)**1.67

    for s in [-1,1]:
        x = s*9.54
        for y in range(-320,320,5):
            beam((x,y,height(y)),(x,y+5,height(y+5)),1.1,vermilion,rounds=8,cap=False)
        for y in range(-315,320,7):
            if abs(abs(y)-170)<4:
                continue
            h = height(y)
            cyl(x,y,.2,h,.095,red,5,caps=False)
            box(x,y,h,1.3,.33,1.31,red)
            box(x,y,.69,.54,.53,.98,vermilion)
        for t in [-1,1]:
            box(s*10,t*315,1.05,3.6,10,2.28,'B7A799',.4)
            box(s*10,t*315,2.16,3.68,9.8,.28,stone,.4)
        for y in range(-300,320,24):
            # The suspension bridge has a distinct line of raked amber lamps.
            x = s*8.46
            cyl(x,y,.18,1.72,.28,red,6,.235)
            cyl(x,y,1.6,7,.14,vermilion,6,.104)
            beam((x,y,6.7),(x-1.36*s,y,7.57),.18,vermilion)
            beam((x,y,5.87),(x-.9*s,y,7.29),.12,red)
            box(x-1.45*s,y,7.56,1.25,.46,.22,red)
            box(x-1.56*s,y,7.4,.89,.36,.135,'FFE797')
    mesh('bridge')


def pyramid():
    stone, alabaster, shadow = "EFE0C9","FFF3DA","BFB1A7"
    pane, glass = "475E71","7195A0"
    # Plaza, inset glass lobby, and a ring of inverted V-braces.
    box(0,0,-3.8,32,32,8,shadow)
    box(0,0,.49,30.9,30.9,.55,stone)
    box(0,0,6,24,24,11,pane)
    for s in [-1,1]:
        for i in range(-2,3):
            x = 5.6*i
            for t in [-1,1]:
                beam((x+t*2.8,s*14,.73),(x,s*14,11),.87,stone,1.13)
                beam((s*14,x+t*2.8,.73),(s*14,x,11),.87,stone,1.13)
    box(0,0,10.85,29.3,29.3,1.36,alabaster)
    # Project the window ribbons onto each of the four converging faces.
    def width(z):
        return 14.59 - (z-11)*.096
    frustum(0,0,11,128,2*width(11),2*width(11),2*width(128),2*width(128),stone)
    for i in range(38):
        z = 11.95 + i*3.01
        n = int((width(z)-.37)/.85)
        for j in range(n):
            u = (j-(n-1)*.5)*1.7
            col = glass if (i*7+j*19)%5==0 else pane
            pts = [(u+x,-width(h)-.04,h) for x,h in [(-.64,z),(.64,z),(.64,z+1.98),(-.64,z+1.98)]]
            for _ in range(4):
                face(pts,col)
                pts = [(-b,a,c) for a,b,c in pts]
    # Two external elevator wings puncture opposite sloping faces.
    for s in [-1,1]:
        box(8.25*s,0,89,2.76,4.4,50,shadow)
        box(9.48*s,0,89,.9,4.65,50,alabaster)
        box(6.3*s,0,91,5.72,4.8,46,stone)
        for t in [-1,1]:
            box(s*8.45,t*2.43,95,.9,.15,37,"988A82")
        box(s*6.82,0,114.4,6.35,4.9,.84,alabaster)
    for h in [125,126.3,127.6]:
        box(0,0,h,width(h)*2+.5,width(h)*2+.5,.4,shadow)
    frustum(0,0,128,159,2*width(128),2*width(128),.55,.55,alabaster)
    for a in range(4):
        for j in [-1,0,1]:
            def pt(z,u):
                x = (.27+(159-z)*.1)
                return (x*u*cos(a*pi/2)+x*sin(a*pi/2),x*u*sin(a*pi/2)-x*cos(a*pi/2),z)
            beam(pt(128,j*.5),pt(158,j*.5),.093,shadow)
    cyl(0,0,159,160,.24,'FFB163',6)
    mesh('transamerica')


def salesforce():
    trim, white = "C6DDDE","EBF3EE"
    blue = ["5B879E","6A96A8","77A5B6","6893AA","89B3C1","6797AC"]
    box(0,0,-1.5,38,38,4.1,'BEC5BC',6)
    cyl(0,0,.5,9,16.7,'487181',24)
    for k in range(16):
        x,y = 17*cos(k*tau/16),17*sin(k*tau/16)
        cyl(x,y,.55,9.51,.48,white)
    def radius(z):
        return 18.76 - .000185*z*z
    for i in range(50):
        z = 8.8 + i*3.16
        lo = circle(0,0,z,radius(z),24)
        hi = circle(0,0,z+3.16,radius(z+3.16),24)
        for j in range(24):
            face((lo[j-1],lo[j],hi[j],hi[j-1]),blue[(j*11+i//7+i*j%4)%6])
        cyl(0,0,z,z+.33,radius(z)+.2,white,24,caps=False)
    for i in range(24):
        x,y = cos(i*tau/24), sin(i*tau/24)
        for z in range(9,166,16):
            r = radius(z)+.09
            z2 = min(z+16,166.86)
            q = radius(z2)+.09
            beam((x*r,y*r,z),(x*q,y*q,z2),.135,trim,cap=False)
    cyl(0,0,166.65,176,radius(166.65),'A0C4CA',24,12.5)
    for i in range(11):
        z = 166.8 + i*.88
        cyl(0,0,z,z+.45,13.91-i*.121,white,24,caps=False)
    mesh("salesforce")


def coit():
    white, stone, trim, glass = "FBECD0", "E9D8BC", "CDBEA7", "465567"
    cyl(0,0,-3.2,1.1,8.5,trim,16)
    cyl(0,0,1.1,6.8,7.9,stone,16)
    cyl(0,0,6.74,7.2,8.22,white,16)
    cyl(0,0,7.1,39,5.72,trim,16,4.25)
    for k in range(16):
        a = k*tau/16
        x,y = cos(a),sin(a)
        beam((5.65*x,5.65*y,7.15),(4.22*x,4.22*y,39.2),1.3,white,.76,end=.76)
        beam((7.84*x,7.84*y,2.7),(7.84*x,7.84*y,5.9),.92,glass,.19)
        beam((7.84*x,7.84*y,4.27),(8.03*x,8.03*y,4.27),.19,trim,1.18)
    cyl(0,0,38.8,40.1,4.95,stone,16)
    cyl(0,0,40.1,40.55,5.21,white,16)
    cyl(0,0,40.55,46.85,4.32,glass,24)
    for k in range(12):
        a = k*tau/12
        x,y = cos(a),sin(a)
        beam((4.72*x,4.72*y,40.55),(4.72*x,4.72*y,46.85),1.1,white,.78)
        for t in [-1,1]:
            beam((4.72*x,4.72*y,44.45),(4.72*x-t*1.22*y,4.72*y+t*1.22*x,46.5),.9,stone,.72)
    cyl(0,0,46.45,47.31,5.21,white,24)
    cyl(0,0,47.31,48,4.72,trim,24)
    mesh("coit")


def palm(lean):
    """Pinnate crowns with a folded midrib, lobed sides, and arching tips."""
    rng = random.Random(109+int(lean))
    h = 10.83 if lean else 8.8
    def trunk(t,r):
        return circle(2.24*(t*t*.56+t*.44)*lean, .29*sin(t*pi), h*t, r, 6)
    for n in range(9):
        t, t2 = n/9, (n+1)/9
        base = .39 if n==0 else .26 - .091*t
        top = .26-.091*t2
        loft(trunk(t-.009,base), trunk(t2,top), ["916246","AD7953","996847"][n%3],False)
        if n and n%2==0:
            loft(trunk(t-.01,base+.055),trunk(t+.02,base+.014),"CC9768",False)
    origin = Vector((2.24*lean,0,h))
    cyl(origin.x,0,h-.51,h+.2,.24,"645329",7,.43)
    hues = [("316954","407A4A"), ("498645","77A347"), ("669D4B","AAC84E")]
    for i in range(15):
        k = i//5
        a = i*2.4
        axis, side = Vector((cos(a),sin(a),0)), Vector((-sin(a),cos(a),0))
        length = [3.35,3.92,2.73][k] * rng.uniform(.86,1.14)
        rise = [1.74,1.94,2.58][k]
        droop = [3.6,2.48,.91][k]
        def pt(t,x=0):
            return origin + axis*length*t + side*x + Vector((0,0,rise*1.66*t-(droop+rise*.71)*t*t-abs(x)*.6))
        for s in [-1,1]:
            col = hues[k][int(s>0)]
            a0 = pt(0)
            b0 = pt(.28,s*.51)
            b1 = pt(.44,s*.65)
            b2 = pt(.38,s*.19)
            b3 = pt(.62,s*.55)
            b4 = pt(.69,s*.47)
            b5 = pt(.62,s*.19)
            b6 = pt(.87,s*.278)
            c = pt(.31)
            d = pt(.56)
            e = pt(.79)
            tip = pt(1)
            for pts in [(a0,b0,c),(c,b0,b1,b2),(c,b2,b3,d),(d,b3,b4,b5),(d,b5,b6,e),(e,b6,tip)]:
                face(pts if s<0 else pts[::-1],col)
    mesh("bentPalm" if lean else "palm")


def crown(x,y,z,w,d,h,base,mid,top,rng):
    a = rng.random()*pi
    def ring(z0,r):
        pts = []
        for i in range(6):
            t = i*pi/3+a
            q = r*rng.uniform(.9,1.1)
            pts.append((x+w*q*cos(t),y+d*q*sin(t),z+h*(z0+rng.uniform(-.12,.12))))
        return pts
    bot = ring(-.58,.74)
    widest = ring(.05,1)
    hi = ring(.75,.61)
    for i in range(6):
        face(((x,y,z-h),bot[i],bot[i-1]),base)
        face((bot[i-1],bot[i],widest[i],widest[i-1]),mid if i%2 else base)
        face((widest[i-1],widest[i],hi[i],hi[i-1]),mid)
        face(((x,y,z+h),hi[i-1],hi[i]),top)


def trees():
    palm(False)
    palm(True)
    bark = "755041"
    rng = random.Random(108)
    cyl(0,0,-.55,4.8,.47,bark,6,.19)
    for a in [0,2.2,4.35]:
        beam((0,0,1.94+a*.13),(1.68*cos(a),1.68*sin(a),5.1),.39,bark,rounds=5,end=.39)
        crown(1.52*cos(a),1.52*sin(a),4.92+a*.23,1.98,2,2.05,"36734C","6C9D4D","97B752",rng)
    crown(.22,-.2,6.14,2.55,2.34,2.55,"3E7848","79A248","B3C957",rng)
    mesh("tree")
    cyl(0,0,-.38,2.79,.23,bark,6,.155)
    for x,y,z,w,h in [(-.29,-.26,4,.9,2.9),(.38,.4,4.7,1,3.1),(0,0,6.58,1.01,3.51)]:
        crown(x,y,z,w,w,h,"204D42","437448","759743",rng)
    mesh("cypress")


def lamp():
    black, green, trim = "263B40", "496265", "738484"
    cyl(0,0,-.43,.18,.29,black,8)
    cyl(0,0,.18,.94,.215,green,6,.134)
    cyl(0,0,.92,1.1,.168,black,8)
    cyl(0,0,1.1,6.47,.097,green,7,.064)
    cyl(0,0,6.21,6.55,.123,black,8)
    # A ribbed metal gooseneck with a pale amber teardrop globe.
    p = (0,0,6.35)
    for y,z in [(-.28,7.04),(-.82,7.39),(-1.43,7.51),(-1.97,7.4),(-2.14,7.19)]:
        q = (0,y,z)
        beam(p,q,.124,green,rounds=5,cap=False)
        p = q
    beam((0,0,5.89),(0,-1.3,7.47),.059,green)
    cyl(0,-2.14,7.05,7.26,.245,black,8,.089)
    cyl(0,-2.14,6.89,7.05,.453,green,8,.245)
    cyl(0,-2.14,6.84,6.89,.459,trim,8)
    cyl(0,-2.14,6.59,6.84,.175,"FFDB8E",8,.379)
    mesh("lamp")


def utility_pole():
    metal, wood = "46535A","956540"
    cyl(0,0,-.5,9,.178,wood,7,.127)
    box(0,0,8.45,3.19,.21,.19,'A8784C')
    for s in [-1,1]:
        beam((0,0,7.71),(s*.96,0,8.45),.087,metal)
        for q in [.46,1.41]:
            cyl(s*q,0,8.47,8.85,.075,metal,6)
            cyl(s*q,0,8.74,8.91,.129,'B0CAD0',6,.076)
    cyl(.41,0,6.66,7.64,.317,'95A9AD')
    cyl(.41,0,7.59,7.76,.348,metal)
    box(0,0,2.72,.34,.345,.39,"E6A641")
    mesh("pole")


def street_props():
    lamp()
    utility_pole()
    gray = "394145"
    red,copper = "DB3F2E","A43526"
    cyl(0,0,-.1,.073,.225,copper)
    cyl(0,0,.07,.763,.159,red)
    cyl(0,0,.695,.77,.2,copper)
    cyl(0,0,.77,.87,.177,red,8,.117)
    cyl(0,0,.87,.92,.048,'E5AD5D',6)
    for s in [-1,1]:
        beam((s*.12,0,.54),(s*.24,0,.54),.174,copper,rounds=6)
        beam((s*.22,0,.54),(s*.266,0,.54),.143,red,rounds=8)
    beam((0,0,.46),(0,-.21,.46),.224,'E5A545',rounds=8)
    beam((0,-.217,.46),(0,-.247,.46),.112,gray,rounds=6)
    mesh("hydrant")

    oak = ["AE6841","CE8554","C47C4A","BB6C37"]
    for j in range(4):
        box(0,.18-j*.141,.458,1.91,.129,.058,oak[j])
        box(0,.242+j*.022,.555+j*.142,1.91,.058,.129,oak[3-j])
    for s in [-1,1]:
        x = s*.766
        box(x,0,.39,.082,.59,.094,gray)
        beam((x,.19,.41),(x,.3,1.04),.074,gray)
        for t in [-1,1]:
            beam((x,t*.202,.41),(x,t*.245,-.042),.089,gray)
        beam((x,.225,.656),(x,-.212,.656),.047,gray,.082)
        beam((x,-.212,.656),(x,-.212,.42),.063,gray)
    mesh("bench")

    cyl(0,0,-.05,.93,.303,"2B544D",10,.382)
    cyl(0,0,.92,1,.415,"436C5C",10)
    cyl(0,0,.995,1.013,.342,"182330",10)
    for i in range(10):
        x,y = cos(i*tau/10),sin(i*tau/10)
        beam((x*.299,y*.299,.026),(x*.381,y*.381,.93),.038,"54816C",cap=False)
    for s in [-1,1]:
        box(s*.344,0,1.041,.071,.284,.222,"486956")
    cyl(0,0,1.119,1.18,.41,"366356",10,.284)
    mesh("bin")


def lettering(text, xyz, normal, height, col):
    # Five by seven hand-drawn capitals. Merge adjoining pixels into a single quad.
    glyphs = {
        'A': (14,17,17,31,17,17,17), 'C': (15,16,16,16,16,16,15),
        'H': (17,17,17,31,17,17,17), 'I': (31,4,4,4,4,4,31),
        'N': (17,25,25,21,19,19,17), 'T': (31,4,4,4,4,4,4),
        'P': (30,17,17,30,16,16,16), 'O': (14,17,17,17,17,17,14),
        'W': (17,17,17,21,21,21,10), 'E': (31,16,16,30,16,16,31),
        'L': (16,16,16,16,16,16,31), '2': (14,17,1,2,4,8,31),
        '7': (31,1,2,4,8,8,8)
    }
    p = Vector(xyz)
    right = Vector((-normal[1],normal[0],0))*height/7
    up = Vector((0,0,height/7))
    for i,ch in enumerate(text):
        for j,bits in enumerate(glyphs[ch]):
            first = None
            for k in range(6):
                if k<5 and bits & (16>>k):
                    if first is None:
                        first = k
                elif first is not None:
                    q = p + right*(i*6+first-3*len(text)+.5) + up*(2.5-j)
                    span = right*(k-first)
                    face((q,q+span,q+span+up,q+up),col)
                    first = None


def cable():
    merlot, scarlet, ochre, cream = "811E29","BA3028","EBAB45","FEE5A7"
    black, steel, pane, wood, almond = "272738","616367","4D7181","A95131","D28546"
    roof = "25514D"
    # Underframe, steel-wheel bogies and the side running boards.
    box(0,0,.45,2.15,7.67,.29,black,.25)
    box(0,0,.629,2.21,7.81,.112,wood,.27)
    for s in [-1,1]:
        box(s*1.058,.19,.322,.31,6.87,.102,steel)
        box(s*1.127,.19,.38,.18,6.9,.036,almond)
        for y in [-2.61,-1.52,1.52,2.61]:
            beam((s*.67,y,.312),(s*.856,y,.312),.623,black,rounds=10)
            beam((s*.858,y,.312),(s*.892,y,.312),.306,steel,rounds=8)
            box(s*1.018,y,.46,.067,.091,.28,steel)
    # Enclosed saloon with four large glazed bays and painted signboards.
    box(0,-1.52,1.185,2.056,3.74,1.079,merlot,.064)
    box(0,-1.52,2.323,1.98,3.675,1.28,pane,.064)
    box(0,-1.52,2.83,2.085,3.806,.237,wood,.062)
    for h,t,c in [(.78,.082,ochre),(.892,.04,cream),(1.547,.046,ochre),(1.685,.11,cream),(2.62,.064,cream)]:
        box(0,-1.52,h,2.095,3.81,t,c,.074)
    for s in [-1,1]:
        for j in range(5):
            y = j*.929-3.377
            box(s*.989,y,2.3,.118,.091,1.236,cream)
            box(s*.994,y,1.25,.115,.082,.767,scarlet)
        for j in range(4):
            y = j*.929-2.917
            box(s*.995,y,2.423,.034,.846,.25,"7FA6A7")
            box(s*1.026,y,2.29,.035,.876,.075,almond)
        box(s*1.054,-1.52,1.213,.032,1.02,.575,merlot)
        lettering('27',(s*1.081,-1.52,1.219),(s,0),.408,cream)
        lettering('POWELL',(s*1.052,-1.52,2.834),(s,0),.172,cream)
        # Open forward section with varnished slat seats and brass handrails.
        for j in range(4):
            box(s*(.527+j*.125),1.87,1.052,.116,2.53,.068,almond)
            box(s*(.459-j*.038),1.87,1.166+j*.138,.073,2.53,.119,wood if j%2==0 else almond)
        for y in [.601,1.86,3.14]:
            box(s*.596,y,.864,.088,.106,.406,wood)
            box(s*.642,y,1.008,.71,.097,.082,merlot)
            cyl(s*.953,y,.646,2.934,.053,ochre,6)
            cyl(s*.953,y,2.355,2.934,.073,wood,6)
            beam((s*.956,y,2.489),(s*.698,y,2.914),.062,cream)
        # Exposed grip and brake levers.
        beam((s*.126,2.87,.633),(s*.177,2.62,1.68),.052,steel,rounds=6)
        box(s*.177,2.62,1.678,.126,.085,.091,black)
    # Matching rounded dashboards, marker lamps, fleet number and bumpers.
    for s in [-1,1]:
        box(0,s*3.955,.623,1.806,.286,.168,steel,.09)
        box(0,s*3.934,1.059,1.755,.202,.851,merlot,.083)
        box(0,s*3.944,1.487,1.806,.23,.076,ochre,.075)
        box(0,s*4.046,.834,1.683,.032,.087,ochre)
        for t in [-1,1]:
            beam((t*.803,s*3.933,1.47),(t*1.043,s*3.253,1.47),.073,ochre,rounds=6)
            cyl(t*.806,s*3.815,1.485,2.941,.052,wood,6)
            beam((t*.813,s*3.81,2.498),(t*.997,s*3.284,2.911),.069,cream)
            beam((t*.684,s*4.038,1.19),(t*.684,s*4.089,1.19),.14,scarlet,rounds=8)
        beam((0,s*4.036,1.2),(0,s*4.146,1.2),.402,black,rounds=12)
        beam((0,s*4.144,1.2),(0,s*4.171,1.2),.306,'FFF5AE',rounds=12)
        box(0,s*3.854,2.752,1.65,.149,.383,merlot)
        lettering("POWELL",(0,s*3.934,2.747),(0,s),.288,cream)
    # Clerestory roof and the bell.
    box(0,0,2.968,2.444,8.178,.129,cream,.155)
    box(0,0,3.081,2.492,8.279,.136,roof,.16)
    box(0,0,3.255,1.386,6.53,.241,wood)
    for s in [-1,1]:
        for j in range(12):
            box(s*.697,j*.521-2.87,3.259,.028,.42,.153,"6C9C9A")
    box(0,0,3.42,1.608,6.77,.123,cream,.136)
    frustum(0,0,3.48,3.59,1.731,6.947,1.403,6.737,roof,.16)
    cyl(0,3.735,3.135,3.371,.23,ochre,10,.113)
    cyl(0,3.735,3.362,3.436,.092,wood)
    mesh("cableCar")


def boat():
    cream, white, teak = "FFF7E6","FFFEF6","D59350"
    metal, navy, stripe = "9FB2B7","224559","F17046"
    hull = [(0,5,0),(-1.13,2.23,0),(-1.71,-.24,0),(-1.23,-4.58,0),(1.23,-4.58,0),(1.71,-.24,0),(1.13,2.23,0)]
    def rim(k,h):
        return [(x*k,y*k,h) for x,y,_ in hull]
    loft(rim(.68,-.67),rim(.96,.327),navy)
    loft(rim(.96,.326),rim(1,.779),cream)
    loft(rim(1,.779),rim(1,.87),teak)
    loft(rim(.941,.87),rim(.941,.918),white)
    frustum(0,-.94,.893,1.55,2.154,4.316,1.891,3.24,cream,.257)
    for s in [-1,1]:
        for y in [-2.07,-1.27,-.47,.33]:
            box(.99*s,y,1.32,.109,.582,.226,navy)
    box(0,-.94,1.56,2.04,3.494,.08,teak,.222)
    cyl(0,.39,1.55,12.35,.099,metal,6,.064)
    beam((0,.39,2.23),(0,-4.43,2.23),.134,teak)
    for t in [-1,1]:
        beam((0,t*4.71,.9),(0,.39,12.08),.023,metal)
    # A pair of cambered sails, reef stripes, and a burgee.
    for s,low,high,x,end in [(-1,2.33,11.88,4.69,.22),(1,1.14,10.284,4.095,.56)]:
        def sail(t,u):
            return (.69*sin(pi*u)*(1-t),end+s*x*u*(1-t),low+t*(high-low))
        for a,b,c in [(0,.137,cream),(.137,.217,stripe),(.217,.261,white),(.261,.315,navy),(.315,.64,cream),(.64,.994,white)]:
            for j in range(4):
                face((sail(a,j/4),sail(a,(j+1)/4),sail(b,(j+1)/4),sail(b,j/4)),c)
    face([(0,.37,12.29),(0,.37,11.62),(.16,-1,12.17)],stripe)
    mesh("sailboat")


def beacon():
    cream, deep, red, metal = "F8ECD9","273E47","C54A32","4D5D63"
    cyl(0,0,-5,.8,5.5,"C7B198",12)
    cyl(0,0,.8,2,4.36,cream,12,4)
    cyl(0,0,2,20.75,3.65,cream,12,2.34)
    for h in [7,15.3]:
        cyl(0,0,h,h+1.75,3.685-(h-2)*.0698,red,12,3.563-(h-2)*.0698)
    for y in [5,9.67,13,18.49]:
        for a in range(0,12,3):
            x,z = cos(a*pi/6),sin(a*pi/6)
            d = 3.681-(y-2)*.0698
            beam((x*d,z*d,y-.77),(x*(d-.045),z*(d-.045),y+.77),.54,deep,.61)
    box(0,-3.632,3.22,1.21,.39,2.49,red)
    cyl(0,0,20.75,21.97,2.39,deep,12,3.55)
    cyl(0,0,21.97,22.33,3.61,metal,12)
    cyl(0,0,22.33,22.99,2.19,deep,12)
    cyl(0,0,22.99,25.37,1.96,"FFE595",12)
    for k in range(12):
        x,y = cos(k*pi/6),sin(k*pi/6)
        cyl(2*x,2*y,22.99,25.47,.084,metal,6)
        cyl(3.33*x,3.33*y,22.33,23.4,.064,deep,5)
        beam((3.33*x,3.33*y,23.4),(3.33*cos((k+1)*pi/6),3.33*sin((k+1)*pi/6),23.4),.103,deep)
    cyl(0,0,25.37,25.67,2.51,deep,12)
    cyl(0,0,25.67,27.49,2.45,red,12,.335)
    cyl(0,0,27.49,28,.102,deep,6)
    mesh('lighthouse')


def island():
    stone, gray, ochre, cream, pane = "B1A18E","7B756D","D9B680","F6E6C7","48505D"
    # Stepped sandstone pads extend down into the bay's rough rock outcrop.
    box(0,0,-4.45,58,20,9.88,stone,3.97)
    box(-33,0,-5.58,15,15,9.22,"9D9079",2.64)
    box(31,0,-6.36,16,14,9.77,stone,1.92)
    box(0,0,.59,58.5,20.44,.47,"C5B299",4.12)
    # Long orange-tiled cell house with a repeated rhythm of narrow windows.
    box(-3,2,4.97,40.6,11.78,8.44,cream)
    box(-3,2,9.28,41,12.02,.58,ochre)
    frustum(-3,2,9.51,11.1,41.49,12.52,31.6,.11,"AF5739")
    for s in [-1,1]:
        for i in range(21):
            x = -22+i*1.9
            for level in range(3):
                y = 2+s*5.934
                z = 2.38+level*2.45
                panel(x,y,z,.789,1.48,pane,s)
                panel(x,y+.04*s,z-.774,1.087,.116,stone,s)
            if i%3==0:
                box(x+.93,2+s*5.908,5.02,.211,.26,8.404,ochre)
        for i in range(6):
            x = -3+20.34*s
            for j in range(3):
                face([(x,-2.44+i*1.77+u,2.38+2.45*j+v) for u,v in [(-.41,-.74),(.41,-.74),(.41,.74),(-.41,.74)]],pane)
        box(-3+s*11.5,2,11.13,.885,.865,2.1,ochre)
        box(-3+s*11.5,2,12.18,.999,1.042,.299,gray)
    # A lower wing by the shoreline, mechanical plant and watch post.
    box(-7,-6,2.95,27,5.6,4.43,ochre)
    box(-7,-6,5.24,27.53,5.93,.284,stone)
    for i in range(14):
        panel(-19.2+i*1.88,-8.837,3.46,.96,1.29,pane,-1)
    box(-21,-6.79,4.04,4.16,4.3,6.81,cream)
    box(-21,-6.79,7.86,3.95,4.15,1.14,pane)
    frustum(-21,-6.79,8.43,9.92,5.29,5.29,.28,.28,"A4583B")
    box(23,3.491,3.28,8.22,6,5.23,stone)
    box(23,3.491,6.04,8.59,6.29,.394,cream)
    cyl(25,2,6.24,14,.898,"A88A6F",8,.711)
    cyl(25,2,14,14.59,.798,gray)
    # Open lattice water tower above the western rocks.
    steel = "57555A"
    for i in range(6):
        a = i*pi/3
        def post(t,z):
            r = 4.25 - z*.09
            return (-32+r*cos(t),r*sin(t),z)
        beam(post(a,-1.1),post(a,12.29),.255,steel)
        for z in [-.99,3.41,7.81]:
            beam(post(a,z),post(a+pi/3,z+4.4),.124,steel)
            beam(post(a+pi/3,z),post(a,z+4.4),.124,steel)
            beam(post(a,z),post(a+pi/3,z),.165,steel)
    cyl(-32,0,11.65,12.33,3.683,gray,12)
    cyl(-32,0,12.33,18.66,3.23,"C7BBB1",12)
    for z in [12.59,14.01,15.43,16.85,18.27]:
        cyl(-32,0,z,z+.089,3.29,"9C8E84",12,caps=False)
    cyl(-32,0,18.63,19.47,3.62,steel,12,.43)
    # The island's white lighthouse has an octagonal shaft.
    x, y = 21.72,-4.93
    cyl(x,y,.61,1.74,3.63,stone,8)
    cyl(x,y,1.74,16.13,2.23,cream,8,1.36)
    for h in [4,8,12]:
        box(x,y-(2.22-.052*h),h,.49,.257,1.22,pane)
    cyl(x,y,16.12,17.26,1.44,stone,8,2.149)
    cyl(x,y,17.26,17.61,2.44,steel,12)
    cyl(x,y,17.61,18.31,1.33,gray,12)
    cyl(x,y,18.31,19.96,1.18,"FCE49B",12)
    for i in range(8):
        a = i*pi/4
        cyl(x+1.191*cos(a),y+1.191*sin(a),18.31,19.96,.087,steel,6)
    cyl(x,y,19.96,21.46,1.63,steel,12,.189)
    mesh("alcatraz")


def dutch_mill():
    cream, teal, shadow = "FFEDD3", "296257", "44444A"
    shake, trim, weathered = "84604E", "9C7455", "745344"
    pane = "385368"
    # Golden Gate Park's octagonal windmill has a masonry foot and shingled shaft.
    cyl(0,0,-4.2,.61,6.5,"B09980",12)
    cyl(0,0,.58,4.31,5.94,"CEBA98",12,5.76)
    cyl(0,0,4.31,4.55,6.076,cream,12)
    for i in range(10):
        bottom = 5.53-i*.269
        cyl(0,0,4.55+i*1.23,5.78+i*1.23,bottom,[shake,weathered,shake][i%3],8,bottom-.208,pi/8,False)
    cyl(0,0,16.85,17.33,3.42,cream,8,ang=pi/8)
    cyl(0,0,17.33,19.84,3.19,trim,8,3.55,pi/8)
    cyl(0,0,19.84,20.41,3.92,teal,12,3.84)
    cyl(0,0,20.41,22.27,3.84,"367D68",12,1.98)
    cyl(0,0,22.27,22.95,1.98,"458F70",12,.35)
    cyl(0,0,22.95,23.61,.129,cream)
    for i in range(8):
        a = pi*i/4
        def local(t,r,z):
            return (t*cos(a)+r*sin(a),t*sin(a)-r*cos(a),z)
        for h,r,wid,high in [(2.44,5.82,1.67,3.7),(7.2,4.629,1.139,1.74),(12.45,3.583,1.115,1.65)]:
            col = teal if h==2.44 and i%2==0 else pane
            for w,d,c,offset in [(wid+.37,high+.34,cream,.11),(wid,high,col,.19),(.084,high,cream,.249),(wid,.11,cream,.25)]:
                face([local(x*w/2,r+offset-(z*d*.103 if h>4 else 0),h+z*d/2) for x,z in [(-1,-1),(1,-1),(1,1),(-1,1)]],c)
        beam(local(2.206,5.121,4.55),local(1.211,2.668,16.9),.098,trim)
    # Top axle and external wooden tailpoles, viewed from the rear.
    beam((0,0,18.8),(0,-7.18,18.8),1.08,shadow,rounds=10)
    for s in [-1,1]:
        beam((s*3.11,1.02,18.94),(s*4.13,5.62,17.15),.28,cream)
        beam((s*4.13,5.62,17.15),(s*.74,7.52,3.6),.22,cream)
    beam((-4.25,5.62,17.15),(4.25,5.62,17.15),.274,cream)
    beam((0,3.24,19.72),(0,7.61,2.59),.376,trim)
    mesh("windmill")
    # Sails are centered at the axle for continuous runtime rotation.
    for i in range(4):
        a = pi*i/2
        def point(t,r,o=0):
            return (t*cos(a)+r*sin(a),o,r*cos(a)-t*sin(a))
        beam(point(0,0),point(0,14.89),.64,cream,.47,end=.41)
        beam(point(-.27,1.12),point(-.239,14.8),.139,teal)
        face([point(0,4.15),point(2.07,4.15,.35),point(2.07,14.85,.35),point(0,14.85)],"F1D69C")
        for j in range(14):
            r = 4.15+j*.819
            beam(point(-.34,r,-.1),point(2.16,r,.255),.085,trim,cap=False)
        for t in [.66,1.36,2.05]:
            beam(point(t,4.15,t*.17-.091),point(t,14.86,t*.17-.091),.069,weathered,cap=False)
        face([point(-.32,14,-.14),point(2.17,14,.237),point(2.17,14.864,.237),point(-.32,14.864,-.14)],teal)
    beam((0,.5,0),(0,-.521,0),1.85,teal,rounds=10)
    beam((0,-.52,0),(0,-.772,0),1.126,cream,rounds=10)
    mesh("windmillSails")


def rotunda():
    # Paired Corinthian columns, arched entablature, and a tiled, ribbed dome.
    buff, cream, ochre, shadow = "E3AE7F","F4D09E","D48C60","A4684A"
    copper, edge, blue = "B9583B","DC7143","6C9989"
    cyl(0,0,-5.51,.41,16,shadow,24)
    cyl(0,0,.41,.79,15.61,buff,24)
    cyl(0,0,.79,1.12,15,cream,24)
    for i in range(8):
        a = (i+.5)*pi/4
        x,y = cos(a),sin(a)
        for radius in [10.22,12.51]:
            u,v = x*radius,y*radius
            cyl(u,v,1.1,2.58,1.45,ochre,8,1.28)
            cyl(u,v,2.58,3.24,1.22,cream,8,.96)
            cyl(u,v,3.24,15.22,.989,buff,12,.817)
            for k in range(6):
                dx,dy=cos(k*pi/3),sin(k*pi/3)
                beam((u+.969*dx,v+.969*dy,3.24),(u+.802*dx,v+.802*dy,15.24),.099,cream,cap=False)
            cyl(u,v,15.22,16.02,.88,cream,8,1.42)
            cyl(u,v,16.02,16.94,1.24,ochre,8,1.53)
            cyl(u,v,16.94,17.32,1.57,cream,8)
        # Arch faces and inner soffit span the octagon tangentially.
        a = i*pi/4
        def point(t,r,z):
            return (t*cos(a)+r*sin(a),t*sin(a)-r*cos(a),z)
        for j in range(10):
            def arc(t,r,width):
                return point(width*cos(t*pi/10),r,17.32+width*sin(t*pi/10))
            for r in [9.1,12.19]:
                face((arc(j,r,3.35),arc(j+1,r,3.35),point(cos((j+1)*pi/10)*3.35,r,21.85),point(cos(j*pi/10)*3.35,r,21.85)),buff)
                face((arc(j,r+.091,3.35),arc(j+1,r+.091,3.35),arc(j+1,r+.091,3.703),arc(j,r+.091,3.703)),cream)
            face((arc(j,9.1,3.35),arc(j+1,9.1,3.35),arc(j+1,12.19,3.35),arc(j,12.19,3.35)),ochre)
        for s in [-1,1]:
            beam(point(s*3.208,10.63,19.508),point(s*4.678,10.63,19.508),4.395,buff,3.15)
            beam(point(s*3.7,12.23,17.34),point(s*3.7,12.23,21.95),.71,ochre)
            beam(point(s*3.25,10.68,17.28),point(s*4.97,10.68,17.28),.36,cream,3.58)
        beam(point(0,12.148,20.41),point(0,12.411,21.95),.76,ochre)
        # Alternating medallions under the copper dome.
        for j in [-1,0,1]:
            beam(point(j*2,12.64,23.08),point(j*2,12.93,23.08),.964,cream,rounds=8)
    for lo,hi,r,c in [(21.73,22.22,13.94,cream),(22.22,23.96,13.73,ochre),(23.96,24.58,14.25,cream),(24.58,25.01,13.831,shadow)]:
        cyl(0,0,lo,hi,r,c,8,ang=pi/8)
    for k in range(16):
        a = k*pi/8
        x,y = cos(a),sin(a)
        cyl(x*12.27,y*12.27,24.61,25.63,.644,cream,6)
        cyl(x*12.27,y*12.27,25.63,26.36,.467,buff,6,.16)
    def ring(i):
        return (11.99*cos(i*pi/14),25+8.36*sin(i*pi/14))
    for i in range(6):
        r,z = ring(i)
        r2,z2 = ring(i+1)
        cyl(0,0,z,z2,r,copper if i<5 else edge,24,r2,caps=False)
        for k in range(12):
            x,y = cos(k*pi/6),sin(k*pi/6)
            beam((x*r,y*r,z),(x*r2,y*r2,z2),.18,edge,cap=False)
    cyl(0,0,33.08,33.39,2.84,blue,16)
    cyl(0,0,33.39,34.29,1.81,blue,12,.453)
    mesh("palace")


def dragon_gate():
    jade, jade_light, blue = "195846","389669","21425C"
    brass, red, red_dark, stone = "FFC85C","D53B26","942926","BBA992"
    # Sixteen-meter vehicle opening with side portals for the sidewalks.
    for s in [-1,1]:
        for w,h in [(8.85,8.32),(11.05,5.05)]:
            x = s*w
            box(x,0,-.18,1.069,1.42,1.85,stone,.12)
            box(x,0,.92,1.007,1.36,.42,"D7C9B3",.12)
            cyl(x,0,1.11,h,.392,red_dark,10)
            for z in [1.33,3.37,h-.49]:
                cyl(x,0,z,z+.14,.437,brass,10)
            box(x,0,h-.02,1.203,1.18,.681,red,.071)
        beam((s*8.81,0,5.56),(s*6.39,0,7.47),.527,red_dark,.97)
        beam((s*8.81,0,5.99),(s*6.39,0,7.89),.164,brass,1.02)
        for t in [-1,1]:
            for j in range(4):
                x,y = s*(2.74+j*1.301),t*1.137
                z = 6.19 if j%2==0 else 6.58
                cyl(x,y,z+.561,8.43,.027,brass,5)
                cyl(x,y,z-.436,z-.26,.226,red_dark,8,.353)
                cyl(x,y,z-.26,z+.273,.353,red,8)
                cyl(x,y,z+.273,z+.447,.353,red,8,.186)
                cyl(x,y,z-.52,z-.434,.181,brass,8)
                cyl(x,y,z-.764,z-.52,.078,brass,6,.038)
    # Nested green tile roofs with upturned eaves and gilt ridge trim.
    def roof(x,z,w,d,h):
        box(x,0,z-.44,w*1.72,d*1.344,.887,red_dark,.109)
        box(x,0,z-.183,w*1.84,d*1.545,.223,brass)
        def point(u,v):
            lift = u**6*(.46+.34*abs(v))
            return (x+u*(.86+.14*abs(v))*w,d*v,z+h*(1-abs(v))**2+lift*h*.412)
        for s in [-1,1]:
            for j in range(-7,7):
                a,b = j/7,(j+1)/7
                for v in [0,.5]:
                    r,q = v*s,(v+.5)*s
                    face((point(a,r),point(a,q),point(b,q),point(b,r)),jade_light if j%2 else jade)
                beam(point(a,s),point(b,s),.152,jade,.216,cap=False)
                beam(point(a,0),point(b,0),.164,brass,cap=False)
            for v in [-1,1]:
                beam(point(s,0),point(s,v*.5),.223,jade)
                beam(point(s,v*.5),point(s,v),.217,jade)
                tip = point(s,v)
                beam(tip, (tip[0]+s*.249,tip[1],tip[2]+.389),.158,brass,end=.44)
        for t in [-1,1]:
            face((point(t,-1),point(t,-.5),point(t,0),point(t,.5),point(t,1)),jade)
    for s in [-1,1]:
        roof(s*10.16,5.24,1.931,1.234,1.12)
    box(0,0,7.69,17.94,1.38,1.29,red)
    box(0,0,7.029,17.94,1.451,.168,brass)
    box(0,0,7.384,17.95,1.512,.239,jade)
    for x in range(-8,9):
        box(x,0,8.171,.316,2.074,.617,blue)
        box(x,0,8.459,.61,2.441,.291,red_dark)
        box(x,0,8.624,.363,2.879,.166,brass)
    roof(0,9.18,10.427,2.022,1.921)
    for s in [-1,1]:
        box(0,s*1.298,7.851,6.773,.27,1.69,brass,.064)
        box(0,s*1.458,7.851,6.579,.075,1.49,blue)
        lettering('CHINATOWN',(0,s*1.519,7.863),(0,s),.749,brass)
    mesh("gate")


def floating_dock():
    rubber, oak, teak = "393B3F","A97650","BC8B61"
    box(0,0,-.064,5.89,3.98,.536,rubber)
    for i in range(13):
        box(0,(i-6)*.301,.277,5.941,.291,.14,teak if i%3==0 else oak)
    for s in [-1,1]:
        box(s*2.968,0,.198,.15,4,.289,teak)
        for x in [-2.2,.23,2.2]:
            beam((x,1.911*s,.153),(x,2.122*s,.153),.509,rubber,rounds=8)
            beam((x,2.114*s,.153),(x,2.168*s,.153),.154,oak,rounds=6)

    def lion(x,y,angle,scale,rest,fur,chest):
        def p(a,b,h):
            return (x+scale*(a*cos(angle)-b*sin(angle)),y+scale*(a*sin(angle)+b*cos(angle)),.351+h*scale)
        def oval(a,b,h,w,d,t,col,n):
            def loop(z,k):
                return [p(a+w*k*cos(i*tau/n),b+d*k*sin(i*tau/n),h+t*z) for i in range(n)]
            base = loop(-.67,.717)
            mid = loop(0,1)
            top = loop(.72,.711)
            loft(base,mid,col,False)
            loft(mid,top,col,False)
            face(base[::-1],col)
            face(top,col)
        # Tapered torso, hind flippers and paired long foreflippers.
        body = [(-.641,.347,.227,.237),(-.199,.366,.346,.373),(.242,.305,.321,.311),(.81,.135,.174,.146),(1.06,.098,.115,.081)]
        for j,(b,h,w,t) in enumerate(body):
            ring = [p(w*cos(i*pi/4),b,h+t*sin(i*pi/4)) for i in range(8)]
            if j:
                loft(last,ring,fur,False)
            else:
                face(ring,fur)
            last = ring
        face(last[::-1],fur)
        z = .582 if rest else 1.146
        front = -.773 if rest else -.561
        beam(p(0,-.449,.311),p(0,front,z),.554,fur,rounds=8,end=.671)
        oval(0,front,z,.231,.243,.219,fur,8)
        oval(0,front-.191,z-.046,.168,.168,.119,chest,6)
        oval(0,front-.346,z-.021,.079,.038,.044,"1E2332",5)
        for s in [-1,1]:
            beam(p(.198*s,-.377,.272),p(.491*s,-.131,.116),.219,fur,.118)
            beam(p(.491*s,-.131,.116),p(.642*s,.397,.067),.109,fur,.224,end=.39)
            beam(p(.049*s,.953,.091),p(.241*s,1.39,.046),.093,fur,.091,end=1.75)
            oval(.157*s,front-.16,z+.038,.038,.037,.043,"221F27",5)
            beam(p(.157*s,front+.088,z+.051),p(.219*s,front+.17,z+.112),.084,fur,rounds=5,end=.49)
    lion(-1.824,-.361,.42,1.091,False,"694139","AC7454")
    lion(-.316,.21,-.368,.938,True,"956040","D79C66")
    lion(1.534,-.251,1.02,1.185,False,"573F3B","9A7261")
    mesh("raft")


def recreation():
    cream, cherry, blue = "FFF3D5", "EF5544", "377B8A"
    cyl(0,0,-.8,2.77,.045,"EDC694",7)
    for j in range(12):
        a,b = j*pi/6,(j+1)*pi/6
        def point(t,r,h):
            return (r*cos(t),r*sin(t),h)
        col = cream if j%2 else cherry
        u = (.03,1.047,1.603)
        v = (2.652,2.405,2.113)
        for i in range(2):
            face((point(a,u[i],v[i]),point(a,u[i+1],v[i+1]),point(b,u[i+1],v[i+1]),point(b,u[i],v[i])),col)
        face((point(a,1.603,2.113),point(a,1.603,1.96),point((a+b)*.5,1.586,1.862),point(b,1.603,1.96),point(b,1.603,2.113)),col)
        if j%2==0:
            beam((0,0,2.273),point(a,1.543,2.11),.027,cream,cap=False)
    cyl(0,0,2.614,2.774,.092,blue,8,.063)
    mesh('umbrella')
    planks = ["AF7046","B87F51","D79458","B77A46","BE8352"]
    for j,col in enumerate(planks):
        box(0,(j-2)*.179,.78,2.39,.169,.069,col)
    for s in [-1,1]:
        for j in range(2):
            box(0,s*(.653+j*.162),.445,2.39,.153,.065,planks[j])
        box(.821*s,0,.365,.143,1.801,.107,"8E5B3F")
        for t in [-1,1]:
            beam((.821*s,t*.733,-.149),(.821*s,t*.214,.774),.125,"865937",.101)
    mesh('picnic')


bridge()
pyramid()
salesforce()
coit()
trees()
street_props()
cable()
boat()
beacon()
island()
dutch_mill()
rotunda()
dragon_gate()
floating_dock()
recreation()
bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT), export_format="GLB", export_yup=True,
    export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE',
    export_animations=False, export_cameras=False, export_lights=False)
