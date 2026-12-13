"""Hand-authored low-poly vehicles and characters for the SF street scene.
Run from the project root:
    blender -b --factory-startup -P tools/vehicles.py
Pass -- hero (or another asset name) to regenerate a single model.
"""
from pathlib import Path
from math import sin, cos, tau, sqrt, radians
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

def wheel(side,back,x,y,r,width,hero=False,rim=CHROME):
    center=V((x*side,y,r))
    w=Part('wheel'+('R' if back else 'F')+('R' if side>0 else 'L'),center,'vinyl')
    n = 20 if hero else 12
    def point(d,rho=0,t=0):
        return center+V((side*width*d,r*rho*cos(t),r*rho*sin(t)))
    def ring(color,d,u,e,v):
        for i in range(n):
            a,b=tau*i/n,tau*(i+1)/n
            w.add(color,[point(d,u,a),point(d,u,b),point(e,v,b),point(e,v,a)],
                  V((side*(u-v),(e-d)*cos(a),(e-d)*sin(a))))
    def disc(color,d,u):
        w.add(color,[point(d,u,tau*i/n) for i in range(n)],side*X)
    w.add(RUBBER,[point(-.46,.94,tau*i/n) for i in range(n)],-side*X)
    if not hero:
        ring(TIRE,-.46,.94,-.37,1)
        ring(RUBBER,-.37,1,.41,1)
        ring(TIRE,.41,1,.5,.84)
        disc(RUBBER,.5,.84)
        disc(rim,.509,.61)
        disc(STEEL,.513,.38)
        disc(SHADE,.516,.17)
        return w
    ring(RUBBER,-.46,.94,-.38,1)
    ring(TIRE,-.38,1,.36,1)
    ring(RUBBER,.36,1,.48,.94)
    ring(TIRE,.48,.94,.51,.76)
    ring(RUBBER,.51,.76,.49,.65)
    ring(CHROME,.49,.65,.53,.6)
    ring(STEEL,.53,.60,.46,.52)
    disc(DARK,.45,.52)
    ring('f9eac8',.499,.817,.504,.79)
    for i in range(5):
        a=tau*i/5
        w.add('dca24b',[point(.495,.15,a-.5),point(.495,.57,a-.13),point(.495,.57,a+.13),point(.495,.15,a+.5)],side*X)
        w.add('fbd284',[point(.497,.15,a),point(.497,.57,a-.11),point(.497,.57,a),point(.497,.15,a+.47)],side*X)
    disc(CHROME,.52,.22)
    disc(DARK,.535,.145)

    return w

def interpolate(rows,y):
    for a,b in zip(rows,rows[1:]):
        if y <= b[0]+.0001:
            t = max(0,min(1,(y-a[0])/(b[0]-a[0])))
            return [u+(v-u)*t for u,v in zip(a,b)]
    return rows[-1]

def chassis(b,paint,shade,rows,axles,r,wheel_w,track,hero=False,rim=CHROME):
    # Stations specify half width and shoulder height along a longitudinal spine.
    arches=[]
    for i,cy in enumerate(axles):
        for side in SIDES:
            wheel(side,i==0,track,cy,r,wheel_w,hero,rim)
        for a in ([170,152,132,111,90,69,48,28,10] if hero else [170,135,90,45,10]):
            arches.append(cy+cos(radians(a))*r*1.17)
        arches.extend([cy-1.23*r,cy+1.23*r])
    ys=sorted(set(arches+[row[0] for row in rows]))
    sec=[]
    for y in ys:
        _,w,h=interpolate(rows,y)
        dist=min(abs(cy-y) for cy in axles)
        floor=.21 if dist > 1.16*r else r + sqrt(max(0,(1.17*r)**2-dist**2))
        sec.append((y,w,h,floor))
    for side in SIDES:
        for a,c in zip(sec,sec[1:]):
            def strip(color,f,g,normal):
                b.add(color,[f(a),g(a),g(c),f(c)],normal)
            def pt(off,ht):
                return lambda row: V((side*(row[1]+off),row[0],ht(row)))
            top=pt(-.105,lambda q:q[2])
            lip=pt(-.026,lambda q:q[2]-.052)
            belt=pt(0,lambda q:q[2]-.133)
            base=pt(-.038,lambda q:q[3])
            strip(paint,top,lip,Z)
            strip(paint,lip,belt,side*X)
            strip(paint,belt,base,side*X)
            strip(DARK,base,pt(-.3,lambda q:q[3]),-Z)
            if hero:
                strip(shade,pt(.001,lambda q:q[2]-.134),pt(-.001,lambda q:q[2]-.147),side*X)
                strip(STEEL,pt(-.033,lambda q:q[3]),pt(-.030,lambda q:q[3]+.015),side*X)
    for a,c in zip(rows,rows[1:]):
        def top(q,d): return (d*(q[1]-.105),q[0],q[2])
        b.add(paint,[top(a,1),top(a,-1),top(c,-1),top(c,1)],Z)
    for index,s in ((0,-1),(-1,1)):
        y,w,h,_=sec[index]
        b.add(paint,[(side*(w+off),y,z) for side in SIDES for off,z in
                ([(-.038,.21),(0,h-.133),(-.026,h-.052),(-.105,h)] if side<0 else
                 [(-.105,h),(-.026,h-.052),(0,h-.133),(-.038,.21)])],s*Y)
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

