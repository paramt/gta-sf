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

verts, faces, colors, lamps = [], [], [], []
lighting = random.Random(4317)
# Encoded glTF vertex attribute, read by the landmark shader. Each glazed
# facade panel has an independent stable seed in the interval [1,2).
GLASS = -1
BACKLIT, FLOODLIGHT, BEACON, AIRCRAFT, CROWN, SPIRE, LETTERS, LANTERN = range(3,11)


def lamp_value(kind):
    return 1 + lighting.random() if kind == GLASS else kind


@lru_cache(maxsize=None)
def rgb(code):
    return tuple(int(code[i:i+2], 16)/255 for i in (0, 2, 4)) + (1,)


def face(pts, color):
    n = len(verts)
    verts.extend(pts)
    idx = tuple(range(n, len(verts)))
    faces.append(idx)
    color,kind = color if isinstance(color,tuple) else (color,0)
    colors.extend(rgb(color) * len(pts))
    lamps.extend([lamp_value(kind)]*len(pts))


def mesh(name):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    assert not data.validate(), f"Invalid object {name}"
    data.materials.append(mat)
    data.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    layer = data.color_attributes['Color']
    layer.data.foreach_set('color_srgb', colors)
    if any(lamps):
        data.attributes.new(name='_LAMP', type='FLOAT', domain='POINT')
        data.attributes['_LAMP'].data.foreach_set('value', lamps)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    print(f"{name:15} {sum(len(f)-2 for f in faces):6} triangles")
    verts.clear()
    faces.clear()
    colors.clear()
    lamps.clear()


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


def bracing(x,y1,y2,z1,z2,w,c):
    """A thin diagonal on a vertical frame. Cross sections use separate flanges."""
    face([(x,y1,z1-w/2),(x,y2,z2-w/2),(x,y2,z2+w/2),(x,y1,z1+w/2)],c)


def suspension(x,center,main,side,top,sag,spacing,paint,band):
    def height(d):
        u = abs(d)
        if u <= main:
            return top-sag+sag*(u/main)**2
        return 1.5+(top-1.5)*((main+side-u)/side)**1.64
    # The actual Golden Gate hangers are on 50 ft centers. Sample the parabola
    # at every hanger, and include the saddles so we keep a sharp crest.
    n = int((main+side-.04)/spacing)
    stations = sorted({-main,main,-main-side,main+side} | {k*spacing for k in range(-n,n+1) if abs(abs(k*spacing)-main)>.5})
    for a,b in zip(stations,stations[1:]):
        if b-a>0.001:
            beam((x,center+a,height(a)),(x,center+b,height(b)),1.016,paint,rounds=6,cap=False)
    for d in stations[1:-1]:
        if abs(abs(d)-main)<3.1:
            continue
        h = height(d)
        y = center+d
        post(x,y,h*.5,.196,h,paint)
        # Side tags for the two crossed cable faces. The shader preserves a
        # minimum projected width at long range to avoid dashed silhouettes.
        lamps[-8:]=[-1,-2,-2,-1,-3,-4,-4,-3]
        box(x,y,h,1.142,.46,1.139,band)
        box(x,y,.593,.517,.593,.904,paint)


def carriageway(length,half,edge,primary,accent,gold):
    """Level drivable roadway centered about the origin (elevation zero)."""
    white = 'ECEAE1'
    box(0,0,-.42,edge*2,length,.84,'505156')
    # Split the markings at regular intervals to limit depth precision
    # error on grazing rays. Lamp spacing aligns with the night shader in atmosphere.js.
    for s in [-1,1]:
        x = (half+edge)*s*.5
        box(x,0,.105,edge-half,length,.21,'A2998B' if gold else '9F9C93')
        box(s*(half+.096),0,.205,.192,length,.18,'E1CEAA')
        for j in range(-6,6):
            y=(j+.5)*length/12
            for u,width,col in [(.179,.141,'F9B230'),(half-.27,.126,white)]:
                face(rect(u*s,y,.026,width,length/12),col)
            box(s*(half+.269),y,.69,.236,length/12,.32,primary)
            box(s*(half+.269),y,1.095,.126,length/12,.126,accent)
            box(s*(half+.202),y,.627,.119,length/12,.057,accent)
            box(s*(half+.181),y,.789,.116,length/12,.055,accent)
            box(s*(edge-.071),y,1.284,.146,length/12,.185,accent)
            box(s*(edge-.071),y,.699,.136,length/12,.076,primary)
            box(s*(edge-.071),y,.296,.086,length/12,.081,primary)
            # A cutout, sampled in deck space, forms the closely spaced
            # pedestrian balusters. The same cutout drives the shadow pass.
            xpost=s*(edge-.071)
            face([(xpost,y+u*length/24,h) for u,h in [(-1,.298),(1,.298),(1,1.27),(-1,1.27)]],
                 (primary,1.))
        for j in range(1-int(length/24),int(length/24)):
            for u in [half/3,half*2/3]:
                face(rect(s*u,j*12,.034,.162,4.15),white)
        for j in range(1-int(length/12),int(length/12)):
            post(s*(half+.269),j*6,.681,.17,.991,primary)
            if gold:
                post(s*(edge-.071),j*6,.733,.101,1.216,primary)
            if j%2==0:
                panel(s*(half+.221),j*6-.108*s,.902,.211,.091,'F9E8B5',-s)
                panel(s*(half+.221),j*6+.109*s,.902,.211,.091,'BA3921',s)
        for j in range(1-int(length/72),int(length/72)):
            y = j*36
            x = s*(half+.538)
            # Raked orange-red lamps over the Golden Gate, galvanized ones in the Bay.
            frustum(x,y,.21,8.967,.279,.279,.164,.164,primary)
            box(x,y,.914,.422,.381,1.47,primary)
            box(x,y,1.611,.466,.433,.126,accent)
            beam((x,y,8.861),(x-1.85*s,y,10.046),.196,primary,.193,cap=False)
            beam((x,y,7.836),(x-1.26*s,y,9.712),.135,accent,.129,cap=False)
            beam((x-1.74*s,y,10.046),(x-3.31*s,y,10.046),.228,primary,.594,cap=False)
            face(rect(x-2.451*s,y,9.92,1.49,.538),'FFE797')
        for j in range(1-int(length/48),int(length/48)):
            y = j*24
            face(rect((half-.136)*s,y,.037,.096,.471),"F7ECC9")


