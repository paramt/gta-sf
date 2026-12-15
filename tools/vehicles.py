"""Blender coachwork, transit and signal models. Use tools/people.py for street characters.
Run from the project root:
    blender -b --factory-startup -P tools/vehicles.py
Pass -- hero (or another asset name) to regenerate a single model.
"""
from pathlib import Path
from math import sin, cos, tau, sqrt, radians, exp
from functools import lru_cache
import sys
import bpy
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / 'public' / 'models'
DIR.mkdir(parents=True, exist_ok=True)
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []

X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
SIDES = (-1, 1)
DARK, RUBBER, TIRE = '101420','20212b','2d2d36'
WHITE, CHROME, STEEL, SHADE = 'fff9eb', 'dae4e3','8b9da8','526075'
AMBER, RED, BRAKE, CREAM, GOLD = 'ff9e23','ad1727','ff292a','ffe9b2','eca125'
GLASS, GLINT, EDGE = '193045','314b5e','0d1825'

@lru_cache(None)
def rgb(h):
    def linear(c):
        x = c / 255.
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(linear(c) for c in bytes.fromhex(h)) + (1.,)

def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global chunks
    chunks = {}

# All geometry uses Blender's Z up and +Y front convention, with the
# actor pivot at ground level. The exporter handles glTF's up axis.
class Part:
    def __init__(self, name, center=(0,0,0), finish='enamel'):
        self.name, self.center, self.finish = name, V(center), finish
        self.points, self.faces, self.colors = [], [], []
        self.smooth = []
        chunks[name] = self

    def add(self, color, points, normal):
        p = [V(q) for q in points]
        if len(p) < 3: return
        if (p[1]-p[0]).cross(p[2]-p[0]).dot(V(normal)) < 0:
            p.reverse()
        i = len(self.points)
        self.points.extend(p)
        self.colors.extend([rgb(color)]*len(p))
        self.faces.append(tuple(range(i, i + len(p))))

    def box(self, color, at, dim, bevel=0, axes=(X,Y,Z)):
        c, (x,y,z), (a,b,d) = V(at), V(dim)*.5, axes
        if bevel:
            q = min(x*.95,y*.95,z*.95,bevel)
            self.loft(color, [[c+a*u+b*v+d*h for u,v in corners(w,l,r)]
                for h,w,l,r in [(-z,x-q,y-q,.001),(-z+q,x,y,q),(z-q,x,y,q),(z,x-q,y-q,.001)]])
            return
        for u, v, w in ((a*x,b*y,d*z), (b*y,d*z,a*x), (d*z,a*x,b*y)):
            for s in SIDES:
                self.add(color, [c+s*u+i*v+j*w for i,j in ((1,1),(1,-1),(-1,-1),(-1,1))],s*u)

    def loft(self, color, rings, cap=True):
        centers = [sum(r,V())/len(r) for r in rings]
        if cap:
            self.add(color,rings[0],centers[0]-centers[1])
            self.add(color,rings[-1],centers[-1]-centers[-2])
        for i, (a,b) in enumerate(zip(rings,rings[1:])):
            for j in range(len(a)):
                self.add(color,[a[j-1],a[j],b[j],b[j-1]],a[j]+a[j-1]-centers[i]*2)

    def tube(self,color,p,q,r,s=None,n=8,cap=True,phase=0):
        p, q = V(p), V(q)
        t = (q-p).normalized()
        u = t.cross(Z if abs(t.z)<.98 else Y).normalized()
        v = t.cross(u)
        self.loft(color, [[c+radius*(u*cos(tau*i/n+phase)+v*sin(tau*i/n+phase)) for i in range(n)]
                          for c,radius in [(p,r),(q,s if s is not None else r)]], cap)

    def beam(self,color,p,q,width):
        p,q = V(p),V(q)
        t = (q-p).normalized()
        u = t.cross(Z if abs(t.z)<.98 else Y).normalized()
        self.box(color,(p+q)/2,(width,width,(q-p).length),axes=(u,t.cross(u),t))

    def finalize(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([p-self.center for p in self.points], [], self.faces)
        mesh.update()
        for start, end in self.smooth:
            for i in range(start, end): mesh.polygons[i].use_smooth=True
        col = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
        col.data.foreach_set('color',[k for c in self.colors for k in c])
        mesh.color_attributes.active_color_index = 0
        mat = bpy.data.materials.get(self.finish)
        if mat is None:
            mat = bpy.data.materials.new(self.finish)
            if bpy.app.version < (5,0,0): mat.use_nodes=True
            mat.use_backface_culling = True
            tree = mat.node_tree
            shader = tree.nodes.get('Principled BSDF')
            shader.inputs['Roughness'].default_value = {'enamel':.36, 'vinyl':.65, 'fabric':.9}.get(self.finish,.38)
            colNode = tree.nodes.new('ShaderNodeVertexColor')
            colNode.layer_name = 'Color'
            tree.links.new(colNode.outputs['Color'], shader.inputs['Base Color'])
        mesh.materials.append(mat)
        obj = bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = self.center

def corners(a,b,r):
    return [(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]

def save(name):
    for part in chunks.values(): part.finalize()
    print(name, 'triangles',sum(sum(len(p)-2 for p in part.faces) for part in chunks.values()))
    bpy.ops.export_scene.gltf(filepath=str(DIR/(name+'.glb')),export_format='GLB',
       export_texcoords=False, export_animations=False, export_vertex_color='ACTIVE', export_yup=True)

def wheel(side,back,x,y,r,width,rim=CHROME):
    center=V((x*side,y,r))
    w=Part('wheel'+('R' if back else 'F')+('R' if side>0 else 'L'),center,'vinyl')
    n=22
    def point(d,rho,t):
        return center+V((side*width*d,r*rho*cos(t),r*rho*sin(t)))
    def ring(col,profile):
        spin(w,col,center,side*X,[(rho*r,d*width) for rho,d in profile],n)
    ring(RUBBER,[(.02,-.36),(.91,-.44),(1,-.27),(1,.3),(.93,.45),(.79,.50),(.60,.48)])
    ring(rim,[(.61,.47),(.60,.51),(.53,.5),(.47,.44)])
    ring(SHADE,[(.47,.44),(.34,.47),(.02,.48)])
    ring(rim,[(.34,.47),(.29,.53),(.02,.54)])
    for i in range(9):
        a=tau*i/9
        w.add(DARK,[point(.479,rad,a+offset) for rad,offset in
                     [(.36,-.18),(.455,-.135),(.455,.135),(.36,.18)]],side*X)
    return w

def interpolate(rows,y):
    for a,b in zip(rows,rows[1:]):
        if y <= b[0]+.0001:
            t = max(0,min(1,(y-a[0])/(b[0]-a[0])))
            return [u+(v-u)*t for u,v in zip(a,b)]
    return rows[-1]

def chassis(b,paint,rows,axles,r,wheel_w,track,rim=CHROME):
    # Stations specify half width and shoulder height along a longitudinal spine.
    arches=[]
    for i,cy in enumerate(axles):
        for side in SIDES:
            wheel(side,i==0,track,cy,r,wheel_w,rim)
        for a in [170,152,132,111,90,69,48,28,10]:
            arches.append(cy+cos(radians(a))*r*1.17)
        arches.extend([cy-1.23*r,cy+1.23*r])
    ys=sorted(set(arches+[row[0] for row in rows]))
    sec=[]
    for y in ys:
        _,w,h=interpolate(rows,y)
        dist=min(abs(cy-y) for cy in axles)
        floor=.21 if dist > 1.16*r else r + sqrt(max(0,(1.17*r)**2-dist**2))
        sec.append((y,w,h,floor))
    panels={}
    for side in SIDES:
        skirt=[]
        for y,w,h,floor in sec:
            skirt.append([V((side*(w+off),y,z)) for off,z in [
                (-.105,h),(-.051,h-.007),(-.019,h-.024),(-.004,h-.054),
                (0,h-.119),(-.018,linear(h-.119,floor,.74)),(-.038,floor)]])
        skin(b,paint,skirt,side*X)
        skin(b,DARK,[[row[-1],row[-1]-side*.29*X] for row in skirt],-Z)
        panels[side]=skirt
    skin(b,paint,[[V((d*(w-.105),y,h+.018*(1-d*d))) for d in (-1,-.55,0,.55,1)]
                 for y,w,h in rows],Z)
    for i,d in [(0,-1),(-1,1)]:
        y,w,h=rows[i]
        ring=panels[-1][i][::-1]+[V((k*(w-.105),y,h+.018*(1-k*k))) for k in [-.55,0,.55]]
        b.add(paint,ring+panels[1][i],d*Y)
    b.box(DARK,(0,.0,.305),(track*2-wheel_w-.015,ys[-1]-ys[0]-.08,.19))

def panel(mesh, four, normal, color, margin=.055, trim=CHROME,glint=True):
    # Corner points are lower left, lower right, upper right, upper left.
    p,q,r,s = map(V,four)
    def coord(u,v): return (p*(1-u)+q*u)*(1-v)+(s*(1-u)+r*u)*v
    width=(q-p).length
    height=(s-p).length
    def segment(c,u,v,u2,v2):
        mesh.add(c,[coord(u,v),coord(u2,v),coord(u2,v2),coord(u,v2)],normal)
    x,y=margin/width,margin/height
    for i,c in enumerate((trim,EDGE)):
        a,b=x*i*.5,y*i*.5
        A,B=x*(i+1)*.5,y*(i+1)*.5
        segment(c,a,b,1-a,B)
        segment(c,a,1-B,1-a,1-b)
        segment(c,a,B,A,1-B)
        segment(c,1-A,B,1-a,1-B)
    if glint:
        segment(color,x,y,1-x,.65)
        segment(GLINT,x,.65,1-x,1-y)
    else: segment(color,x,y,1-x,1-y)

def cabin(b,color,base,roof,pillars=(),trim=CHROME):
    back,front,w,z=base
    lo,hi,r,h=roof
    # Curved glass and cant rails. Keep each skin to a handful of strips,
    # as many dozens of these vehicles share the same batch.
    van=h>1.9
    for d,y,u in ((-1,back,lo),(1,front,hi)):
        def windshield(a,f):
            return V((a*(linear(w,r,f)+.021*sin(f*tau*.5)), linear(y,u,f)+d*(1-a*a)*(.019 if van else .071),
                      linear(z-.014,h,f)+.019*(1-a*a)*f))
        def side(a,f):
            s=sin(f*tau*.5)
            return V((d*(linear(w,r,f)+.021*s),
                      linear(linear(back,lo,f),linear(front,hi,f),a),linear(z-.014,h,f)))
        for frame,n,x0,x1,v0,v1 in [(windshield,d*Y,-1,1,.105,.91),(side,d*X,0,1,.105,.91)]:
            intervals=[x0,linear(x0,x1,.046),linear(x0,x1,.059),linear(x0,x1,.071),
                       linear(x0,x1,.28),linear(x0,x1,.5),linear(x0,x1,.72),
                       linear(x0,x1,.929),linear(x0,x1,.941),linear(x0,x1,.954),x1]
            us=[intervals[:2],intervals[1:3],intervals[2:4],intervals[3:8],intervals[7:9],
                intervals[8:10],intervals[9:]]
            for start,end,col in [(0,v0-.04,color),(v0-.04,v0,trim),(v1,v1+.034,trim),
                                  (v1+.034,1,color)]:
                skin(b,col,[[frame(a,t) for a in intervals] for t in (start,end)],n)
            for a,col in zip(us,[color,trim,EDGE,GLASS,EDGE,trim,color]):
                skin(b,col,[[frame(v,f) for v in a] for f in (v0,.5,v1)],n)
        for lower,upper in pillars:
            pts=[]
            for f in [.056,.5,.966]:
                y=linear(lower,upper,f)
                t=(y-linear(back,lo,f))/(linear(front,hi,f)-linear(back,lo,f))
                mid=side(t,f)+d*X*.005
                pts.append([mid+Y*k for k in (-.034,.034)])
            skin(b,EDGE,pts,d*X)
        if d==1:
            for a in (-.435,.43):
                line(b,EDGE,[windshield(v,.15+.046*(v-a))+Y*.018 for v in interval(a-.357,a+.357,5)],.009,4)
    def top(u,v):
        s=sin(v*tau*.5)
        return V((u*r,linear(lo,hi,v)+linear(-1,1,v)*(.019 if van else .071)*(1-u*u),
                  h+.019*(1-u*u)+(.033-.02*u*u)*s))
    us=[-1,-.908,-.882,-.858,-.44,0,.44,.858,.882,.908,1]
    skin(b,color,[[top(u,v) for u in us] for v in interval(0,1,5)],Z)

def plate(b,y,z):
    b.box(DARK,(0,y,z),(.535,.038,.235),.015)
    b.box(CHROME,(0,y-.021,z),(.482,.016,.211))
    b.box('152442',(0,y-.031,z),(.46,.011,.194))
    glyphs={
        'B': [[(0,0),(0,6),(2,6),(3,5.5),(3,3.8),(2,3),(0,3)],[(2,3),(3,2.5),(3,.6),(2,0),(0,0)]],
        'A': [[(0,0),(0,4),(1,6),(2,6),(3,4),(3,0)],[(0,2.5),(3,2.5)]],
        'Y': [[(0,6),(1.5,3),(3,6)],[(1.5,3),(1.5,0)]],
        '6': [[(3,6),(1,6),(0,5),(0,1),(.6,0),(2.4,0),(3,1),(3,2.5),(2.4,3.3),(0,3.3)]],
        '8': [[(.6,3),(0,4),(0,5.3),(.6,6),(2.4,6),(3,5.3),(3,4),(2.4,3),(.6,3),(0,2),(0,.7),(.6,0),(2.4,0),(3,.7),(3,2),(2.4,3)]],
    }
    def v(x,h): return V((x*.016,y-.038,z-.06+.016*h))
    for letter,offset in zip('BAY68',(-12,-7.3,-2.6,4,8.7)):
        for line in glyphs[letter]:
            for a,c in zip(line,line[1:]):
                p,q=v(a[0]+offset,a[1]),v(c[0]+offset,c[1])
                t=(q-p).normalized()*.0078
                u=Y.cross(t)
                b.add('ffcb51',[p-t-u,p-t+u,q+t+u,q+t-u],-Y)
    # Raised registration text on the enamel plate.
    lettering(b,'CALIFORNIA',(0,y-.038,z+.061),.0032,'ebbe69',-Y)
    for side in SIDES:
        b.add(STEEL,[v(9*side,7),v(10*side,7),v(10*side,8),v(9*side,8)],-Y)


# Smooth bicubic coachwork. Skin patches share vertices throughout each
# continuous surface. Split patches only at the rolled edges and shut lines.
def skin(part, color, rows, normal, wrap=False):
    start, base, n = len(part.faces), len(part.points), len(rows[0])
    for row in rows:
        part.points.extend(V(pt) for pt in row)
        part.colors.extend([rgb(color)]*n)
    if normal is not None:
        center = len(rows)//2-1
        k = n//2-1
        a,b,c = rows[center][k], rows[center][k+1], rows[center+1][k]
        reverse = (V(b)-V(a)).cross(V(c)-V(a)).dot(normal) < 0
    else:
        reverse = False
    for i in range(len(rows)-1):
        for j in range(n if wrap else n-1):
            a, b = base + i*n + j, base + i*n + (j+1)%n
            f = (a,b,b+n,a+n)
            part.faces.append(f[::-1] if reverse else f)
    part.smooth.append((start,len(part.faces)))

def linear(a,b,t): return a+(b-a)*t
def interval(a,b,n): return [linear(a,b,i/n) for i in range(n+1)]
def bell(x): return exp(-x*x)

def spline(stations, y):
    # Cubic Hermite interpolation with one-sided end derivatives.
    for i,(a,b) in enumerate(zip(stations,stations[1:])):
        if b[0]>=y-.00001:
            before=stations[max(0,i-1)]
            after=stations[min(len(stations)-1,i+2)]
            length=b[0]-a[0]
            t=min(1,max(0,(y-a[0])/length))
            result=[]
            for k in range(1,len(a)):
                m=(b[k]-before[k])*length/(b[0]-before[0])
                n=(after[k]-a[k])*length/(after[0]-a[0])
                result.append(linear(a[k],b[k],t*t*(3-2*t))+t*(1-t)*(m*(1-t)-n*t))
            return result
    return stations[-1][1:]

def line(b,color,points,r,n=6):
    points=list(map(V,points))
    rows=[]
    for i,p in enumerate(points):
        t=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized()
        if i==0: axis=X if abs(t.x)<.86 else Z
        u=t.cross(axis).normalized()
        axis=u.cross(t).normalized()
        rows.append([p+r*(axis*cos(j*tau/n)-u*sin(j*tau/n)) for j in range(n)])
    # Angles run clockwise relative to the line's tangent.
    skin(b,color,rows[::-1],None,True)

def round_rect(w,h,r,segments=5):
    return [(x*(w-r)+r*cos(t),y*(h-r)+r*sin(t))
            for i,(x,y) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
            for t in interval(tau*i/4,tau*(i+1)/4,segments)]

def surround(b,col,center,n,pairs,res=4):
    # Rounded, extruded lens or recess. Each station describes a contour,
    # followed by the depth of that contour along the normal.
    n=V(n).normalized()
    x=Z.cross(n).normalized()
    rings=[]
    for w,h,r,d in pairs:
        rings.append([V(center)+n*d+x*u+Z*v for u,v in round_rect(w,h,r,res)])
    skin(b,col,rings,None,True)
    return rings[-1]

def insert(b,col,center,n,w,h,r,depth,bevel=.005):
    rings=[(w,h,r,0),(w,h,r,depth-bevel),(w-bevel,h-bevel,max(.001,r-bevel),depth)]
    b.add(col,surround(b,col,center,n,rings),n)

def spin(b,col,origin,axis,section,n=32):
    # Radial lathe. Consecutive (radius, depth) stations go from the back
    # edge of the object toward its visible face and finally in to its axis.
    axis=V(axis).normalized()
    u=axis.cross(Z if abs(axis.z)<.99 else Y)
    v=axis.cross(u)
    skin(b,col,[[V(origin)+d*axis+r*(u*cos(t*tau/n)+v*sin(t*tau/n)) for t in range(n)]
               for r,d in section],None,True)

def forged_wheel(s,back,x,y,r):
    origin=V((s*x,y,r))
    m=Part('wheel'+('R' if back else 'F')+('R' if s>0 else 'L'),origin,'vinyl')
    axis=s*X
    def turn(col,*profile,n=56):
        spin(m,col,origin,axis,profile,n)
    def p(a,rad,d):
        return origin+V((s*d,rad*cos(a),rad*sin(a)))
    # Rounded blackwall, tread channels, safety bead and concentric rim lips.
    turn(RUBBER,(.001,-.10),(.304,-.12),(.338,-.109),(.351,-.096),(.357,-.081),
         (.359,-.063),(.356,-.06),(.356,-.056),(.36,-.053),(.36,-.004),(.355,-.002),
         (.355,.002),(.36,.004),(.36,.053),(.356,.056),(.356,.06),(.359,.063),
         (.357,.081),(.351,.096),(.342,.109),(.326,.118),(.306,.124),(.278,.124),
         (.258,.121),(.246,.117),(.236,.117))
    turn('36383b',(.324,.12),(.32,.122),(.316,.121))
    turn(TIRE,(.264,.124),(.26,.126),(.256,.124))
    turn(CHROME,(.243,.108),(.243,.119),(.24,.125),(.235,.127),(.23,.124),
         (.226,.119),(.224,.092),(.219,.088))
    turn('454547',(.22,.088),(.213,.085),(.21,.049),(.197,.024),(.001,.024))
    turn('8d8175',(.183,.036),(.18,.039),(.091,.039))
    turn('282527',(.103,.04),(.087,.052),(.028,.052))
    for i in range(5):
        for sign in SIDES:
            a=tau*i/5
            # Sculpted Y spokes with a machined ridge.
            stations=[(.053,.08,.40,.11),(.08,.125,.245,.116),(.12,.177,.14,.103),
                      (.178,.242,.088,.098),(.207,.273,.082,.111),(.224,.292,.085,.102)]
            rows=[]
            for rad,base,angle,d in stations:
                rows.append([p(a+sign*base+k*angle,rad,d-dip)
                    for k,dip in [(-1,.037),(-1,.007),(-.76,.001),(.04,0),(.8,.002),(1,.008),(1,.037)]])
            skin(m,'a69573',rows,axis)
            skin(m,CHROME,[[p(a+sign*base+angle*k,rad,d+.001) for k in (-.81,-.58)]
                              for rad,base,angle,d in stations],axis)
        pt=p(tau*(i+.5)/5,.051,.107)
        spin(m,EDGE,pt,axis,[(.014,0),(.014,.005),(.008,.006)],12)
        m.tube(STEEL,pt,pt+axis*.014,.009,n=6)
    turn('887042',(.083,.087),(.075,.112),(.065,.113),(.036,.111),(.018,.113),n=30)
    turn(CHROME,(.037,.105),(.035,.12),(.031,.124),(.027,.121),n=30)
    turn(DARK,(.028,.121),(.024,.123),(.001,.125),n=30)
    m.tube(GOLD,p(0,0,.124),p(0,0,.126),.013,n=12)
    for i in range(44):
        a=i*tau/44
        for sign in SIDES:
            m.add('141519',[p(a+delta,.36,d*sign) for delta,d in
                   [(0,.085),(.013,.086),(.078,.009),(.066,.009)]],(0,cos(a),sin(a)))

def hero():
    start()
    b=Part('body')
    brake=Part('brake',finish='brake')
    paint,shade='fb4126','a91921'
    seal='0f1012'
    axles=(-1.425,1.432)
    # Longitude, beam, shoulder and centerline crown. The kick at the rear
    # flows into an upturned ducktail, tapering off at the outer wings.
    stations=[
        (-2.28,.912,.862,.964),(-2.26,.941,.90,.981),(-2.22,.962,.923,.985),
        (-2.165,.976,.929,.971),(-2.025,.994,.932,.937),(-1.78,1.008,.949,.942),
        (-1.44,1.015,.962,.95),(-1.08,.994,.941,.94),(-.65,.953,.897,.917),
        (-.18,.948,.871,.908),(.35,.947,.87,.91),(.88,.968,.891,.918),
        (1.39,.999,.922,.907),(1.8,.99,.9,.871),(2.10,.969,.861,.83),
        (2.205,.944,.839,.82),(2.254,.919,.814,.808),(2.27,.891,.793,.778)]
    @lru_cache(None)
    def station(y): return spline(stations,y)
    def deck(s,y,u):
        w,shoulder,crown=station(y)
        lip=shoulder+.007
        x=(w-.101)*u
        power=.025*bell((u-.80)/.09)*bell((y-1.58)/.67)
        center=.026*bell((y-1.57)/.70)*(1-min(1,(u/.7)**2))
        z=linear(crown,lip,u**2.5)+power+center
        return V((s*x,y,z))
    def waist(s,y,z):
        w,shoulder,crown=station(y)
        dz=shoulder-z
        arch=max(bell((y-cy)/.472) for cy in axles)
        # Tuck the lower edge into the sill, leaving shoulders over each wheel.
        x=w-.078*(max(0,dz-.13)/.61)**1.3-.019*bell((dz-.365)/.164)
        x+=.018*arch*bell((dz-.179)/.145)
        return V((s*x,y,z))
    def arch_floor(y):
        dy=min(abs(y-cy) for cy in axles)
        return .183 if dy>.409 else .36+sqrt(max(0,.409**2-dy**2))
    ys=set(interval(-2.28,2.27,50)+[r[0] for r in stations])
    for cy in axles:
        ys.update([cy+.409*cos(t) for t in interval(0,tau*.5,26)])
        ys.update([cy-.428,cy+.428])
    ys=sorted(ys)
    widths=[0,.18,.37,.58,.65,.71,.755,.8,.845,.89,.946,1]
    for s in SIDES:
        # The first vertex remains the paint swatch used by the cockpit.
        skin(b,paint,[[deck(s,y,u) for u in widths] for y in ys],Z)
        fenders=[]
        sides=[]
        liners=[]
        for y in ys:
            w,h,_=station(y)
            top=deck(s,y,1)
            flare=waist(s,y,h-.093)
            fenders.append([top]+[V((s*(w+u),y,h+d)) for u,d in
                [(-.075,.006),(-.046,.001),(-.023,-.011),(-.009,-.027),(-.003,-.052)]]+[flare])
            bottom=arch_floor(y)
            row=[waist(s,y,linear(h-.093,bottom,t)) for t in [0,.09,.19,.33,.52,.69,.81,.91,.96,1]]
            sides.append(row)
            liners.append([row[-1],row[-1]-.37*s*X])
        skin(b,paint,fenders,s*X+Z)
        skin(b,paint,sides,s*X)
        skin(b,seal,liners,-Z)
        for i,cy in enumerate(axles):
            forged_wheel(s,i==0,.861,cy,.36)
            # A rolled-over lip runs into the rocker on both sides of the arch.
            contours=[]
            for rad,offset in [(.445,-.009),(.433,.002),(.417,.012),(.407,.015),(.401,.011),(.4,-.005)]:
                pts=[]
                for a in interval(0,tau*.5,36):
                    y,z=cy+rad*cos(a),.36+rad*sin(a)
                    pts.append(waist(s,y,z)+X*s*offset)
                for j in [0,-1]:
                    y=pts[j].y
                    pts.insert(0 if j==0 else len(pts),waist(s,y,.186)+X*s*offset)
                contours.append(pts)
            skin(b,paint,contours,s*X)
            skin(b,seal,[contours[-1],[p-X*s*.255 for p in contours[-1]]],-Z)
        # Filleted door aperture, rocker brightwork and recessed exterior pull.
        door=[]
        for y,z in [(-.616,.865),(-.658,.798),(-.70,.622),(-.692,.412),(-.655,.315),
                    (-.624,.284),(-.56,.268),(.597,.268),(.658,.278),(.694,.31),
                    (.761,.448),(.782,.635),(.755,.782),(.743,.873)]:
            door.append(waist(s,y,z)+s*.002*X)
        seam=[(0,door[0].y,door[0].z)]
        for a,c in zip(door,door[1:]):
            seam.append((seam[-1][0]+(c-a).length,c.y,c.z))
        knots=[t for a,c in zip(seam,seam[1:]) for t in interval(a[0],c[0],4)[:-1]]+[seam[-1][0]]
        line(b,'39201c',[waist(s,*spline(seam,t))+.003*s*X for t in knots],.0037)
        # Cast, italic GT wing emblem between the quarter window and wheel.
        for stroke in [
            [(4,5),(3.6,6),(.9,6),(0,5),(0,1),(.9,0),(4,0),(4,3),(2.4,3)],
            [(5.3,6),(10.1,6)], [(7.7,6),(7.7,0)]]:
            badge=[waist(s,-.863+s*(u-5+.19*v)*.013,.723+v*.01)+s*.01*X for u,v in stroke]
            line(b,CHROME,badge,.0055,5)
        for k in range(3):
            line(b,'1d1e20',[waist(s,-.929+k*.053+t*.041,.42+t*.183)+X*s*.003 for t in interval(0,1,9)],.012)
            line(b,STEEL,[waist(s,-.942+k*.053+t*.041,.42+t*.183)+X*s*.003 for t in interval(0,1,9)],.005)
        # Narrow highlight on the lower fold, returning into the wheel opening.
        line(b,shade,[waist(s,y,.364)+s*.002*X for y in interval(-.957,.957,24)],.003)
        for col,z,rad in [(shade,.213,.022),(CHROME,.223,.009),(seal,.185,.009)]:
            line(b,col,[waist(s,y,z)+s*.003*X for y in interval(-1.014,1.02,26)],rad)
        for col,z,rad in [(CREAM,.317,.012),(GOLD,.339,.004)]:
            line(b,col,[waist(s,y,z)+s*.003*X for y in interval(-.968,.957,24)],rad)
        handle=waist(s,-.483,.745)
        insert(b,seal,handle,s*X,.115,.026,.02,.006,.002)
        insert(b,CHROME,handle+Z*.005,s*X,.099,.016,.012,.033,.008)
        b.tube(CHROME,handle-Z*.07,handle-Z*.07+X*s*.012,.014,n=14)
        for y,z,col in [(-1.99,.666,RED),(2.008,.651,AMBER)]:
            base=waist(s,y,z)-X*s*.005
            insert(b,CHROME,base,s*X,.067,.024,.014,.014)
            insert(b,col,base+X*s*.013,s*X,.061,.018,.012,.011)
        # Bullet mirrors. The back of each cup is spun down to a bezel.
        stem=waist(s,.587,.81)-.015*s*X
        mirror=V((1.058*s,.571,1.016))
        line(b,CHROME,[stem,stem+Z*.096,mirror-.062*Z+.023*Y],.021,10)
        b.add(paint,[mirror+X*x+Z*z+.11*Y for x,z in round_rect(.045,.028,.018,4)],Y)
        surround(b,paint,mirror,-Y,[(.045,.028,.018,-.11),(.087,.052,.036,-.077),
                    (.112,.062,.041,-.04),(.111,.063,.042,-.004),(.105,.058,.036,0)])
        insert(b,CHROME,mirror,-Y,.104,.058,.035,.009)
        insert(b,STEEL,mirror-Y*.008,-Y,.095,.051,.031,.004,.001)
        # Body-colored deck shut lines and hood pressed ribs.
        for first,last in [(-2.27,-1.77),(.976,2.267)]:
            line(b,'39201c',[deck(s,y,.85)+Z*.002 for y in interval(first,last,28)],.0035)
            for edge in [first,last]:
                line(b,'39201c',[deck(s,edge,u)+Z*.003 for u in interval(0,.85,14)],.0038)
        for i in range(8):
            y=1.22+.047*i
            line(b,seal,[deck(s,y,u)+Z*.002 for u in interval(.466,.636,6)],.009)
            line(b,shade,[deck(s,y+.012,u)+Z*.003 for u in interval(.466,.636,6)],.006)
    b.box(seal,(0,0,.217),(1.337,4.43,.102),.026)
    for sign,y in [(-1,-2.28),(1,2.27)]:
        w,h,_=station(y)
        for s in SIDES:
            top=[deck(s,y,u) for u in widths]
            ring=top+[V((s*(w+u),y,h+d)) for u,d in [(-.075,.006),(-.046,.001),(-.023,-.011),
                  (-.009,-.027),(-.003,-.052)]]+[waist(s,y,z) for z in [h-.093,.56,.39,.251,.183]]
            b.add(paint,ring+[(0,y,.183)],sign*Y)
    # Dark package shelf and dash run under the glass. Ribbed leather seat
    # backs, polished headrest stays, steering rim and interior mirror.
    leather='352725'
    for s in SIDES:
        skin(b,seal,[[deck(s,y,u)+Z*.009 for u in interval(0,.89,12)]
                     for y in interval(-1.553,.858,24)],Z)
        seat=V((.361*s,-.466,.959))
        insert(b,leather,seat,-Y,.222,.115,.062,.101,.034)
        insert(b,'201b1a',seat-.104*Y,-Y,.189,.084,.036,.016)
        for i in SIDES:
            top=seat+X*.069*i-.047*Y
            b.tube(STEEL,top,top+Z*.171,.011,n=10)
        insert(b,leather,seat+Z*.178,-Y,.141,.071,.042,.103,.029)
        insert(b,leather,seat+Z*.178-.017*Y,Y,.133,.061,.04,.04,.017)
        for k in range(-5,6):
            insert(b,'302422',seat+X*.024*k-Z*.028-.117*Y,-Y,.011,.075,.008,.012,.006)
        spin(b,'272325',(s*.47,-1.29,.958),Z,[(.117,0),(.105,.012),(.001,.012)])
        spin(b,'141316',(s*.47,-1.29,.971),Z,[(.097,0),(.082,.005),(.001,.005)])
    b.box(seal,(0,.557,.945),(1.41,.376,.05),.018)
    insert(b,seal,(0,.244,1.242),-Y,.116,.037,.025,.029)
    insert(b,'323540',(0,.215,1.242),-Y,.105,.029,.019,.006)
    b.beam(seal,(0,.271,1.292),(0,.244,1.24),.027)
    spin(b,seal,(-.36,.295,.889),(0,-.927,.375),[(.178,0),(.18,.016),(.171,.024),(.156,.021),(.153,.002)])
    fastback(b,deck,paint)
    fascia(b,brake,paint,shade)
    save('hero')

def fastback(b,deck,paint):
    seal='0f1012'
    # A compound-curved greenhouse. Each windscreen shares its outer limits
    # with the sail panels. The narrow upper section blends into the roof.
    def roof(u,v):
        y=linear(-.724,.159,v)+(.071-.15*v)*u*u
        x=u*(.695+.031*sin(v*tau*.5)-.002*v)
        z=1.342+.047*sin(v*tau*.5)+.012*v-.046*u*u-.013*u**8
        return V((x,y,z))
    def pane(d,u,v):
        lo=V((.865*u,-1.809 if d<0 else 1.064,.922 if d<0 else .903))
        lo.y-=d*.171*u*u
        hi=roof(u,0 if d<0 else 1)
        p=lo.lerp(hi,v)
        p.z+=(.062-.018*u*u)*sin(v*tau*.5)
        p.y+=d*.072*sin(v*tau*.5)*(1-.7*u*u)
        p.x+=u*.026*sin(v*tau*.5)
        return p
    def side(s,u,v):
        a=pane(-1,s,v).lerp(pane(1,s,v),u)
        a.z-=.059*sin(u*tau*.5)*(1-v)**2
        return a
    glass=Part('glazing',finish='laminated')
    def window(frame,normal,u0,u1,v0,v1,side=False):
        # Glazing set behind a polished reveal, weatherstrip and black frit.
        x=(u1-u0)/2
        y=(v1-v0)/2
        rx=.085*x
        ry=.145*y
        if side: rx=.052*x
        def border(inset,depth):
            pts=[]
            for i,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                for a in interval(tau*i/4,tau*(i+1)/4,6):
                    u=(u0+u1)/2+sx*(x-rx-inset*x)+rx*cos(a)
                    v=(v0+v1)/2+sy*(y-ry-inset*y*(1.85 if side else 1.22))+ry*sin(a)
                    pts.append((u,v))
            out=[]
            for j,a in enumerate(pts):
                c=pts[(j+1)%len(pts)]
                count=14 if j%7==6 else 1
                for t in range(count):
                    u,v=[linear(m,n,t/count) for m,n in zip(a,c)]
                    out.append(frame(u,v)+normal*depth)
            return out
        # Fill the inside with one connected rectangular lattice. A nonlinear
        # outline at each end rolls into a rounded corner on the glass.
        uv=interval(-1,1,26 if not side else 14)
        grid=[]
        for t in interval(-1,1,14):
            k=max(0,(abs(t)-.853)/.147)
            xx=x-rx*(1-sqrt(max(0,1-k*k)))
            grid.append([frame((u0+u1)/2+xx*u,(v0+v1)/2+t*y)+normal*.009 for u in uv])
        skin(glass,GLASS,grid,normal)
        # Leave a true opening. The glass is drawn in front of the leather
        # cabin after the opaque bodywork, including the seated driver.
        lo,hi=0 if side else -1,1
        l,r=u0+x*.027,u1-x*.027
        t,base=v1-y*.031,v0+y*.031
        for start,end,bottom,top,n,m in [(lo,l,0,1,6,24),(r,hi,0,1,6,24),(l,r,0,base,28,3),(l,r,t,1,28,3)]:
            skin(b,paint,[[frame(u,v) for u in interval(start,end,n)] for v in interval(bottom,top,m)],normal)
        for col,pairs in [(seal,[(-.035,.004),(-.025,.018),(.027,.018),(.04,.011)]),
                    (CHROME,[(-.022,.018),(-.015,.024),(-.005,.025),(.007,.022),(.012,.019)])]:
            rows=[border(*p) for p in pairs]
            pa,pb,pc=rows[0][0],rows[0][1],rows[1][0]
            if (pb-pa).cross(pc-pa).dot(normal)<0: rows.reverse()
            skin(b,col,rows,None,True)
    skin(b,paint,[[roof(u,v) for u in interval(-1,1,32)] for v in interval(0,1,16)],Z)
    for d in SIDES:
        frame=lambda u,v:pane(d,u,v)
        norm=(Z*.81+Y*d*.51).normalized()
        window(frame,norm,-.88,.88,.076,.936)
        if d>0:
            for center in (-.395,.395):
                line(b,seal,[frame(center+u,.166+u*.038)+norm*.021 for u in interval(-.35,.35,18)],.011)
                line(b,STEEL,[frame(center+.25,.074)+norm*.02,frame(center,.17)+norm*.025],.009)
        def profile(u,v):
            q=side(d,u,v)
            q.x+=d*sin(u*tau*.5)*(.018*sin(v*tau*.5)+.031*v)
            q.z+=.047*sin(u*tau*.5)*v
            return q
        norm=(X*d+.308*Z).normalized()
        window(profile,norm,.188,.953,.085,.932,True)
        for col,du,depth in [(seal,.016,.015),(STEEL,.008,.019)]:
            skin(b,col,[[profile(.427-.181*v+k,v)+norm*depth for k in [-du,du]]
                        for v in interval(.085,.932,14)],norm)
        line(b,CHROME,[profile(u,.965)+norm*.012 for u in interval(.047,.975,20)],.007)
        # Twin ivory stripes lacquered under the clear coat.
        for col,a,c in [(CREAM,.034,.247),(GOLD,.263,.274)]:
            for start,end in [(-2.28,-1.72),(.991,2.27)]:
                yy=sorted(set([start,end]+interval(start,end,46)+[-2.26,-2.22,-2.165]) if start<0 else set(interval(start,end,36)))
                skin(b,col,[[deck(d,y,x/.878)+Z*.0038 for x in interval(a,c,4)] for y in yy],Z)
            skin(b,col,[[roof(d*x/.703,v)+Z*.003 for x in interval(a,c,4)]
                    for v in interval(0,1,16)],Z)
            for edge in SIDES:
                skin(b,col,[[pane(edge,d*x/.703,v)+Z*.003 for x in interval(a,c,4)]
                        for v in [.955,1]],Z)
                skin(b,col,[[pane(edge,d*x/.875,v)+Z*.003 for x in interval(a,c,4)]
                        for v in [0,.041]],Z)

def fascia(b,brake,paint,shade):
    black='0f1012'
    # Tail panel curves around the ends of the car. Chrome reveal then a
    # deep graphite die casting with seven horizontal fins between lamps.
    for d in SIDES:
        z=.681 if d<0 else .642
        n=Y*d
        center=V((0,d*2.272,z))
        h=.181 if d<0 else .154
        insert(b,paint,center,n,.909,h+.024,.082,.038,.016)
        insert(b,black,center+n*.034,n,.885,h,.069,.014)
        surround(b,CHROME,center,n,[(.88,h-.004,.066,.043),(.879,h-.005,.065,.057),
                 (.874,h-.01,.06,.061),(.867,h-.017,.053,.06),(.86,h-.024,.046,.048)])
        insert(b,'1d1e20',center+n*.044,n,.859,h-.023,.046,.008)
        for i in range(-4,5):
            b.box('343436',(0,d*2.328,z+i*.028),(.691,.014,.008))
        # Rounded bumper with concealed mounts and wrapped returns.
        bumper=[]
        for x in interval(-1,1,44):
            row=[]
            for off,hgt in [(-.09,-.044),(-.005,-.051),(.012,-.047),(.02,-.035),(.023,.003),
                            (.021,.027),(.016,.044),(.008,.054),(-.013,.058),(-.093,.049)]:
                row.append(V((x*(.956+off),d*(2.37+off-.044*x*x-.11*x**14),.455+hgt-.018*x*x)))
            bumper.append(row)
        skin(b,CHROME,bumper,d*Y)
        for s in SIDES:
            b.add(STEEL,bumper[0 if s<0 else -1],s*X)
            insert(b,RUBBER,(s*.377,2.352*d,.457),n,.037,.071,.017,.061,.012)
        line(b,black,[V((x*.977,d*(2.394-.044*x*x-.11*x**14),.447-.018*x*x))
                     for x in interval(-1,1,44)],.008)
    # Deep-set turbine lamps with nested concentric prismatic reflectors.
    for s in SIDES:
        for i,x in enumerate((.482,.728)):
            org=V((s*x,-2.319,.689))
            spin(b,black,org,-Y,[(.132,0),(.129,.022),(.124,.032),(.112,.032)],40)
            spin(b,CHROME,org,-Y,[(.124,.027),(.122,.04),(.119,.047),(.114,.049),(.11,.045),(.108,.036)],48)
            spin(b,'500709',org,-Y,[(.112,.035),(.106,.043),(.101,.048),(.092,.049),(.002,.047)],48)
            spin(brake,'ad1114',org,-Y,[(.103,.047),(.099,.052),(.091,.056),(.079,.057),
                 (.071,.055),(.056,.053),(.048,.048)],48)
            spin(b,'e41d17',org,-Y,[(.091,.056),(.089,.058),(.085,.058)],48)
            spin(b,'731013',org,-Y,[(.069,.056),(.066,.057),(.064,.055)],48)
            spin(b,STEEL,org,-Y,[(.053,.051),(.051,.055),(.047,.055),(.045,.052)],36)
            cap='c7bbb0' if i==0 else '760b0e'
            spin(b,cap,org,-Y,[(.046,.054),(.035,.057),(.026,.058),(.002,.061)],36)
            # Paired round halogen headlamps with curved glass.
            org=V((s*x,2.319,.639))
            spin(b,CHROME,org,Y,[(.123,0),(.121,.018),(.115,.023),(.108,.024),(.105,.017)],40)
            spin(b,EDGE,org,Y,[(.106,.017),(.092,.02)],40)
            spin(b,'fff3d5',org,Y,[(.099,.017),(.094,.025),(.07,.034),(.039,.04),(.001,.044)],40)
        # Amber markers above a tapered air dam.
        insert(b,black,(s*.667,2.271,.349),Y,.131,.045,.023,.028)
        insert(b,AMBER,(s*.667,2.299,.349),Y,.114,.032,.016,.016)
        insert(b,black,(s*.653,-2.281,.262),-Y,.151,.098,.069,.032)
        for offset in (-.068,.068):
            org=V((s*.653+offset,-2.305,.262))
            spin(b,CHROME,org,-Y,[(.062,-.01),(.062,.075),(.061,.084),(.055,.087),(.052,.083),(.052,.063)])
            spin(b,'18191a',org,-Y,[(.052,.068),(.048,.012),(.001,.01)])
        insert(b,RED,(s*.39,-2.282,.307),-Y,.084,.019,.013,.011)
    insert(b,EDGE,(0,2.27,.333),Y,.42,.059,.034,.021)
    insert(b,black,(0,2.255,.187),Y,.898,.028,.014,.074)
    # De-bossed blue porcelain plate with raised gold lettering.
    plate(b,-2.394,.39)
    for x in [-.187,.187]:
        for z in [.32,.46]:
            b.tube(STEEL,(x,-2.43,z),(x,-2.437,z),.009,n=8)
    # Copper and vitreous enamel marque with a bright bezel.
    for d,z in [(-1,.684),(1,.636)]:
        a=V((0,d*2.33,z))
        spin(b,CHROME,a,d*Y,[(.093,0),(.091,.018),(.087,.024),(.078,.026),(.074,.021)],44)
        spin(b,GOLD,a,d*Y,[(.078,.022),(.074,.026),(.067,.024)],44)
        spin(b,EDGE,a,d*Y,[(.07,.024),(.043,.028),(.001,.028)],44)
        b.add(GOLD,[(x,d*2.359,z+h) for x,h in [(.024,.055),(-.04,-.003),(-.006,-.003),(-.02,-.057),(.04,.004),(.006,.004)]],d*Y)
        for s in SIDES:
            for i in range(3):
                line(b,STEEL,[(x*s,d*2.347,z+.014-i*.014) for x in (.105,.269-.045*i)],.0038)

def traffic(kind):
    start()
    b=Part('body')
    van=kind=='van'
    hatch=kind=='compact'
    police=kind=='police'
    taxi=kind=='taxi'
    paint={'compact':'ffcf85','van':'30a79b','sedan':'68aec1','police':'172033','taxi':'ffb91e'}[kind]
    roof=WHITE if van or police else paint
    if van:
        w,length,h,r=1.04,2.365,1.196,.37
        cabinBase=(-2.361,2.143,.97,h)
        cabinRoof=(-2.285,1.523,.926,2.09)
        pillars=[(-.91,-.91),(.626,.626)]
        stations=[(-length,w,h),(2.14,w,h),(length,w-.022,h-.122)]
        axles=(-1.477,1.477)
    elif hatch:
        w,length,h,r=.866,1.869,.884,.31
        cabinBase=(-1.825,.805,.784,h)
        cabinRoof=(-1.363,.292,.695,1.406)
        pillars=[(-.437,-.437)]
        stations=[(-length,w-.02,h),(-1.66,w,h),(.805,w,h),(length,w-.022,h-.099)]
        axles=(-1.232,1.204)
    else:
        w,length,h,r=1.004,2.426,.96,.35
        cabinBase=(-1.595,1.078,.917,h)
        cabinRoof=(-1.134,.507,.811,1.487)
        pillars=[(-.298,-.298)]
        stations=[(-length,w-.01,h-.02),(-2.11,w,h),(1.513,w,h),(length,w-.018,h-.03)]
        axles=(-1.52,1.502)
    chassis(b,paint,stations,axles,r,.249,w-.124,rim=DARK if police else CHROME)
    cabin(b,roof,cabinBase,cabinRoof,pillars=pillars,trim=RUBBER if hatch or van else CHROME)
    if police:
        b.box(DARK,(0,-.144,1.552),(1.418,.265,.069))
        b.box(CHROME,(0,-.144,1.648),(.313,.252,.143))
        for side,name,c in ((-1,'lightRed','ff162f'),(1,'lightBlue','136bff')):
            l=Part(name,center=(side*.411,-.144,1.654),finish=name)
            l.box(c,l.center,(.551,.233,.145),.029)
        b.box(DARK,(0,length+.085,.644),(.779,.083,.101))
        for side in SIDES:
            b.box(DARK,(side*.355,length+.106,.535),(.09,.146,.633))
    if taxi:
        b.box(RUBBER,(0,-.183,1.552),(.699,.253,.062))
        b.box(CREAM,(0,-.183,1.674),(.661,.209,.19),.022)
        for flip in SIDES:
            y=-.183+flip*.107
            for x1,x2,z1,z2 in [(-.205,-.182,1.627,1.725),(-.244,-.143,1.705,1.725),(-.111,-.091,1.627,1.725),
                                  (-.092,-.042,1.705,1.725),(-.092,-.042,1.666,1.682),(-.043,-.022,1.627,1.725),(.18,.205,1.627,1.725)]:
                b.add(DARK,[(-x*flip,y,z) for x,z in ((x1,z1),(x1,z2),(x2,z2),(x2,z1))],flip*Y)
            for s in SIDES:
                b.beam(DARK,(-(.075+.035*s)*flip,y,1.717),(-(.075-.035*s)*flip,y,1.634),.022)
    for side in SIDES:
        # belt, mirrors, door cut lines and handles
        if police:
            b.add(WHITE,[(side*(w-.026),-.982,.286),(side*(w-.026),.988,.286),
                    (side*(w+.003),.988,h-.124),(side*(w+.003),-.982,h-.124)],side*X)
            star=[]
            for i in range(14):
                d=.17 if i%2==0 else .088
                star.append((side*(w+.011),.391+d*sin(tau*i/14),.589+d*cos(tau*i/14)))
            b.add(GOLD,star,side*X)
        if taxi:
            for i in range(20):
                y=(i-10)*.106
                z=.663+(.069 if i%2 else 0)
                b.add(DARK,[(side*(w+.004),y+j,z+k) for j,k in [(0,0),(.109,0),(.109,.069),(0,.069)]],side*X)
        if van:
            for color,z,d in ((GOLD,.914,.13),('f36436',.812,.071)):
                b.add(color,[(side*(w+.004),y,t) for y,t in [(-length,z),(2.14,z),(2.14,z+d),(-length,z+d)]],side*X)
        b.box(RUBBER,(side*(w-.022),0,.303),(.033,1.474 if hatch else 1.974,.036))
        b.box(CHROME,(side*w,0,h-.112),(.022,2*length-.54,.032))
        for y in ([.71,-.811] if van else [-.302] if hatch else [-.16,-.832]):
            b.box(CHROME if not hatch else DARK,(side*w,y,h-.208),(.044,.177,.041))
        b.box(RUBBER,(side*(w+.016),cabinBase[1]-.366,h+.089),(.231,.121,.127),.022)
        b.box(STEEL,(side*(w+.016),cabinBase[1]-.427,h+.089),(.201,.011,.089))
    # grille, head and tail lights
    grilleZ=stations[-1][2]-.169
    b.box(DARK,(0,length+.009,grilleZ),(w*1.877,.032,.256),.012)
    for s in SIDES:
        b.box(CHROME,(0,length+.027,grilleZ+s*.118),(w*1.808,.018,.009))
        b.beam(EDGE,(.72*w*s,cabinBase[1]+.061,h),(.72*w*s,length-.024,stations[-1][2]+.007),.007)
        b.beam(CHROME,(.713*w*s,-length-.025,.541),(.713*w*s,-length-.025,.498),.009)
    b.box(EDGE,(0,length+.023,.268),(w*.877,.051,.087))
    for z in [grilleZ-.063,grilleZ,grilleZ+.063]:
        b.box(STEEL,(0,length+.026,z),(.79*w,.01,.014))
    for side in SIDES:
        if van or hatch:
            b.tube(CHROME,(side*w*.653,length+.014,grilleZ),(side*w*.653,length+.057,grilleZ),.127,n=10)
            b.tube('fff3cf',(side*w*.653,length+.055,grilleZ),(side*w*.653,length+.062,grilleZ),.097,n=10)
        else:
            b.box(CHROME,(side*w*.682,length+.038,grilleZ),(.455,.047,.215),.011)
            for a in (.573,.789):
                b.box('fff3cf',(side*w*a,length+.064,grilleZ),(.187,.033,.163))
        b.box(AMBER,(side*w*.72,length+.005,grilleZ-.16),(.178,.022,.049))
        for f in SIDES:
            if side < 0:
                b.box(CHROME if not hatch else RUBBER,(0,length*f,.415),(w*1.996,.16,.145),.027)
                b.box(RUBBER,(0,(length+.083)*f,.425),(w*1.972,.014,.033))
            b.box(DARK,(side*w*.547,(length+.084)*f,.416),(.095,.03,.15))
        if van or hatch:
            b.box(DARK,(side*w*.819,-length-.018,.648),(.201,.046,.324))
            b.box(BRAKE,(side*w*.819,-length-.043,.594),(.173,.015,.168))
            b.box(AMBER,(side*w*.819,-length-.043,.738),(.173,.015,.094))
        else:
            b.box(STEEL,(side*w*.667,-length-.018,.705),(.531,.046,.276),.014)
            b.box(RED,(side*w*.667,-length-.043,.705),(.506,.015,.251))
            b.box(BRAKE,(side*w*.732,-length-.055,.705),(.336,.011,.186))
            for z in (.662,.746):
                b.add(RED,[(side*w*.732+u,-length-.061,.0+z+v) for u,v in
                           [(-.159,-.006),(-.159,.006),(.159,.006),(.159,-.006)]],-Y)
            b.box(WHITE,(side*w*.486,-length-.055,.705),(.087,.011,.186))
    # Recessed porcelain tag, registration marks and a single rolled exhaust.
    b.box(RUBBER,(0,-length-.018,.647),(.387,.046,.193))
    if van:
        b.beam(EDGE,(0,-length-.027,.818),(0,-length-.027,h-.015),.01)
        b.box(CHROME,(.124,-length-.013,.961),(.127,.027,.041))
    elif not hatch:
        b.box(CHROME,(0,-length-.008,.886),(1.83,.024,.014))
        b.box(EDGE,(0,-length-.007,.524),(1.838,.024,.008))
    b.box('162445' if not police else WHITE,(0,-length-.043,.647),(.365,.015,.174))
    ink='f9d06a' if not police else EDGE
    registration={'sedan':'E18','taxi':'C38','van':'N28','compact':'M21','police':'P13'}[kind]
    lettering(b,registration,(0,-length-.054,.641),.019,ink,-Y)
    for x in (-.157,.157):
        b.add(STEEL,[(x+u,-length-.054,.704+v) for u,v in [(-.009,0),(-.009,.013),(.009,.013),(.009,0)]],-Y)
    e=V((.556,-length,.212))
    spin(b,STEEL,e,-Y,[(.058,-.072),(.058,.098),(.047,.102)],10)
    b.tube(DARK,e,e-.093*Y,.049,n=10)
    for d in SIDES:
        for y in ([.574,-.526] if hatch else [-.928,-.24,.906]):
            b.beam(EDGE,(d*(w-.022),y,.322),(d*(w+.003),y,h-.115),.008)
    save(kind)

# Transit and signals. Geometry lives in metres, including handrails and
# raised lettering. The two vehicles use a shared set of animated wheels.
letters = {
    '1':('010','110','010','010','111'), '2':('111','001','111','100','111'),
    '3':('111','001','111','001','111'), '8':('111','101','111','101','111'),
    'A':('010','101','111','101','101'), 'B':('110','101','110','101','110'),
    'C':('111','100','100','100','111'), 'D':('110','101','101','101','110'),
    'F':('111','100','110','100','100'),
    'E':('111','100','110','100','111'), 'G':('111','100','101','101','111'),
    'H':('101','101','111','101','101'), 'I':('111','010','010','010','111'),
    'J':('111','001','001','101','111'), 'Z':('111','001','010','100','111'),
    'K':('101','101','110','101','101'), 'L':('100','100','100','100','111'),
    'M':('10001','11011','10101','10001','10001'), 'N':('1001','1101','1011','1001','1001'),
    'O':('111','101','101','101','111'), 'P':('111','101','111','100','100'),
    'R':('110','101','110','101','101'), 'S':('111','100','111','001','111'),
    'T':('111','010','010','010','010'), 'U':('101','101','101','101','111'),
    'W':('10001','10001','10101','11011','10001'), 'Y':('101','101','010','010','010'),
    ' ':('00',)*5,
}
def lettering(part, text, at, cell, color, norm=Y):
    width=sum(len(letters[c][0])+1 for c in text)-1
    cursor=-width*.5
    across=Z.cross(norm)
    for ch in text:
        rows=letters[ch]
        for j,row in enumerate(rows):
            off=-1
            for i,val in enumerate(row+'0'):
                if val=='1' and off<0: off=i
                if val=='0' and off>=0:
                    part.add(color,[V(at)+cell*(across*(cursor+x)+Z*(2.5-j-y))
                                    for x,y in [(off,0),(i,0),(i,1),(off,1)]],norm)
                    off=-1
        cursor+=len(rows[0])+1

def transit_bus():
    start()
    b=Part('body')
    vermilion, silver, enamel='bd3438','bec9d1','eeeee9'
    b.box(DARK,(0,0,.506),(2.03,10.67,.513))
    # Full width windshield, polished brightwork and silver side fluting.
    b.loft(enamel,[[V((x,y,z)) for x,y in corners(w,d,c)] for z,w,d,c in
         [(.998,1.195,5.43,.16),(1.331,1.22,5.45,.16),(2.78,1.21,5.45,.16),
          (2.956,1.177,5.38,.202),(3.046,1.043,5.267,.26)]])
    b.box(silver,(0,0,3.065),(1.657,3.58,.161),.05)
    for y in (-1.112,1.112):
        b.box(SHADE,(0,y,3.153),(.921,.727,.041))
        for i in range(4): b.box(STEEL,(0,y-.305+.202*i,3.18),(.839,.056,.014))
    for z,h,col in [(1.255,.23,vermilion),(1.42,.089,'f8a82f'),(2.721,.273,vermilion)]:
        b.loft(col,[[V((x,y,z+dz)) for x,y in corners(1.225,5.453,.168)]
                    for dz in (-h*.5,h*.5)],cap=False)
    for side in SIDES:
        for y in (-3.243,3.261):
            wheel(side,y<0,1.034,y,.491,.311,rim='dedace')
        for a,c in [(-5.26,-3.839),(-2.643,2.659),(3.861,5.259)]:
            b.box(silver,(1.104*side,(a+c)*.5,.699),(.176,c-a,.665))
            for k in range(5):
                b.box(STEEL,(1.197*side,(a+c)*.5,.444+k*.098),(.019,c-a,.019))
        for y in (-4.6,0,4.59):
            b.box(AMBER,(1.2*side,y,.681),(.023,.172,.073))
        for j in range(8):
            a=-5.172+j*1.286
            c=a+1.233
            if j in (3,7) and side==1:
                b.box(DARK,(1.234,(a+c)/2,1.452),(.057,c-a,2.23))
                for u in (.268,.88):
                    b.box(GLASS,(1.27,a+u,1.929),(.037,.461,1.048))
                    b.box(GLINT,(1.27,a+u,.801),(.038,.435,.783))
                b.box(CREAM,(1.27,a+.6,1.402),(.034,.025,2.119))
                continue
            panel(b,[(1.227*side,y,z) for y,z in [(a,1.528),(c,1.528),(c,2.54),(a,2.54)]],side*X,GLASS,.046,EDGE)
            b.box(STEEL,(1.235*side,(a+c)*.5,2.178),(.021,c-a,.034))
        b.box(WHITE,(1.237*side,1.352,1.991),(.02,2.81,.681))
        b.box(vermilion,(1.253*side,1.352,1.991),(.016,2.736,.609))
        lettering(b,'MUNI',(1.271*side,1.352,1.99),.081,WHITE,side*X)
        # Rear powertrain louvers and silver destination indicator
        b.box(EDGE,(side*.581,5.46,1.976),(1.113,.047,1.504))
        b.box(GLASS,(side*.581,5.489,1.973),(1.026,.017,1.384))
        b.box(GLINT,(side*.581,5.503,2.44),(1.014,.015,.418))
        b.beam(DARK,(side*.155,5.525,1.353),(side*1.049,5.527,1.673),.031)
        b.beam(EDGE,(side*1.135,5.275,2.427),(side*1.395,5.414,2.38),.041)
        b.box(DARK,(side*1.4,5.39,2.185),(.143,.127,.371))
        b.box(STEEL,(side*1.4,5.31,2.185),(.12,.026,.334))
        b.box(RUBBER,(0,side*5.441,.445),(2.391,.236,.217),.048)
        b.box(silver,(0,side*5.367,.861),(2.201,.201,.692))
        for y in (-5.468,5.468):
            b.box(AMBER,(side*.951,y,2.804),(.114,.079,.071))
        b.box(CHROME,(side*.871,5.47,.938),(.519,.083,.268))
        for dx in (-.11,.11):
            b.tube('fff3cf',(side*.871+dx,5.505,.938),(side*.871+dx,5.542,.938),.093,n=10)
        b.box(RUBBER,(side*.936,-5.485,.963),(.213,.091,.671))
        for z,color in [(.771,BRAKE),(.964,RED),(1.161,AMBER)]:
            b.tube(color,(side*.936,-5.519,z),(side*.936,-5.56,z),.09,n=10)
    b.box('263840',(0,-5.491,2.29),(2.038,.098,.589))
    b.box(GLINT,(0,-5.547,2.29),(1.923,.013,.467))
    b.box(SHADE,(0,-5.468,.932),(1.42,.083,.569))
    for k in range(5):
        b.box(STEEL,(0,-5.517,.739+.097*k),(1.409,.018,.046))
    for side in SIDES:
        b.box(EDGE,(0,5.47*side,2.693),(1.735,.168,.273))
        lettering(b,'38 GEARY',(0,5.565*side,2.697),.0415,'ffb622',side*Y)
        b.box(GOLD,(0,5.563*side,.451),(.426,.015,.176))
        lettering(b,'3128',(0,5.576*side,.456),.019,DARK,side*Y)
    save('bus')

def cable_car():
    start()
    b=Part('body')
    claret,teak,ivory,brass='802529','964527','f2d99e','ce9c44'
    b.box(DARK,(0,0,.435),(1.719,7.931,.37),.075)
    b.box(claret,(0,0,.706),(2.331,8.477,.226),.046)
    b.box('794023',(0,0,.858),(2.299,8.393,.105))
    b.box(ivory,(0,-2.023,1.414),(2.129,4.059,1.059))
    b.box(teak,(0,-2.023,2.182),(2.117,4.02,.88))
    b.box(teak,(0,3.968,1.427),(2.124,.198,1.041))
    for side in SIDES:
        for y in (-2.564,2.564):
            wheel(side,y<0,.54,y,.342,.213,rim=STEEL)
        b.box(ivory,(0,side*3.992,1.425),(2.126,.171,.833))
        b.box(claret,(0,side*4.116,1.369),(1.985,.081,.624))
        b.box(DARK,(0,side*4.226,.56),(2.232,.212,.157))
        b.box(brass,(0,side*4.283,.573),(2.243,.101,.04))
        for x in (-.473,.473):
            b.box(teak,(x,side*3.987,2.258),(1.064,.208,1.047))
            b.box(GLASS,(x,side*4.1,2.257),(.873,.037,.854))
            b.box(GLINT,(x,side*4.122,2.541),(.871,.026,.271))
            b.box(brass,(x,side*4.136,2.405),(.889,.025,.036))
        b.box(teak,(0,side*4.031,2.844),(2.096,.263,.312))
        b.box('3d251e',(0,side*4.172,2.85),(1.859,.036,.247))
        lettering(b,'POWELL',(0,side*4.206,2.85),.041,CREAM,side*Y)
        b.tube(brass,(0,side*4.16,1.329),(0,side*4.326,1.329),.203,n=14)
        b.tube('fff3cf',(0,side*4.331,1.329),(0,side*4.36,1.329),.151,n=14)
        lettering(b,'21',(.672,side*4.17,1.378),.054,ivory,side*Y)
        b.box(teak,(1.133*side,-2.016,1.742),(.218,4.19,.11))
        for j in range(4):
            y=-3.558+j*1.022
            b.box(GLASS,(1.077*side,y,2.233),(.075,.857,.822))
            b.box(GLINT,(1.124*side,y,2.465),(.038,.855,.347))
            b.box(claret,(1.066*side,y,1.281),(.034,.927,.568))
            b.box(brass,(1.147*side,y,2.319),(.028,.886,.045))
        b.box(EDGE,(1.095*side,-2.01,1.293),(.029,3.663,.54))
        b.box(ivory,(1.111*side,-2.01,1.293),(.014,3.589,.49))
        lettering(b,'CABLE CAR',(1.124*side,-2.01,1.298),.084,claret,side*X)
        # Open-sided front platform with slatted benches, brass rails and stanchions
        b.box(teak,(.573*side,1.949,1.091),(.565,3.859,.383))
        for j in range(4):
            b.box('cf8141',((.367+j*.149)*side,1.952,1.319),(.127,3.886,.057))
            b.box(teak,(.361*side,1.949,1.397+.122*j),(.072,3.859,.091))
        for y in (.104,1.326,2.671,3.898):
            b.tube(teak,(1.051*side,y,.881),(1.051*side,y,2.908),.053,n=8)
            b.tube(brass,(1.051*side,y,1.201),(1.051*side,y,1.922),.058,n=8)
        b.box(teak,(1.174*side,1.989,.511),(.341,4.189,.087))
        b.box(brass,(1.333*side,1.989,.53),(.038,4.201,.069))
        b.box(claret,(1.083*side,-.012,2.827),(.137,8.141,.261))
        for y in (-3.784,3.796):
            b.tube(AMBER,(1.119*side,y,2.818),(1.171*side,y,2.818),.078,n=8)
    # Riders on the outboard benches. Their poses are part of the body batch.
    for side,y,top,pants,skin,hair in [(1,1.04,'de8152','354662','cf8956','332229'),
                                      (-1,2.16,'267187','243448','995438','211521'),
                                      (1,2.83,'608549','885540','daa177','834529')]:
        b.tube(top,(side*.693,y,1.393),(side*.617,y,1.898),.137,.177,n=8)
        b.tube(skin,(side*.621,y,1.872),(side*.681,y,2.038),.061,n=6)
        b.box(skin,(side*.679,y,2.031),(.198,.17,.229),.037)
        b.box(hair,(side*.652,y,2.119),(.217,.193,.118),.047)
        b.box(EDGE,(side*.775,y,2.056),(.031,.166,.045))
        for k in (-1,1):
            b.tube(pants,(side*.637,y+.074*k,1.391),(side*.997,y+.074*k,1.37),.081,.069)
            b.tube(pants,(side*.992,y+.074*k,1.37),(side*1.06,y+.074*k,.954),.068,.058)
            b.box(DARK,(side*1.107,y+.074*k,.927),(.234,.104,.085))
            b.tube(top,(side*.634,y+.146*k,1.835),(side*.71,y+.201*k,1.558),.066,.059)
            b.tube(skin,(side*.71,y+.201*k,1.561),(side*.933,y+.139*k,1.466),.048,.034)
    # Clerestory roof and bell
    b.box('47332d',(0,0,3.007),(2.57,8.688,.185),.074)
    b.box(brass,(0,0,3.045),(2.576,8.691,.049))
    b.box(ivory,(0,0,3.217),(1.266,7.822,.302))
    for side in SIDES:
        for j in range(9):
            b.box(GLASS,(side*.641,-3.41+j*.849,3.219),(.032,.722,.182))
    b.box('552b25',(0,0,3.427),(1.526,8.021,.186),.082)
    b.tube(brass,(0,3.685,3.521),(0,3.685,3.761),.127,.063,n=10)
    save('streetcar')

def signals():
    start()
    b=Part('mast')
    pole='556972'
    b.tube(pole,(0,0,-.4),(0,0,5.889),.105,.074,n=8)
    b.tube('43505a',(0,0,-.4),(0,0,.528),.21,.164,n=8)
    b.tube(STEEL,(0,0,.503),(0,0,.56),.169,.169,n=8)
    b.beam(pole,(0,0,5.8),(-3.877,0,5.8),.121)
    b.beam(pole,(0,0,4.909),(-1.043,0,5.786),.085)
    for x,z in ((-.399,3.455),(-3.717,5.242)):
        b.beam(SHADE,(x,0,z),(0,0,z) if x>-.5 else (x,0,5.853),.093)
        b.box('e5ac32',(x,0,z),(.538,.273,1.322))
        b.box(EDGE,(x,-.144,z),(.457,.047,1.227))
        for i,color in enumerate(('ff1f20','ffb711','00f188')):
            cz=z+.389-i*.389
            b.tube(DARK,(x,-.16,cz),(x,-.219,cz),.187,n=12)
            b.tube(color,(x,-.222,cz),(x,-.241,cz),.155,n=12)
            for j in range(6):
                a=j*tau/12
                c=a+tau/12
                b.add(RUBBER,[(x+.184*cos(f),y,cz+.184*sin(f))
                    for y,f in [(-.167,a),(-.341,a),(-.341,c),(-.167,c)]],(cos(a),0,sin(a)))
    save('signals')

def commuter_meshes():
    """Small, contiguous meshes for city-scale traffic and shadow casters.
    Match the full-size models' wheelbase, light positions, colors and roof
    outline. One rigid piece per vehicle is sufficient beyond 50 metres.
    """
    start()
    saloon=(1.004,2.426,.96,.35,1.52,-1.595,1.078,-1.134,.507,.811,1.51)
    for kind,color,data in [
        ('compact','ffcf85',(.866,1.869,.884,.31,1.215,-1.825,.805,-1.363,.292,.695,1.417)),
        ('van','30a79b',(1.04,2.365,1.196,.37,1.477,-2.361,2.143,-2.285,1.523,.926,2.105)),
        ('sedan','68aec1',saloon),('taxi','ffb91e',saloon),('police','172033',saloon),
        ('hero','fb4126',(1.,2.341,.927,.36,1.429,-1.78,1.01,-.724,.159,.701,1.371)),
    ]:
        b=Part(kind)
        w,length,h,r,axle,back,front,lo,hi,wr,height=data
        roof=WHITE if kind in ('van','police') else color
        waist=w-.09
        b.loft(color,[[V((x,y,z)) for x,y in corners(w-off,length-off,.061)]
                    for z,off in [(.206,.046),(h-.078,0),(h,.068)]])
        b.loft(roof,[[V((side*u,y,z)) for side,y in [(-1,a),(1,a),(1,c),(-1,c)]]
                    for a,c,u,z in [(back,front,waist,h-.012),(lo,hi,wr,height)]])
        for s,y,end in [(-1,back,lo),(1,front,hi)]:
            def pane(a,t):
                return (a*(linear(waist,wr,t)-.059),linear(y,end,t)+s*.014,linear(h,height,t))
            b.add(GLASS,[pane(a,t) for a,t in ((-1,.052),(1,.052),(1,.928),(-1,.928))],Y*s)
            def side(a,t):
                return (s*(linear(waist,wr,t)+.014),linear(linear(back,lo,t),linear(front,hi,t),a),
                    linear(h,height,t))
            for a,c in [(.062,.449),(.478,.94)]:
                b.add(GLASS,[side(u,t) for u,t in ((a,.065),(c,.065),(c,.93),(a,.93))],s*X)
            for cy in (-axle,axle):
                center=V((s*(w-.108),cy,r))
                b.tube(RUBBER,center-X*s*.106,center+X*s*.139,r,n=10)
                b.add(STEEL,[center+s*.149*X+.56*r*(Y*cos(i*tau/10)+Z*sin(i*tau/10))
                             for i in range(10)],s*X)
            b.box(CHROME,(0,s*length,.429),(w*1.957,.16,.13))
            b.box(STEEL,(s*(w+.03),front-.37,h+.086),(.185,.101,.117))
            b.box('fff3cf',(w*.684*s,length+.046,h-.21),(.33,.044,.155))
            b.box(BRAKE,(s*w*.718,-length-.027,.682),(.372,.057,.197))
            if kind in ('taxi','van'):
                b.box(DARK if kind=='taxi' else GOLD,(s*w,0,h-.24),(.018,2.085,.063))
        b.box(EDGE,(0,length+.01,h-.193),(1.85*w,.041,.246))
        b.box(EDGE,(0,-length-.021,.652),(.361,.058,.186))
        if kind=='taxi':
            b.box(CREAM,(0,-.183,1.648),(.694,.248,.223))
        if kind=='police':
            b.box('143875',(0,-.144,1.629),(1.46,.247,.179))
    for rail in (True,False):
        b=Part('streetcar' if rail else 'bus')
        w,l,h=(1.233,4.286,3.24) if rail else (1.22,5.47,3.08)
        body='992c28' if rail else 'c6c5ba'
        b.box(body,(0,0,1.44),(2*w,2*l,2.17),.045)
        b.box(GLASS,(0,0,1.999),(2*w+.024,2*l+.013,1.07))
        b.box(CREAM if rail else 'ed4e33',(0,0,h-.263),(2*w+.04,2*l+.048,.571))
        b.box('3a3735' if rail else 'd4d3c9',(0,0,h),(2*w+.083,2*l+.081,.13))
        if rail:
            b.box('764831',(0,0,h+.197),(1.377,2*l-.339,.315))
            b.box('292726',(0,0,h+.366),(1.539,2*l-.267,.117))
        for d in SIDES:
            b.box('e3a146' if rail else 'd23d23',(d*w,0,1.358),(.061,2*l,.175))
            for y in interval(-l+.015,l-.015,8):
                b.box('bc8339' if rail else EDGE,(d*w,y,2.021),(.094,.116,1.124))
            for y in [-l*.568,l*.568]:
                pt=V((d*w*.84,y,.438))
                b.tube(DARK,pt-X*d*.217,pt+X*d*.174,.438,n=10)
            b.box(DARK,(0,l*d,.512),(2*w,.124,.191))
            b.box('ffb622',(0,l*d,2.683),(.774,.113,.203))
            b.box('fff3cf',(0 if rail else d*.889,l+.046,1.33 if rail else .941),(.277,.102,.191))
            b.box(BRAKE,(d*.897,-l-.044,.788),(.217,.083,.181))
    save('vehicles-low')

if __name__ == '__main__':
    for model,generate in [('bus',transit_bus),('streetcar',cable_car),('signals',signals)]:
        if model in args or not args: generate()
    if 'hero' in args or not args: hero()
    for model in ['taxi','police','van','sedan','compact']:
        if model in args or not args: traffic(model)
    if 'vehicles-low' in args or not args: commuter_meshes()