def cabin(b,color,base,roof,hero=False,pillars=(),trim=CHROME):
    back,front,w,z=base
    lo,hi,r,h=roof
    # Painted body under glazing.
    b.loft(color,[[V((s*ww,y,zz)) for s,y in [(-1,start),(1,start),(1,end),(-1,end)]]
                  for start,end,ww,zz in [(back,front,w,z),(lo,hi,r,h)]])
    for side,y,u in ((-1,back,lo),(1,front,hi)):
        def windshield(f,a):
            return V((a*(w*(1-f)+r*f-.043),y*(1-f)+u*f+side*.008,z*(1-f)+h*f))
        panel(b,[windshield(v,a) for v,a in [(.035,-1),(.035,1),(.95,1),(.95,-1)]],side*Y+Z,GLASS,.044,trim)
        if hero:
            if side<0:
                for f in (.135,.26,.385,.51):
                    b.add(GLINT,[windshield(t,a)+side*.003*Y for t,a in ((f,-.96),(f,.96),(f+.008,.96),(f+.008,-.96))],-Y+Z)
            else:
                for a in (-.3,.5):
                    b.beam(EDGE,windshield(.095,a-.58)+Z*.012,windshield(.145,a)+Z*.012,.018)
    for side in SIDES:
        def p(y,t):
            return V((side*(w*(1-t)+r*t+.008),y,z*(1-t)+h*t))
        left=(back+.26 if hero else back+.105,lo+.065)
        for lower,upper in [*pillars,(front-.115,hi-.042)]:
            panel(b,[p(left[0],.044),p(lower,.044),p(upper,.96),p(left[1],.96)],side*X,GLASS,.034,trim)
            left=(lower+.038,upper+.038)
        b.beam(trim,p(back+.078,.022),p(front-.045,.022),.026)
    # Chamfer along the roof edge
    b.loft(color,[[V((u,(lo+hi)/2+v,zz)) for u,v in corners(r-off,(hi-lo)/2-off,.044)]
                  for zz,off in [(h-.008,0),(h+.033,.071)]])

def plate(b,y,z):
    b.box(DARK,(0,y,z),(.535,.038,.235),.015)
    b.box(CHROME,(0,y-.021,z),(.482,.016,.211))
    b.box('ffca52',(0,y-.031,z),(.46,.011,.194))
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
                b.add('152642',[p-t-u,p-t+u,q+t+u,q+t-u],-Y)
    b.add(RED,[v(-6,7),v(6,7),v(6,8),v(-6,8)],-Y)
    for side in SIDES:
        b.add(STEEL,[v(9*side,7),v(10*side,7),v(10*side,8),v(9*side,8)],-Y)