def bridge():
    # Golden Gate Bridge dimensions per the district's design statistics:
    # https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/
    # Keep a single horizontal driving surface and equal approach lengths to
    # meet the road splines. Tower spacing and suspension spans are full size.
    primary, red, dark, trim = "CA482B", "B03A26", "71281F", "E06744"
    stone, concrete = "8A817A","BCB2A0"
    # Preserve the measured central spans. The drivable approach viaducts
    # terminate where the street survey joins Presidio and Marin.
    length = 2360.17
    carriageway(length,9.6,13.7,red,primary,True)
    for s in [-1,1]:
        x = s*13.23
        for z,h,c in [(-.81,1.58,red),(-13,.978,red),(-6.64,.72,primary)]:
            box(x,0,z,.83,length,h,c)
        for i in range(98):
            y = -1176+24*i
            for a in (y,y+24):
                bracing(x,a,y+12,-13,-.815,.941,primary)
            post(x,y+12,-6.7,.538,12.17,red)
        suspension(s*11.22,0,640,343,141.5,132.7,15.24,primary,red)

    for t in [-1,1]:
        y = t*640
        # Piers below waterline, chamfered pier caps and stepped Art Deco shafts.
        box(0,y,-92,57,35,45,stone,8)
        box(0,y,-69.7,48,28,5.4,"A29482",5)
        box(0,y,-66.411,46,26,1.31,concrete,4.7)
        for s in [-1,1]:
            x = 13.42*s
            box(x,y,-61.9,13.71,20.4,7.78,"A79483",1.1)
            frustum(x,y,-58,0,10.22,16,6.54,10.47,red,.741)
            frustum(x,y,-1,141.08,6.51,10.44,5.63,8.22,primary,.562)
            for a in [-1,1]:
                for j in [-1,1]:
                    beam((x+j*2.216,y+a*5.216,0),(x+j*1.837,y+a*4.096,141.08),.573,trim,.49)
                    beam((x+j*3.201,y+a*3.536,0),(x+j*2.783,y+a*2.813,141.08),.643,red,.518)
                    beam((x+j*3.245,y+a*5.096,0),(x+j*5.056,y+a*7.908,-58),.492,primary)
                for z in range(5,141,5):
                    r = 5.221 - z*.00793
                    panel(x,y+a*(r+.036),z,4.11,.106,red,a)
                # Paired rivet seams around the vertical ribs of each shaft.
                for j in [-1,1]:
                    beam((x+j*2.681,y+a*5.034,0),(x+j*2.36,y+a*3.965,141.08),.241,red,.37,cap=False)
                    beam((x+j*1.911,y+a*5.259,0),(x+j*1.588,y+a*4.163,141.08),.219,dark,.171,cap=False)
                for z in [42,79,118,137]:
                    r = 5.221-z*.00793
                    panel(x,y+a*(r+.038),z,2.885,4.13,dark,a)
                    for j in [-1,0,1]:
                        panel(x+j*.711,y+a*(r+.118),z,.203,4.134,primary,a)
            for z,w,d,h,c in [(1.56,6.936,10.96,3.22,red),(140.519,6.17,9.069,1.67,red),
                              (142,5.85,8.473,1.431,trim),(143.491,4.633,6.787,1.884,red)]:
                box(x,y,z,w,d,h,c,.27)
            cyl(x,y,144.426,145.11,.65,"3E4245")
            cyl(x,y,145.11,146,.49,"FF8E45",8,.318)
        for z in [-52,-29,29,58,86,111,136]:
            w = 22.1
            box(0,y,z,w,6.1,6.211,red)
            box(0,y,z,w,6.68,4.69,primary)
            for a in [-1,1]:
                box(0,y,z+3.064*a,w,7.12,.634,trim if a>0 else red)
                for j in range(-9,10):
                    panel(j,y+a*3.379,z,.138,4.694,red,a)
                # Recessed maintenance catwalks and projecting guardrails.
                box(0,y+3.616*a,z+2.442,20.31,.522,.139,dark)
                box(0,y+3.887*a,z+3.292,20.31,.079,.087,trim)
                for j in range(-9,10,2):
                    panel(j,y+3.895*a,z+2.897,.104,.936,red,a)
                for s in [-1,1]:
                    beam((s*11.38,y,z+6.84*a),(s*6.19,y,z+1.12*a),2.211,red,6.1)
                    beam((s*11.31,y,z+5.409*a),(s*6.713,y,z+1.151*a),2.17,primary,6.208)
        box(0,y,-11.3,29,9,6.63,red)
        box(0,y,-14.511,29.247,9.31,.833,primary)

        # Concrete cable anchorages and piers below the approach viaducts.
        for s in [-1,1]:
            x = 13.188*s
            box(x,t*985,5.7,6.13,22.61,11.7,concrete,.544)
            box(x,t*985,11.909,6.41,22.84,.969,stone,.531)
            box(x,t*985,12.739,5.39,21.973,.815,concrete,.3)
            box(x,t*985,13.35,4.75,21.173,.562,"DCC7AD",.24)
            for i in range(-2,3):
                box(x,t*985+i*3.89,5.53,6.264,.745,11.4,"CFC2A8")
        box(0,t*985,-42.73,32.442,25.563,84.24,stone,1.5)
        box(0,t*985,-1.822,32.657,25.796,3.019,"AF9F8B",1.3)
        for j in range(1,4):
            y = t*(984+49*j)
            for s in [-1,1]:
                x = 10.61*s
                frustum(x,y,-90,-12,5.38,6.66,3.04,4.86,red)
                for z in range(-85,-20,18):
                    beam((x,y,z),(-x,y,z+18),.97,red)
            box(0,y,-13.472,26.4,7.112,2.71,primary)
    mesh('bridge')