def hero():
    start()
    b=Part('body')
    brake=Part('brake',finish='brake')
    paint,shade='fb4126','a91921'
    rows=[(-2.265,.96,.938),(-2.02,.998,.958),(-1.60,1.008,.962),(-.91,.994,.958),
          (-.35,.984,.953),(.97,.993,.953),(1.5,1.005,.94),(1.95,1,.91),(2.27,.968,.875)]
    axles=(-1.466,1.455)
    chassis(b,paint,shade,rows,axles,.35,.283,.873,hero=True)
    cabin(b,paint,(-1.783,.98,.865,.952),(-.774,.223,.727,1.327),hero=True,pillars=[(-.601,-.492)])
    # Cream racing stripe with narrow gold keyline.
    for side in SIDES:
        for color,x0,x1 in ((CREAM,.033,.288),(GOLD,.308,.336)):
            for y0,y1 in [(-2.265,-1.772),(.968,2.27)]:
                stops=[y0]+[r[0] for r in rows if y0<r[0]<y1]+[y1]
                for a,c in zip(stops,stops[1:]):
                    b.add(color,[(x*side,y,interpolate(rows,y)[2]+.003)
                                 for x,y in ((x0,a),(x1,a),(x1,c),(x0,c))],Z)
            b.add(color,[(side*x,y,z) for x,y,z in ((x0,-.702,1.363),(x1,-.702,1.363),(x1,.15,1.363),(x0,.15,1.363))],Z)
            for y,txt in ((-2.268,.9381),(2.273,.8751)):
                b.add(color,[(side*x,y,z) for x,z in ((x0,txt),(x1,txt),(x1,txt-.081),(x0,txt-.081))],y*Y)
        # Hood vent, pins and fender creases
        b.box(shade,(side*.5,1.44,.951),(.219,.354,.036),.008)
        b.box(EDGE,(side*.5,1.44,.972),(.181,.305,.011))
        for i in range(5):
            b.box(SHADE,(side*.5,1.31+.064*i,.979),(.178,.022,.01))
        b.tube(STEEL,(side*.652,2.067,.899),(side*.652,2.067,.91),.039)
        # Lower sill and inset side graphics
        b.box(shade,(side*.955,0,.236),(.064,2.08,.084))
        b.box(CHROME,(side*.988,0,.207),(.01,2.083,.024))
        for a,c in zip(rows,rows[1:]):
            if a[0]<-2.1 or c[0]>2.1: continue
            for color,z,d in ((CREAM,.842,.026),(GOLD,.872,.012)):
                b.add(color,[(side*(r[1]+.006),r[0],h) for r,h in ((a,z),(a,z+d),(c,z+d),(c,z))],side*X)
        for k in range(3):
            b.beam(SHADE,(side*.993,-.998+.071*k,.545),(side*.999,-.946+.071*k,.724),.03)
        for a,c in [((-.723,.836),(-.735,.356)),((-.735,.356),(.726,.356)),((.726,.356),(.876,.84))]:
            b.beam(shade,(side*(interpolate(rows,a[0])[1]-.003),*a),(side*(interpolate(rows,c[0])[1]-.003),*c),.011)
        b.box(EDGE,(side*.992,-.50,.74),(.03,.21,.055))
        b.box(CHROME,(side*1.007,-.502,.755),(.041,.21,.039),.008)
        b.beam(CHROME,(side*.866,.667,.935),(side*1.029,.713,1.035),.046)
        b.box(paint,(side*1.052,.709,1.063),(.18,.113,.121),.028)
        b.box(EDGE,(side*1.052,.647,1.063),(.157,.013,.099))
        b.box(STEEL,(side*1.052,.636,1.063),(.14,.012,.082))
        for y,c in [(-2.057,RED),(2.082,AMBER)]:
            b.box(CHROME,(side*.982,y,.604),(.039,.157,.065))
            b.box(c,(side*1.003,y,.604),(.014,.125,.041))
    # Black inset tail, chrome lip, center badge, louvered triple tail lamps.
    b.box(CHROME,(0,-2.28,.714),(1.835,.057,.307),.022)
    b.box(EDGE,(0,-2.303,.714),(1.788,.033,.276))
    for side in SIDES:
        b.box(STEEL,(side*.576,-2.325,.714),(.593,.022,.222))
        b.box(DARK,(side*.576,-2.337,.714),(.57,.012,.206))
        for i in range(3):
            x=side*(.387+i*.19)
            b.box(RED,(x,-2.346,.713),(.161,.021,.177))
            brake.box(BRAKE,(x,-2.359,.726),(.135,.012,.126))
            b.box('ff9880',(x,-2.366,.778),(.123,.005,.014))
            b.box('96222b',(x,-2.366,.719),(.13,.005,.01))
        b.box(CHROME,(side*.214,-2.325,.692),(.066,.02,.136))
        b.box('fff0c9',(side*.214,-2.341,.692),(.046,.018,.114))
    b.tube(CHROME,(0,-2.319,.715),(0,-2.362,.715),.117,n=16)
    b.tube(DARK,(0,-2.363,.715),(0,-2.366,.715),.091,n=16)
    b.add(GOLD,[(x,-2.369,.715+z) for x,z in [(.03,.078),(-.052,-.005),(-.008,-.005),(-.03,-.078),(.052,.005),(.008,.005)]],-Y)
    for y in (-2.283,2.275):
        b.box(STEEL,(0,y,.487),(1.971,.145,.155),.036)
        b.box(CHROME,(0,y*1.028,.519),(1.897,.042,.081),.018)
        b.box(SHADE,(0,y*1.033,.476),(1.843,.026,.017))
        for side in SIDES:
            b.box(RUBBER,(side*.595,y*1.036,.492),(.102,.055,.151),.013)
    plate(b,-2.358,.407)
    b.box(shade,(0,-2.271,.281),(1.76,.084,.134))
    for side in SIDES:
        x=.595*side
        b.tube(STEEL,(x,-2.117,.242),(x,-2.376,.242),.077,n=12)
        b.tube(CHROME,(x,-2.346,.242),(x,-2.386,.242),.078,n=12)
        b.tube(DARK,(x,-2.384,.242),(x,-2.389,.242),.062,n=12)
        b.box('d92c2d',(side*.492,-2.317,.289),(.199,.015,.062))
    # Grille, sealed-beam lights, amber repeaters.
    b.box(CHROME,(0,2.278,.691),(1.852,.045,.298),.02)
    b.box(DARK,(0,2.303,.691),(1.811,.035,.261))
    for i in range(4):
        b.box(SHADE,(0,2.322,.6+.058*i),(.892,.018,.012))
    for side in SIDES:
        for x in (.551,.781):
            b.tube(CHROME,(side*x,2.295,.695),(side*x,2.345,.695),.116,n=12)
            b.tube(SHADE,(side*x,2.345,.695),(side*x,2.348,.695),.096,n=12)
            b.tube('fff3d5',(side*x,2.348,.695),(side*x,2.356,.695),.084,n=12)
        b.box(AMBER,(side*.665,2.275,.351),(.23,.044,.074))
    b.box(DARK,(0,2.269,.236),(1.842,.144,.085),.018)
    b.box(EDGE,(0,2.271,.36),(.878,.055,.093))
    save('hero')

if 'hero' in args or not args: hero()

def traffic(kind):
    start()
    b=Part('body')
    van=kind=='van'
    hatch=kind=='compact'
    police=kind=='police'
    taxi=kind=='taxi'
    paint={'compact':'ffcf85','van':'30a79b','sedan':'68aec1','police':'172033','taxi':'ffb91e'}[kind]
    shade=RUBBER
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
    chassis(b,paint,shade,stations,axles,r,.249,w-.124,rim=DARK if police else CHROME)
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
            for i in range(28):
                y=(i-14)*.109
                z=.663+(.069 if i%2 else 0)
                b.add(DARK,[(side*(w+.004),y+j,z+k) for j,k in [(0,0),(.109,0),(.109,.069),(0,.069)]],side*X)
        if van:
            for color,z,d in ((GOLD,.914,.13),('f36436',.812,.071)):
                b.add(color,[(side*(w+.004),y,t) for y,t in [(-length,z),(2.14,z),(2.14,z+d),(-length,z+d)]],side*X)
        b.box(RUBBER,(side*(w-.022),0,.303),(.033,1.474 if hatch else 1.974,.036))
        b.box(CHROME,(side*w,0,h-.112),(.022,2*length-.54,.032))
        for y in ([.71,-.811] if van else [-.302] if hatch else [-.16,-.832]):
            b.box(CHROME if not hatch else DARK,(side*w,y,h-.208),(.044,.177,.041))
        b.box(RUBBER,(side*(w+.016),cabinBase[1]-.366,h+.089),(.231,.121,.127))
        b.box(STEEL,(side*(w+.016),cabinBase[1]-.427,h+.089),(.201,.011,.089))
    # grille, head and tail lights
    grilleZ=stations[-1][2]-.169
    b.box(DARK,(0,length+.009,grilleZ),(w*1.877,.032,.256))
    for z in [grilleZ-.063,grilleZ,grilleZ+.063]:
        b.box(STEEL,(0,length+.026,z),(.79*w,.01,.014))
    for side in SIDES:
        if van or hatch:
            b.tube(CHROME,(side*w*.653,length+.014,grilleZ),(side*w*.653,length+.057,grilleZ),.127,n=10)
            b.tube('fff3cf',(side*w*.653,length+.055,grilleZ),(side*w*.653,length+.062,grilleZ),.097,n=10)
        else:
            b.box(CHROME,(side*w*.682,length+.038,grilleZ),(.455,.047,.215))
            for a in (.573,.789):
                b.box('fff3cf',(side*w*a,length+.064,grilleZ),(.187,.033,.163))
        b.box(AMBER,(side*w*.72,length+.005,grilleZ-.16),(.178,.022,.049))
        for f in SIDES:
            if side < 0:
                b.box(CHROME if not hatch else RUBBER,(0,length*f,.415),(w*1.996,.16,.145))
                b.box(RUBBER,(0,(length+.083)*f,.425),(w*1.972,.014,.033))
            b.box(DARK,(side*w*.547,(length+.084)*f,.416),(.095,.03,.15))
        if van or hatch:
            b.box(DARK,(side*w*.819,-length-.018,.648),(.201,.046,.324))
            b.box(BRAKE,(side*w*.819,-length-.043,.594),(.173,.015,.168))
            b.box(AMBER,(side*w*.819,-length-.043,.738),(.173,.015,.094))
        else:
            b.box(STEEL,(side*w*.667,-length-.018,.705),(.531,.046,.276))
            b.box(RED,(side*w*.667,-length-.043,.705),(.506,.015,.251))
            b.box(BRAKE,(side*w*.732,-length-.055,.705),(.336,.011,.186))
            b.box(WHITE,(side*w*.486,-length-.055,.705),(.087,.011,.186))
    b.box(RUBBER,(0,-length-.018,.647),(.441,.046,.226))
    b.box(GOLD if not police else CHROME,(0,-length-.043,.647),(.401,.015,.186))
    b.box(EDGE,(0,-length-.055,.639),(.266,.015,.061))
    save(kind)