def bay_bridge():
    # Twin western spans set back-to-back around a single central anchorage.
    # https://www.opacengineers.com/features/SFO-WBCseismic
    steel, blue, silver, rock = "748291","424E5B","B5C0C7","948F87"
    length = 2810.46
    carriageway(length,9.5,11.81,steel,silver,False)
    box(0,0,-8.648,22.411,length,1.13,blue)
    box(0,0,-8.098,21.9,length,.336,steel)
    box(0,0,-40.6,34.63,58,80,rock,3.15)
    for s in [-1,1]:
        x = s*11.45
        for z in [-1,-8.922]:
            box(x,0,z,.747,length,1.046,steel)
        for i in range(177):
            y = -1405.23+15.877*i
            for a in (y,y+15.877):
                bracing(x,a,y+7.9385,-8.922,-.883,.559,silver)
        for j in [-1,0,1]:
            y = j*1376
            box(12.97*s,y,7.22,6.11,48.22,14.63,rock,.847)
            box(12.97*s,y,14.86,6.542,49.42,.632,"C1B9AD",.731)
            for k in range(-4,5):
                box(12.97*s,y+k*4.797,7.564,6.348,.622,14.201,"A8A398")
        for t in [-1,1]:
            suspension(s*11.715,t*702.615,352,350.615,81.75,71,17.91,steel,blue)
    for y in [-1054.615,-350.615,350.615,1054.615]:
        box(0,y,-78.4,42,24,24.29,rock,4.12)
        box(0,y,-65.99,38.5,20.38,2.128,"B3B0A6",2.26)
        for s in [-1,1]:
            x = 12.921*s
            frustum(x,y,-65,0,7.493,9.756,5.226,6.94,steel,.49)
            frustum(x,y,-1,81.84,5.17,6.902,4.437,5.112,steel,.448)
            for t in [-1,1]:
                for j in [-1,1]:
                    beam((x+j*1.816,y+t*3.431,0),(x+j*1.51,y+t*2.573,81.91),.33,silver)
                for h in range(0,80,6):
                    panel(x,y+t*(3.515-h*.01103),h,3.256,.211,blue,t)
            box(x,y,82.033,4.916,6.16,1.38,silver,.33)
            box(x,y,82.948,4.059,5.604,.612,steel,.257)
            cyl(x,y,83.211,84,.532,"FF8E45")
        for lo,hi in [(-64,-40),(-40,-12),(14,31),(31,48),(48,65),(65,81)]:
            for s in [-1,1]:
                beam((s*10.913,y,lo),(-s*10.913,y,hi),1.302,steel,2.35)
                for t in [-1,1]:
                    beam((s*10.913,y+t*1.207,lo),(-s*10.913,y+t*1.207,hi),.341,silver)
            box(0,y,hi,23.17,3.575,1.384,steel)
            box(0,y,hi+.746,23.27,3.668,.226,silver)
        box(0,y,14,23.119,3.7,1.39,steel)
    mesh("bayBridge")