for model in ['taxi','police','van','sedan','compact']:
    if model in args or not args: traffic(model)

# Characters use a shared five-piece rigid animation rig. The lower back
# and upper thigh overlap for clean silhouettes throughout the stride.
def person(name,skin,hair,jacket,pants,accent,shoes):
    start()
    driver=name=='player'
    female=name in ('ped1','ped4')
    short=name in ('ped3','ped4')
    b=Part('body',finish='fabric')
    def sculpt(part,color,*rings):
        part.loft(color,[[V((x+u,y+v,z)) for u,v in corners(rx,ry,.45*min(rx,ry))]
                              for z,x,y,rx,ry in rings])
    def torso(color,*rings):
        sculpt(b,color,*[(z,0,y,w,d) for z,y,w,d in rings])
    # Jeans, belt, softly tapered jacket or T-shirt, collar.
    hip=.168 if female else .177
    mid=.132 if female else .169
    width=.178 if female else .219
    torso(pants,(.825,-.008,hip*.9,.093),(.939,-.009,hip,.115),(1,.0,mid,.106))
    torso(DARK,(.987,0,mid+.004,.109),(1.021,0,mid+.005,.109))
    b.box(GOLD,(0,.111,1.004),(.061,.012,.028))
    torso(jacket,(1.012,0,mid+.011,.114),(1.116,.002,mid+.007,.103),
          (1.323,.014,width-.007,.132),(1.415,.008,width,.12),(1.49,.017,.104,.082))
    torso(skin,(1.453,.016,.068,.067),(1.583,.038,.061,.067))
    torso(accent,(1.461,.013,.097,.085),(1.503,.014,.081,.075))
    if driver:
        torso('121c32',(1.011,0,.184,.12),(1.073,0,.184,.12))
        torso(accent,(1.034,0,.186,.122),(1.046,0,.186,.122))
        b.add(WHITE,[(-.069,.118,1.454),(.069,.118,1.454),(0,.15,1.292)],Y)
        b.beam(STEEL,(0,.15,1.295),(0,.11,1.09),.012)
        for side in SIDES:
            b.add(accent,[(side*x,y,z) for x,y,z in [(.03,.157,1.306),(.117,.134,1.435),(.073,.113,1.486),(.0,.152,1.288)]],Y)
            b.beam('162131',(side*.101,.137,1.192),(side*.137,.107,1.105),.016)
            # Twin winged bolt stitched into the back of the jacket.
            for i in range(3):
                a,d=.162-.019*i,1.373-.032*i
                b.add(CREAM if i==0 else accent,[(side*x,-.129,z) for x,z in [(.053,d-.02),(a,d),(a-.014,d-.021),(.053,d-.042)]],-Y)
        b.add('ffb22e',[(x,-.131,z) for x,z in [(.052,1.426),(-.058,1.285),(-.011,1.285),(-.048,1.18),(.064,1.319),(.012,1.319)]],-Y)
        b.add('ff5c30',[(x,-.132,z) for x,z in [(.008,1.29),(-.048,1.18),(.064,1.319),(.012,1.319)]],-Y)
    if name=='ped2':
        torso(accent,(1.293,.014,width+.001,.132),(1.338,.014,width+.002,.134))
    if name=='ped3':
        for i in range(4):
            b.box(accent,(0,.146,1.211+i*.061),(.017,.01,.017))
    if name in ('ped1','ped3'):
        s=-1 if female else 1
        b.beam('693728',(s*.134,-.098,1.453),(-s*.157,-.139,1.082),.033)
        b.beam('693728',(s*.134,.131,1.453),(-s*.157,.144,1.082),.033)
        b.box('92432e',(-s*.166,-.063,1.025),(.13,.185,.172),.024)
    # Head, ears, eyes, lips.
    torso(skin,(1.515,.067,.055,.072),(1.574,.048,.089,.103),
               (1.691,.037,.095,.109),(1.751,.029,.081,.091))
    for side in SIDES:
        b.box(skin,(side*.096,.041,1.611),(.025,.039,.053))
        if female:
            b.box(GOLD,(side*.1,.041,1.58),(.02,.019,.033))
        if driver or name=='ped3':
            b.box(DARK,(side*.046,.149,1.635),(.086,.013,.047))
            b.box('38526a',(side*.046,.157,1.635),(.071,.006,.035))
            b.box(DARK,(side*.094,.093,1.652),(.01,.116,.012))
            b.box(GOLD,(0,.154,1.645),(.031,.008,.009))
        else:
            b.box(hair,(side*.043,.15,1.635),(.015,.009,.021))
            b.box(hair,(side*.043,.15,1.661),(.039,.007,.007))
        if driver:
            b.box(hair,(side*.084,.084,1.623),(.023,.036,.064))
    b.box('682e2d' if not female else 'a03742',(0,.151,1.566),(.051,.008,.008))
    b.tube(skin,(0,.14,1.631),(0,.159,1.595),.008,.017,n=5)
    # Distinct silhouettes at distance.
    if driver:
        torso(hair,(1.536,-.021,.089,.063),(1.677,-.014,.108,.092),
               (1.733,.025,.112,.126),(1.791,.011,.069,.095))
        sculpt(b,hair,(1.683,.004,.117,.09,.044),(1.754,-.01,.112,.101,.069),(1.806,-.036,.092,.046,.043))
        sculpt(b,'4a2f28',(1.685,-.032,.143,.053,.023),(1.755,.001,.159,.056,.026),(1.786,-.033,.133,.023,.018))
    elif name=='ped1':
        torso(hair,(1.446,-.035,.123,.084),(1.695,-.014,.126,.119),(1.76,.019,.11,.133),(1.801,.02,.054,.074))
        b.box(hair,(0,.13,1.709),(.189,.051,.053))
    elif name=='ped2':
        torso(hair,(1.571,-.045,.123,.077),(1.679,.018,.156,.123),(1.75,.017,.148,.143),(1.831,.02,.091,.087))
    elif name=='ped3':
        torso(hair,(1.581,-.035,.092,.06),(1.718,.012,.105,.106))
        b.tube(accent,(0,.046,1.69),(0,.046,1.708),.179,n=12)
        b.tube('ebb878',(0,.043,1.703),(0,.043,1.806),.116,.091,n=10)
    else:
        torso(hair,(1.573,-.024,.091,.074),(1.696,.027,.113,.128),(1.772,.02,.085,.105))
        b.tube(hair,(0,-.218,1.483),(0,-.092,1.72),.036,.064,n=7)
        b.tube(accent,(0,.026,1.676),(0,.026,1.709),.136,.132,n=12)
    for side,suffix in ((-1,'L'),(1,'R')):
        shoulder=side*(width+.021)
        arm=Part('arm'+suffix,(shoulder,.0,1.385),'fabric')
        leg=Part('leg'+suffix,(side*.092,0,.902),'fabric')
        x=side*.092
        # Knees are a little forward of the hips, feet angled at rest.
        sculpt(leg,pants,(.644 if short else .481,x,.031,.077,.077),
               (.816,x,-.006,.09,.098),(.921,x,0,.087,.091))
        if short:
            sculpt(leg,skin,(.131,x*1.18,-.015,.047,.05),(.32,x*1.12,-.017,.064,.064),
                   (.489,x*1.1,.028,.051,.062),(.674,x,.03,.07,.075))
            sculpt(leg,WHITE,(.084,x*1.18,-.012,.051,.054),(.245,x*1.13,-.018,.062,.064))
        else:
            sculpt(leg,pants,(.107,x*1.18,-.019,.063,.071),(.257,x*1.14,-.011,.071,.082),
                   (.406,x*1.1,.009,.064,.075),(.51,x,.035,.077,.081))
        foot=x*1.18
        sculpt(leg,shoes,(.032,foot,.037,.068,.133),(.084,foot,.036,.067,.124),(.135,foot,-.024,.061,.073))
        sculpt(leg,WHITE,(0,foot,.037,.07,.134),(.034,foot,.037,.07,.134))
        if driver:
            leg.box('ff5132',(foot,-.095,.084),(.099,.022,.031))
            leg.beam('ff5132',(foot+side*.067,-.05,.086),(foot+side*.067,.008,.046),.017)
            leg.box('182234',(foot,-.026,.156),(.14,.163,.046))
        elbow=shoulder+side*.038
        wrist=elbow-side*.009
        sculpt(arm,jacket if name!='ped2' else accent,
               (1.123 if driver else 1.213,elbow,-.028,.06,.069),
               (1.344,shoulder+.017*side,.0,.072,.082),(1.417,shoulder,.007,.061,.063),
               (1.439,shoulder-side*.029,.01,.041,.048))
        if driver:
            sculpt(arm,jacket,(.912,wrist,.03,.051,.06),(1.024,elbow,.001,.062,.067),
                   (1.151,elbow,-.027,.061,.071))
            for z,y in [(1.323,-.002),(1.289,-.006),(.935,.027)]:
                r=.074 if z>1.1 else .057
                sculpt(arm,accent,(z,shoulder+.021*side,y,r,r+.01),(z+.019,shoulder+.021*side,y,r,r+.01))
            arm.box(DARK,(wrist,.032,.902),(.102,.105,.051))
        else:
            sculpt(arm,skin,(.912,wrist,.027,.038,.047),(1.075,elbow,-.016,.054,.058),
                   (1.237,elbow,-.028,.055,.063))
        sculpt(arm,skin,(.785,wrist,.049,.032,.047),(.853,wrist,.033,.043,.056),
               (.929,wrist,.03,.038,.044))
        if driver:
            arm.box(skin,(wrist-side*.026,.077,.855),(.046,.039,.064))
    save(name)

people = [
    ('player','c88053','271d22','22344b','30496a','ffc341','f9eee0'),
    ('ped1','efaf86','9e3d23','ff9d33','2a4859','ffdc81','c75429'),
    ('ped2','814734','211822','278d67','724439','fff5d0','333039'),
    ('ped3','d99169','76695d','c95738','e8ba77','ffe5a0','8f4932'),
    ('ped4','965436','2e1d22','ff624c','212044','aef2cb','479fc3'),
]
for p in people:
    if p[0] in args or not args: person(*p)