def pyramid():
    stone, alabaster, shadow = "EFE0C9","FFF3DA","BFB1A7"
    pane, glass = ("475E71",GLASS),("7195A0",GLASS)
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
    frustum(0,0,128,159,2*width(128),2*width(128),.55,.55,(alabaster,SPIRE))
    for a in range(4):
        for j in [-1,0,1]:
            def pt(z,u):
                x = (.27+(159-z)*.1)
                return (x*u*cos(a*pi/2)+x*sin(a*pi/2),x*u*sin(a*pi/2)-x*cos(a*pi/2),z)
            beam(pt(128,j*.5),pt(158,j*.5),.093,shadow)
    cyl(0,0,159,160,.24,('FFB163',AIRCRAFT),6)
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
            face((lo[j-1],lo[j],hi[j],hi[j-1]),(blue[(j*11+i//7+i*j%4)%6],GLASS))
        cyl(0,0,z,z+.33,radius(z)+.2,white,24,caps=False)
    for i in range(24):
        x,y = cos(i*tau/24), sin(i*tau/24)
        for z in range(9,166,16):
            r = radius(z)+.09
            z2 = min(z+16,166.86)
            q = radius(z2)+.09
            beam((x*r,y*r,z),(x*q,y*q,z2),.135,trim,cap=False)
    cyl(0,0,166.65,176,radius(166.65),('A0C4CA',CROWN),24,12.5)
    for i in range(11):
        z = 166.8 + i*.88
        cyl(0,0,z,z+.45,13.91-i*.121,(white,CROWN),24,caps=False)
    mesh("salesforce")


def coit():
    white, stone, trim, glass = "FBECD0", "E9D8BC", "CDBEA7", ("465567",GLASS)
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
    """A tapered, scarred trunk beneath three tiers of arching pinnate leaves."""
    rng = random.Random(109+int(lean))
    h = 10.83 if lean else 8.8
    def trunk(t,r):
        return circle(2.24*(t*t*.56+t*.44)*lean, .29*sin(t*pi), h*t, r, 8)
    for n in range(13):
        t, t2 = n/13, (n+1)/13
        base = .404 if n==0 else .297 - .088*t
        top = .287-.086*t2
        loft(trunk(t-.012,base),trunk(t2,top),["7F6750","8E795D","866F56"][n%3],False)
        loft(trunk(t2-.027,top+.035),trunk(t2,top+.007),"62503B",False)
    origin = Vector((2.24*lean,0,h))
    cyl(origin.x,0,h-.68,h+.2,.342,"594329",8,.49)
    hues=[("3E5026","605D31","695939"),("445C32","677E3F","546B2F"),
          ("657832","6B8B41","7E954B"),("8B9E45","8EA655","729633")]
    for i in range(24):
        k=i//6
        a=i*2.39996+rng.uniform(-.066,.078)
        axis,side=Vector((cos(a),sin(a),0)),Vector((-sin(a),cos(a),0))
        length=[1.389,3.143,3.875,2.334][k]*rng.uniform(.863,1.106)
        rise=[.66,1.882,2.164,2.75][k]*rng.uniform(.819,1.127)
        droop=[3.193,3.064,2.101,.839][k]*rng.uniform(.928,1.147)
        twist=rng.uniform(-.44,.44)
        def pt(t,off=0):
            z=rise*1.754*t-(droop+rise*.664)*t*t-abs(off)*(.79+twist*off)
            return origin+axis*length*t+side*(off+twist*t*t)+Vector((0,0,z))
        # Tapered central leaflet and the two irregularly folded faces.
        for j in range(5):
            u,v=j/5,(j+1)/5
            face((pt(u,.071-.038*u),pt(u,-.071+.038*u),
                  pt(v,-.071+.038*v),pt(v,.071-.038*v)),"8C8251")
        for s in [-1,1]:
            count=8 if k==0 else 15
            for j in range(count):
                t=.048+j*.918/count
                spread=(.272+.363*sin(t*pi))*(1.-.834*t**4)*rng.uniform(.871,1.134)
                lead=.067+spread*.16
                a1=pt(t)
                b=pt(t+.961/count)
                mid=pt(t+.91*lead,spread*.734*s)
                tip=pt(t+lead,spread*s)
                end=pt(t+lead+.018,spread*.96*s)
                color=rng.choice(hues[k])
                face((a1,mid,b),color)
                face((b,mid,tip,end),rng.choice(hues[k]))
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
        'B': (30,17,17,30,17,17,30), 'D': (30,17,17,17,17,17,30),
        'F': (31,16,16,30,16,16,16), 'G': (15,16,16,23,17,17,15),
        'R': (30,17,17,30,20,18,17), 'S': (15,16,16,14,1,1,30),
        'U': (17,17,17,17,17,17,14), 'Y': (17,17,10,4,4,4,4),
        ' ': (0,0,0,0,0,0,0),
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
    cyl(0,0,22.99,25.37,1.96,("FFE595",BEACON),12)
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
    stone, gray, ochre, cream, pane = "B1A18E","7B756D","D9B680","F6E6C7",("48505D",GLASS)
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
    cyl(x,y,18.31,19.96,1.18,("FCE49B",BEACON),12)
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
            cyl(u,v,3.24,15.22,.989,(buff,BACKLIT),12,.817)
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
                cyl(x,y,z-.26,z+.273,.353,(red,LANTERN),8)
                cyl(x,y,z+.273,z+.447,.353,(red,LANTERN),8,.186)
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
        lettering('CHINATOWN',(0,s*1.519,7.863),(0,s),.749,(brass,LETTERS))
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


def arched_window(x,y,z,r,h,stone,pane,s):
    if isinstance(pane,tuple):
        pane=(pane[0],lamp_value(pane[1]))
    # Arched sill and voussoirs on a projecting shallow facade.
    panel(x,y,z+(h-r)*.5,2*r,h-r,pane,s)
    def arc(i,k):
        a = i*pi/8
        return (x+k*r*cos(a),y,z+h-r+k*r*sin(a))
    face([arc(i,1) for i in range(9)],pane)
    for i in range(8):
        face((arc(i,1),arc(i+1,1),arc(i+1,1.177),arc(i,1.177)),stone)
    y+=s*.031
    panel(x,y,z+h*.5,.087*r,h,stone,s)
    panel(x,y,z+h-r,2*r,.071*r,stone,s)
    for t in [-1,1]:
        panel(x+t*r*.611,y,z+(h-r)*.5,.062*r,h-r,stone,s)


def ferry():
    # Beaux-Arts arcades under the clock tower, green clerestory roof, and
    # market awnings looking toward Market Street (world +Z before placement).
    gray, cream, warm, accent = "A2988F","EBDFCB","C9BBAA","F4EBD7"
    dark, glass, teal, copper = "393D47",("486070",GLASS),"377375","679E96"
    box(0,0,-3.3,200,45,7.41,gray,.719)
    box(0,.86,8.22,196,36.4,16.02,warm,.66)
    box(0,0,15.715,197.5,39.3,.84,cream)
    box(0,0,16.19,197.78,39.62,.31,accent)
    frustum(0,0,16.32,19.74,197.47,39.15,189,31,teal)
    box(0,0,20.18,182.71,21.41,1.71,dark)
    frustum(0,0,21.04,24.76,185.13,23.78,178.22,.131,copper)
    for s in [-1,1]:
        y=-17.401 if s==-1 else 19.12
        for i in range(-15,16):
            x = i*6.23
            for dx in [-1,1]:
                panel(x+1.55*dx,10.78*s,20.29,2.862,1.297,("8EB9BD",GLASS),s)
            if abs(i)<2:
                continue
            arched_window(x,y,8.537,2.18,6.164,cream,glass,s)
            panel(x,y+.03*s,5.094,5.338,5.741,dark,s)
            panel(x,y+.088*s,5.197,4.915,4.958,glass,s)
            for t in [-1,1]:
                panel(x+1.275*t,y+.149*s,5.263,.093,5.11,teal,s)
            panel(x,y+.145*s,6.539,4.924,.125,cream,s)
            panel(x,y+.15*s,5.165,.133,5.194,teal,s)
            panel(x,y+.06*s,1.662,5.161,1.61,gray,s)
            box(x+3.115,y+s*.083,4.51,.763,1.6,8.26,cream)
            box(x+3.115,y+s*.115,1.291,1.239,1.662,1.827,gray)
            box(x+3.115,y+s*.11,7.655,1.347,1.809,.622,accent)
            if s==-1:
                face([(x+u*2.758,y-d,h) for u,d,h in [(-1,.712,5.782),(1,.712,5.782),(1,3.255,4.837),(-1,3.255,4.837)]],teal)
                panel(x,y-3.256,4.619,5.529,.443,teal,s)
                panel(x,y-3.281,4.496,5.542,.051,"CEAA67",s)
        box(0,y+s*.334,8.188,196,.866,.467,accent)
        box(0,y+s*.318,15.221,196.37,1.151,.551,gray)
        # Tall center pavilion and triplet of round-headed entrances.
        box(0,19.772*s,10.29,19.66,3.1,20.184,warm)
        for j in [-1,0,1]:
            arched_window(j*5.538,21.412*s,.472,2.074,9.313,cream,dark,s)
            arched_window(j*5.538,21.421*s,11.323,1.955,6.15,cream,glass,s)
        for x in [-8.631,-2.774,2.774,8.631]:
            box(x,21.34*s,9.012,.753,1.633,17.575,cream)
            for h in [1.192,9.195,17.631]:
                box(x,21.38*s,h,1.134,1.89,.943,accent)
        box(0,21.22*s,10.746,19.99,2.23,.799,accent)
        box(0,21.162*s,18.847,19.994,2.026,1.647,gray)
        box(0,21.176*s,19.913,20.879,2.312,.58,accent)
        lettering("FERRY BUILDING",(0,22.231*s,18.858),(0,s),1.354,(accent,LETTERS))
        # End pavilions and shallow pediments.
        for t in [-1,1]:
            x=92.417*t
            box(x,18.451*s,9.182,13.611,3.819,18.02,warm)
            box(x,18.581*s,18.397,14.342,4.392,.553,accent)
            frustum(x,18.581*s,18.673,21.285,14.536,4.77,.146,4.32,cream)
            arched_window(x,20.471*s,2.862,4.086,13.262,accent,glass,s)
            for k in [-1,1]:
                box(x+k*5.814,20.288*s,9.19,.849,.965,17.988,cream)
                box(x+k*5.814,20.288*s,1.368,1.113,1.158,1.996,gray)
            panel(x,20.761*s,7.914,9.667,.515,warm,s)
    # Clock tower. Both axes feature inset clocks with raised hands.
    box(0,-11.789,35.317,14.715,14.715,32.213,cream,.251)
    for h,w,t,c in [(24.63,15.485,.774,gray),(25.18,15.796,.317,accent),
                    (39.812,15.718,.758,warm),(40.29,15.962,.328,accent),
                    (51.16,15.998,.847,gray),(51.881,16.71,.656,cream)]:
        box(0,-11.789,h,w,w,t,c,.14)
    for i in range(4):
        a=i*pi/2
        def pt(u,r,h):
            return (u*cos(a)+r*sin(a),u*sin(a)-r*cos(a)-11.789,h)
        for t in [-1,1]:
            beam(pt(t*6.31,7.373,25.41),pt(t*6.31,7.373,50.719),.781,warm)
        for j in [-1,0,1]:
            face([pt(3.149*j+u,7.416,z) for u,z in [(-.8,26.172),(.8,26.172),(.8,38.597),(-.8,38.597)]],gray)
            for h in [27.7,31.8,35.9]:
                face([pt(j*3.149+u,7.49,h+z) for u,z in [(-.626,-1.312),(.626,-1.312),(.626,1.312),(-.626,1.312)]],glass)
        beam(pt(0,7.341,45.794),pt(0,7.749,45.794),9.731,gray,rounds=24)
        beam(pt(0,7.748,45.794),pt(0,7.963,45.794),8.849,dark,rounds=24)
        face([pt(4.048*cos(j*pi/12),7.997,45.794+4.048*sin(j*pi/12)) for j in range(24)],(cream,BACKLIT))
        for j in range(12):
            a1 = j*pi/6
            u,v = cos(a1),sin(a1)
            face([pt(u*r-v*w,8.052,45.794+v*r+u*w) for r,w in [(3.131,-.147),(3.883,-.147),(3.883,.147),(3.131,.147)]],dark)
        for u,z in [(-2.16,1.079),(1.145,3.064)]:
            beam(pt(0,8.194,45.794),pt(u,8.194,45.794+z),.285,dark)
    # The arcaded belfry rises into an octagonal, copper-clad spire.
    box(0,-11.789,56.524,9.145,9.145,8.9,dark)
    for s in [-1,1]:
        for d in [-5.822,-1.962,1.962,5.822]:
            cyl(d,-11.789+s*5.822,52.14,61.376,.715,cream,8,.586)
            cyl(d,-11.789+s*5.822,60.092,61.111,.924,accent,8)
            if abs(d)<4:
                cyl(5.822*s,-11.789+d,52.14,61.376,.715,cream,8,.586)
                cyl(5.822*s,-11.789+d,60.092,61.111,.924,accent)
    box(0,-11.789,61.681,14.848,14.848,1.367,cream)
    box(0,-11.789,62.672,15.335,15.335,.734,warm)
    cyl(0,-11.789,63.027,65.976,7.734,copper,8,5.464,pi/8)
    cyl(0,-11.789,65.976,71.622,5.464,teal,8,.666,pi/8)
    cyl(0,-11.789,71.622,75.31,.225,"C7A25F",6,.143)
    mesh("ferry")


def sutro():
    # The recognizable three-forked silhouette, exposed steel lattice and
    # alternating aircraft-visibility bands on a broad triangular tripod.
    warm, red, dark = "F2EBDE","DC432D","992E24"
    steel, shadow = "939B9E","425267"
    def p(i,z):
        radius = 9.69+abs(z-109)*.157
        a = i*tau/3-pi/2
        return Vector((radius*cos(a),radius*sin(a),z))
    for i in range(3):
        x,y,_=p(i,0)
        cyl(x,y,-15,3.844,4.633,"897963",8,3.916)
        cyl(x,y,3.844,5.127,4.741,"B2A998")
        for j in range(12):
            z0,z1=j*18.5,(j+1)*18.5
            a,b=p(i,z0),p(i,z1)
            c=warm if j%2==0 else red
            beam(a,b,2.641,c,rounds=6)
            for s in [-1,1]:
                beam(a+Vector((s*1.188,0,0)),b+Vector((s*1.188,0,0)),.422,c)
            if j%2==0:
                beam(a,p(i+1,z0),1.253,c)
                beam(a,p(i+1,z0+37),.729,c)
                beam(b,p(i+1,z1),.649,red)
            else:
                beam(b,p(i+1,z1-37),.729,red)
            if j in [1,5,8,10]:
                u,v,_=p(i,z1)
                beam((u,v,z1),(u,v-3.49,z1),2.642,steel,rounds=6,end=1.08)
        a,b=p(i,222),p(i+1,222)
        beam(a,b,2.21,red,2.91)
        beam(a-Vector((0,0,7.17)),b-Vector((0,0,7.17)),1.12,red)
        for j in range(10):
            beam(a.lerp(b,j/10)-Vector((0,0,7.17*(j%2))),a.lerp(b,(j+1)/10)-Vector((0,0,7.17*(1-j%2))),.683,red)
        x,y,_=a
        cyl(x,y,221.1,224.17,2.309,red,8,2.76)
        for k in range(9):
            h=224.17+k*8.1
            r=1.86-.137*k
            c=red if k%2==0 else warm
            cyl(x,y,h,h+8.1,r,c,6,r-.137)
            if k<6:
                for j in range(3):
                    dx,dy=cos(j*tau/3),sin(j*tau/3)
                    beam((x+dx*r,y+dy*r,h),(x+dx*(r+.951),y+dy*(r+.951),h),.337,c)
                    beam((x+dx*(r+.951),y+dy*(r+.951),h-2.211),(x+dx*(r+.951),y+dy*(r+.951),h+2.211),.433,c)
        cyl(x,y,297.069,298.2,.517,("FF5A30",AIRCRAFT),6)
    cyl(0,0,82.44,98.11,5.199,steel,8)
    for h in [82.33,91.24,98.12]:
        cyl(0,0,h,h+.91,8.61,red,8)
    box(-9,12,-2.59,10,16.64,14.64,steel)
    box(-9,12,4.887,10.722,17.431,.693,warm)
    panel(-9,3.57,2.22,3.47,4.321,shadow,-1)
    mesh('sutro')


def city_hall():
    granite, stone, cream = "9E928B","C9BEB0","E7DECE"
    trim, glass, copper, gold = "B6AE9F",("405668",GLASS),"558789","E3B55D"
    box(0,0,-3.62,125,91,8.031,granite,.967)
    box(0,0,14.77,122.041,70.15,28.891,stone,.893)
    box(0,0,27.218,123.094,71.47,1.679,cream,.935)
    box(0,0,29.296,124.108,72.114,.571,cream,.416)
    box(0,0,30.881,122.985,71.576,2.572,granite,.351)
    for x in [-49,49]:
        box(x,0,16.311,24.747,78.83,32.242,stone,.344)
        for h,c in [(8.711,granite),(26.119,cream),(28.411,trim),(32.921,cream)]:
            box(x,0,h,25.717,80.421,.972,c,.454)
        frustum(x,0,33.401,36.43,24.821,78.818,20.104,66.415,"8B8C8A")
        for j in range(12):
            y = j*6.17-33.94
            for z,h in [(4.7,4.611),(15.733,9.65),(23.591,3.829),(30.683,2.291)]:
                face([(x+(12.461 if x>0 else -12.461),y+a*1.44,z+b*h/2) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]],glass)
    # Deep projecting double colonnades framing each entrance.
    for s in [-1,1]:
        for i in range(-10,11):
            if abs(i)<3:
                continue
            x=5.748*i
            y=s*(39.529 if abs(i)>6 else 35.19)
            panel(x,y,4.421,2.594,4.545,glass,s)
            panel(x,y,17.72,2.89,14.691,glass,s)
            for h in [14.68,20.871]:
                panel(x,y+.07*s,h,3.921,.445,cream,s)
            panel(x,y+.072*s,17.768,.122,14.672,trim,s)
            cyl(x-2.82,y+1.066*s,9.316,24.31,.847,cream,8,.651)
            cyl(x-2.82,y+1.066*s,8.966,10.486,1.018,trim)
            cyl(x-2.82,y+1.066*s,24.31,25.679,.813,cream,8,1.361)
            box(x-2.82,y+1.066*s,25.841,2.733,2.478,.579,trim)
        box(0,35.72*s,16.71,30.434,7.979,32.801,cream,.182)
        for i in [-1,0,1]:
            arched_window(i*7.667,39.832*s,2.048,2.916,17.59,stone,glass,s)
            panel(i*7.667,39.846*s,22.49,5.866,3.552,glass,s)
        for i in [-3,-2,-1,0,1,2,3]:
            x=i*4.491
            cyl(x,42.477*s,7.9,26.79,1.009,cream,10,.788)
            cyl(x,42.477*s,25.13,26.81,.89,stone,10,1.548)
            box(x,42.477*s,8.801,2.553,2.519,1.66,stone)
            box(x,42.477*s,4.722,2.671,2.71,6.21,cream)
        box(0,41.364*s,27.664,31.808,7.371,1.922,trim)
        box(0,41.364*s,29.488,32.714,7.669,2.052,cream)
        box(0,41.364*s,30.662,33.317,8.031,.562,stone)
        frustum(0,41.364*s,30.941,36.574,32.855,7.211,.181,7.187,cream)
        face([(-13.719,45.057*s,31.317),(13.719,45.057*s,31.317),(0,45.057*s,35.944)],trim)
        lettering("CITY HALL",(0,45.312*s,29.511),(0,s),1.654,granite)
        for j in range(6):
            box(0,40*s,.434+j*.251,28,11-j*.631,.251,stone)
    # A columned cylindrical drum separated from the ribbed dome by gold leaf.
    for h1,h2,r,c in [(31,34.41,23.71,stone),(34.41,35.191,24.171,cream),(35.19,41.61,21.571,stone),
                        (41.61,42.75,22.079,cream),(42.75,59.4,17.548,granite),(59.41,60.39,20.81,cream),
                        (60.39,63.34,19.717,stone),(63.34,64.47,20.466,cream),(64.47,66.519,19.276,copper)]:
        cyl(0,0,h1,h2,r,c,24)
    for i in range(24):
        t=i*tau/24
        x,y = cos(t),sin(t)
        cyl(19.01*x,19.01*y,42.74,59.5,.821,cream,8,.678)
        cyl(19.01*x,19.01*y,42.74,43.912,1.007,trim)
        cyl(19.01*x,19.01*y,57.962,59.317,.722,cream,8,1.186)
        ang=t+pi/24
        dx,dy = cos(ang),sin(ang)
        face([(17.645*dx+u*dy,17.645*dy-u*dx,z) for u,z in [(-1.116,45.472),(1.116,45.472),(1.116,56.73),(-1.116,56.73)]],glass)
        beam((x*19.735,y*19.735,61.663),(x*20.089,y*20.089,61.663),1.331,gold,rounds=6)
    for j in range(8):
        def curve(k):
            return 18.817*cos(k*.1721),66.519+17.839*sin(k*.1721)
        r,h=curve(j)
        r2,h2=curve(j+1)
        cyl(0,0,h,h2,r,copper,24,r2,caps=False)
        for k in range(12):
            x,y=cos(k*pi/6),sin(k*pi/6)
            beam((x*r,y*r,h),(x*r2,y*r2,h2),.436,gold,cap=False)
    cyl(0,0,83.738,84.693,4.826,gold,16)
    cyl(0,0,84.693,89.015,2.961,glass,12)
    for i in range(8):
        cyl(cos(i*pi/4)*3.194,sin(i*pi/4)*3.194,84.693,89.016,.394,cream,6)
    cyl(0,0,89.015,89.76,4.041,cream,12)
    cyl(0,0,89.76,92.143,3.668,copper,12,.714)
    cyl(0,0,92.143,94.076,.573,gold,8,.178)
    mesh("hall")



def stadium():
    """Waterfront ballpark. Home plate at the south end, scoreboard to the north."""
    green, pine, teal = "618B43","265052","408779"
    dirt, brick, mortar = "C27C4D","B4583B","D69F71"
    cream, dark, glass = "FFE4B1","253245",("496F83",GLASS)
    box(0,0,-3.893,210,205,8.126,"957967",26)
    box(0,0,.551,206,201,.983,green,29.11)

    # Checkerboard grass, warning track, baselines and infield diamond.
    for j in range(-7,7):
        color="6E9C4C" if j%2 else "6A9243"
        face(rect(0,(j+.5)*10,1.085,143.4,10),color)
    plate=-45.8
    def infield(radius,y,h,n=32):
        return [(radius*cos(j*tau/n),y+radius*sin(j*tau/n),h) for j in range(n)]
    face(infield(29.3,plate+20,1.128),dirt)
    bases=[(0,plate),(19.4,plate+19.4),(0,plate+38.8),(-19.4,plate+19.4)]
    face([(x*.813,plate+19.4+(y-plate-19.4)*.813,1.177) for x,y in bases],"699745")
    for x,y in bases:
        face(infield(3.75,y,1.252,16) if x==0 else [(x+a,b,c) for a,b,c in infield(3.75,y,1.252,16)],dirt)
        face([(x+u*.59,y+v*.59,1.367) for u,v in [(0,-1),(1,0),(0,1),(-1,0)]],cream)
    cyl(0,plate+18.44,1.176,1.441,2.71,dirt,16,2.42)
    face(rect(0,plate+18.44,1.463,1.13,.367),cream)
    for s in [-1,1]:
        face([(s*.212,plate,1.317),(s*72.119,plate+72,1.317),
              (s*72.119,plate+72.431,1.317),(s*.181,plate+.37,1.317)],cream)
        cyl(72*s,plate+72,1.14,27,.208,"F1C552",6)
    # Continuous brick perimeter with close-range painted lintels, raised
    # columns and two different-height tiers of stepped spectator seating.
    def ring(i,r,h):
        a=i*pi/16
        return (r*cos(a),r*.988*sin(a),h)
    def strip(i,r,h,d,k,c):
        face((ring(i,r,h),ring(i+1,r,h),ring(i+1,d,k),ring(i,d,k)),c)
    for i in range(32):
        high = i>=14 or i<2
        height = 27.29 if high else 15.87
        face((ring(i,68.71,1.1),ring(i+1,68.71,1.1),ring(i+1,74,1.1),ring(i,74,1.1)),dirt)
        strip(i,74,1.06,74,5.438,pine)
        strip(i,74,5.438,74.54,5.438,cream)
        for j in range(7):
            strip(i,74.54+1.51*j,5.438+1.38*j,76.05+1.51*j,6.818+1.38*j,teal if j%2 else pine)
        strip(i,85.11,15.098,88.74,15.095,"A99281")
        if high:
            strip(i,88.74,15.095,88.74,18.918,dark)
            for j in range(6):
                strip(i,88.74+1.56*j,18.918+1.35*j,90.30+1.56*j,20.268+1.35*j,teal if j%2 else pine)
            strip(i,98.1,27.018,100.2,27.31,dark)
            strip(i,86.1,32.79,101.44,34.19,teal)
            strip(i,85.83,32.327,86.18,32.978,pine)
            strip(i,101.44,34.19,101.44,33.42,pine)
            beam(ring(i,99,21.5),ring(i,99,34.16),.58,pine,cap=False)
            beam(ring(i,99,28.91),ring(i,89,33.062),.42,pine,cap=False)
        else:
            strip(i,88.74,15.095,100.21,15.87,teal)
        strip(i,100.2,.141,100.2,height,brick)
        strip(i,100.43,height-.61,100.43,height+.16,mortar)
        strip(i,100.45,1.12,100.45,2.209,"9D503A")
        strip(i,100.45,9.241,100.45,9.812,mortar)
        beam(ring(i,100.27,.284),ring(i,100.27,height+.21),1.639,brick,1.845)
        if high:
            strip(i,100.31,18.912,100.31,23.709,glass)
            strip(i,100.34,23.709,100.34,24.1,cream)
        def facade(u,z,r=100.43):
            return Vector(ring(i,r,z)).lerp(Vector(ring(i+1,r,z)),u)
        for j in range(4):
            a,b = (j+.13)/4,(j+.87)/4
            for low,top,c in [(2.217,8.883,dark),(11.293,14.368,glass)]:
                face((facade(a,low),facade(b,low),facade(b,top),facade(a,top)),c)
                face((facade(a,top,100.519),facade(b,top,100.519),
                      facade(b,top+.335,100.519),facade(a,top+.335,100.519)),mortar)
        if high:
            for j in range(2):
                beam(facade(j*.5+.25,19.03),facade(j*.5+.25,height),.487,brick,cap=False)
        for r,h,d,k in [(74.572,5.56,85.114,15.252)]+([(88.84,19.014,98.104,27.12)] if high else []):
            face((ring(i,r,h),ring(i+.079,r,h),ring(i+.079,d,k),ring(i,d,k)),"B5A593")
    # Main gates and home-plate facade.
    for s in [-1,1]:
        x=20.724*s
        box(x,-96.236,14.19,11.71,9.87,28.42,brick,.62)
        box(x,-96.236,27.644,12.611,10.74,.921,mortar,.62)
        frustum(x,-96.236,28.204,32.501,12.753,10.973,6.618,4.53,teal)
        cyl(x,-96.236,32.5,38,.137,pine,6)
        face([(x,-96.236,37.834),(x+5,-96.236,37.117),(x,-96.236,35.86)],"E45130")
        arched_window(x,-101.244,2.147,3.718,20.276,mortar,glass,-1)
        panel(x,-101.329,10.781,7.751,.488,mortar,-1)
    box(0,-101.337,13.537,31.798,1.141,5.18,pine)
    panel(0,-101.963,15.952,31.662,.221,mortar,-1)
    panel(0,-101.963,11.177,31.662,.215,mortar,-1)
    lettering("SAN FRANCISCO",(0,-102.009,13.517),(0,-1),2.519,cream)
    for x in range(-14,15,4):
        box(x,-100.837,5.866,.394,.661,10.378,pine)
    # Center-field scoreboard, sponsor-free and visible from both approaches.
    for s in [-1,1]:
        box(17.281*s,84,21.913,2.127,2.58,21.143,pine)
    box(0,84,31.113,48.115,2.214,17.281,pine)
    panel(0,82.827,31.142,45.718,14.831,dark,-1)
    lettering("BAY  BALL",(0,82.704,32.273),(0,-1),4.79,("FBB637",LETTERS))
    lettering("SAN FRANCISCO",(0,85.237,31.173),(0,1),3.749,(cream,LETTERS))
    for s in [-1,1]:
        panel(0,84+s*1.207,25.912,43.51,.631,"EF693D",s)
    # Exposed steel light standards, each topped by three rows of lamps.
    for i in [3,12,16,20,28,31]:
        for s in [-1,1]:
            a,b = ring(i+s*.158,96,13),ring(i+s*.158,96,47)
            beam(a,b,.664,pine)
            for j in range(3):
                beam(ring(i+s*.158,96,21+j*7),ring(i-s*.158,96,28+j*7),.314,pine,cap=False)
        for j in range(3):
            beam(ring(i-.467,96,43.18+j*2.21),ring(i+.467,96,43.18+j*2.21),2.097,pine,.911)
            for k in range(10):
                a=i-.419+k*.093
                face([ring(a+u*.041,94.991,43.18+j*2.21+v*.831) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],("FFE797",FLOODLIGHT))
    mesh("stadium")



bridge()
bay_bridge()
stadium()
ferry()
sutro()
city_hall()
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
    export_attributes=True, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE',
    export_animations=False, export_cameras=False, export_lights=False)
