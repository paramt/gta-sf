"""Blender build for the streets, piers, coastline and distant scenery.
Run node tools/survey.js before using Blender's -b -P tools/landscape.py."""
import bpy, math, random, json, os
from math import sin,cos,pi,hypot
from collections import defaultdict
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
globals().update(json.load(open(os.path.join(root,'tools/survey.json'))))
bpy.ops.wm.read_factory_settings(use_empty=True)
rng=random.Random(74)
def color(s):
    return [((int(s[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]+[1.]
class Mesh:
    def __init__(self):
        self.v=[];self.f=[];self.c=[]
    def poly(self,v,c):
        n=len(self.v)
        self.v.extend([(x,-z,y) for x,y,z in v])
        self.f.append(tuple(range(n,n+len(v))))
        self.c.extend(color(c)*len(v))
    def create(self,name):
        me=bpy.data.meshes.new(name)
        me.from_pydata(self.v,[],self.f)
        me.update()
        ca=me.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
        ca.data.foreach_set('color',self.c)
        obj=bpy.data.objects.new(name,me)
        bpy.context.collection.objects.link(obj)
        me.materials.append(mat)
        return obj
mat=bpy.data.materials.new('Scenery')
mat.use_nodes=True
nt=mat.node_tree
node=nt.nodes.new('ShaderNodeVertexColor');node.layer_name='Color'
nt.links.new(node.outputs[0],nt.nodes['Principled BSDF'].inputs[0])
def fade(v):
    t=max(0,min(v-9,66))
    return (t*t/12 if t<6 else 60-(66-t)**2/12 if t>60 else t-3)/60
def height(x,z):
    i=max(LEFT,min(math.floor(x/B),RIGHT-1))
    j=max(NORTH,min(math.floor(z/B),SOUTH-1))
    a,b=fade(x-i*B),fade(z-j*B)
    r,s=heights[j-NORTH:j-NORTH+2]
    k=i-LEFT
    return ((1-a)*r[k]+a*r[k+1])*(1-b)+((1-a)*s[k]+a*s[k+1])*b
def quad(m,x,z,w,d,c,h=0,flip=False):
    v=[(x,z),(x,z+d),(x+w,z+d),(x+w,z)]
    if flip:v=[(b,a) for a,b in v[::-1]]
    m.poly([(a,height(a,b)+h,b) for a,b in v],c)
def wall(m,p,q,h,l,c):
    def vertex(t,y):
        return t[0],height(*t)+y,t[1]
    m.poly([vertex(p,h),vertex(q,h),vertex(q,l),vertex(p,l)],c)
def box(m,x,y,z,w,h,d,c):
    top=[(x+i*w/2,y+h,z+j*d/2) for i,j in ((-1,-1),(-1,1),(1,1),(1,-1))]
    bottom=[(a,y,b) for a,_,b in top]
    m.poly(top,c);m.poly(bottom[::-1],c)
    for i in range(4):m.poly([top[i],bottom[i],bottom[i-1],top[i-1]],c)
asphalt='545563';yellow='ffbb38';white='f9f2de'
roads,paint,walk,nature=Mesh(),Mesh(),Mesh(),Mesh()
cuts=[8,9,12,15,33,51,69,72,75,76]
for i in range(LEFT,RIGHT+1):
    for j in range(NORTH,SOUTH+1):
        x,z=i*B,j*B
        quad(roads,x-8,z-8,16,16,asphalt)
        for flip in (False,True):
            if (i==RIGHT if flip else j==SOUTH):continue
            u,v=(z,x) if flip else (x,z)
            def stripe(a,b,w,d,c):
                for lo,hi in zip(cuts,cuts[1:]):
                    t=max(lo,b); l=min(hi,b+d)-t
                    if l>0:quad(paint,u+a,v+t,w,l,c,.026,flip)
            for lo,hi in zip(cuts,cuts[1:]):
                quad(roads,u-8,v+lo,16,hi-lo,asphalt,0,flip)
            for s in [-1,1]:
                stripe(s*.185-.073,11,.146,62,yellow)
                stripe(s*7.49-.06,10,.12,64,'d7d3c8')
                for t in range(14,71,8):
                    stripe(s*3.83-.071,t,.142,3.45,white)
                # Broad crossing stripes and a stop line on the approach.
                t=8.52 if s==1 else 73.43
                for k in range(16):
                    stripe(k*.92-7.14,t,.47,2.05,white)
                stripe(.32 if s==1 else -7.41,11.28 if s==1 else 72.47,7.09,.25,white)
            if (not flip and i==-2 and -3<=j<5):
                for r in [-2.7,-1.3,1.3,2.7]:
                    stripe(r-.07,8,.14,68,'252c35')
                    stripe(r-.028,8,.056,68,'a7aab1')
        if i>=RIGHT or j>=SOUTH:continue
        park=[i,j] in parks
        # Raised curb, contrasting tile border and central plot.
        for a,b in zip(cuts,cuts[1:]):
            for c,d in zip(cuts,cuts[1:]):
                inside=a>=12 and b<=72 and c>=12 and d<=72
                col=('8ca95e' if park else 'b0a291') if inside else ('ddd3c0' if a<9 or b>75 or c<9 or d>75 else 'c9bead')
                quad(walk,x+a,z+c,b-a,d-c,col,.16)
            cur='ce4e40' if a>=69 or a<15 else 'a59a8e'
            for p,q in [((a,8),(b,8)),((76,a),(76,b)),((b,76),(a,76)),((8,b),(8,a))]:
                wall(walk,(x+p[0],z+p[1]),(x+q[0],z+q[1]),.16,-.08,cur)
                if cur=='ce4e40':
                    ax,bz=min(p[0],q[0]),min(p[1],q[1])
                    quad(paint,x+min(ax,75.78),z+min(bz,75.78),abs(p[0]-q[0]) or .22,abs(p[1]-q[1]) or .22,'cb4b42',.173)
# Sea walls, boardwalks and a long strip of sand at Ocean Beach
for start,stop,const,swap in [(-596,596,-344,0),(-596,596,680,0),(-351,687,-596,1),(-351,687,596,1)]:
    s=1 if const>0 else -1
    for k in range(start,stop,7):
        end=min(k+7,stop);w=end-k
        if const==-344 and ((k< -410 and end>-430) or (k<514 and end>494)):continue
        def block(off,y,d,h,c):
            args=((const+s*off,y,k+w/2,d,h,w) if swap else (k+w/2,y,const+s*off,w,h,d))
            box(walk,*args,c)
        block(3.5,-2,7,7.16,'c9b7a1')
        block(6,5.16,.46,.6,'b3a081')
        if const==-596:
            nature.poly([(-603,4,k),(-641,-.3,k),(-641,-.3,end),(-603,4,end)],'eed29b')
for x,l in [(-233,46),(-191,38),(-120,25),(-61,31),(82,43),(139,54),(198,51),(335,76)]:
    box(walk,x,3.32,-347-l/2,13,1.5,l+6,'986945')
    for k in range(0,l,7):
        for a in [-5,5]:box(walk,x+a,-2,-350-k,.68,7.2,.68,'584138')
# Mountain roads. The long gap is filled by the detailed suspension bridge asset.
def stripvertex(i,r,h):
    p=coast[i]
    def unit(p,q):
        dx,dz=q['x']-p['x'],q['z']-p['z']
        d=hypot(dx,dz)
        return dx/d,dz/d
    a,b=unit(coast[max(0,i-1)],coast[max(1,i)])
    c,d=unit(coast[min(i,len(coast)-2)],coast[min(i+1,len(coast)-1)])
    if i and abs(p['x']-coast[i-1]['x'])>300:c,d=a,b
    if i<len(coast)-1 and abs(p['x']-coast[i+1]['x'])>300:a,b=c,d
    ratio=1+a*c+b*d
    return p['x']-r*(b+d)/ratio,p['y']+h,p['z']+r*(a+c)/ratio
for i in range(len(coast)-1):
    p,q=coast[i:i+2]
    if abs(p['x']-q['x'])>300:
        for v in (p,q):
            box(roads,v['x'],v['y']-.28,v['z'],16,.27,2.6,asphalt)
        continue
    def band(m,l,r,h,c,h2=None):
        if h2==None:h2=h
        m.poly([stripvertex(i,l,h),stripvertex(i,r,h2),stripvertex(i+1,r,h2),stripvertex(i+1,l,h)],c)
    band(roads,-8,8,0,asphalt)
    for s in [-1,1]:
        band(paint,s*.19-.073,s*.19+.073,.026,yellow)
        band(paint,s*7.4-.07,s*7.4+.07,.026,white)
        if i%2==0:band(paint,s*3.9-.075,s*3.9+.075,.026,white)
        band(walk,s*8,s*10,.15,'c7b9a3')
        band(walk,s*8,s*8,0,'857d79',.15)
        band(walk,s*9.7,s*10,.95,'f4dab0')
        band(walk,s*9.7,s*9.7,.16,'a79c93',.95)
        band(walk,s*10,s*10,-1.1,'9c958d',.95)
        if p['x']>490 and p['z']>-569:
            band(walk,s*10,0,-1.1,'a09387')
            if i%4==0:box(walk,p['x']+s*6,-1,p['z'],2,p['y'],2,'a59b90')
        else:
            band(nature,s*10,s*16,-.3,'99a655',-.75)
            band(nature,s*16,s*32,-.75,rng.choice(['a2846a','ae8d71','957a66']),-max(p['y'],q['y'])-3)
def landform(x,z,w,d,h,n,cols):
    rings=[]
    for k,m in enumerate([1,.78,.52,.28,.1]):
        ring=[]
        for j in range(n):
            t=j*2*pi/n
            r=m*rng.uniform(.87,1.14)
            y=-4 if k==0 else h*[0,.37,.74,.91,1][k]*rng.uniform(.89,1.11)
            ring.append((x+cos(t)*w*r,y,z+sin(t)*d*r))
        rings.append(ring)
        if k:
            for j in range(n):
                a,b,c,e=rings[k-1][j-1],rings[k-1][j],ring[j],ring[j-1]
                palette=cols[min(k-1,len(cols)-1)]
                for f in ((a,c,b),(a,e,c)):nature.poly(f,rng.choice(palette))
    nature.poly(ring[::-1],cols[-1][0])
rock=[['997b68','9e846e','a68a6e'],['919455','989852','9a9e5b'],['929557','a3a45c','91a15c']]
landform(139,-456,63,32,10,18,rock)
landform(-511,-445,68,97,31,20,rock)
landform(425,-681,72,44,31,22,rock)
landform(525,-986,284,148,98,22,rock)
landform(-663,-597,194,149,67,24,rock)
for k in range(55):
    t=k*2*pi/55; r=rng.uniform(1340,1670)
    cols=[['777f6c','949066','858e68'],['7c936f','7b8862','79896b'],['8c9969','779068','9b9d6b']]
    landform(cos(t)*r,sin(t)*r,370,270,rng.uniform(82,176),19,cols)
for m,n in [(roads,'asphalt'),(paint,'markings'),(walk,'paving'),(nature,'headlands')]:m.create(n)
# A wing silhouette and a two-tone tape collectible; both instanced in the city.
bird=Mesh()
for s in [-1,1]:
    bird.poly([(0,0,.2),(0,0,-.12),(s*.46,.22,-.12),(s*.98,.04,.23),(s*.48,.21,.07)],'fffcf3')
bird.create('gull')
tape=Mesh()
box(tape,0,.1,0,1.5,1,.25,'222036')
for s in [-1,1]:
    box(tape,0,.35,s*.134,1.36,.66,.02,'ffac36')
    box(tape,0,.48,s*.15,1.18,.31,.015,'f55236')
    box(tape,0,.53,s*.16,.91,.2,.014,'392f45')
    for x in [-.34,.34]:box(tape,x,.54,s*.17,.18,.18,.015,'fff6d0')
tape.create('tape')
# Translucent checkpoint volume and rubber tracks.
checkpoint=Mesh()
for i in range(48):
    p,q=i*pi/24,(i+1)*pi/24
    checkpoint.poly([(cos(a)*6.4,h,sin(a)*6.4) for a,h in ((p,-1.5),(p,2.6),(q,2.6),(q,-1.5))],'ffffff')
checkpoint.create('checkpoint')
tracks=Mesh()
for side in (1,-1):
    tracks.poly([(.85*side+x,0,z) for x,z in ((-.12,-.55),(-.12,.55),(.12,.55),(.12,-.55))],'ffffff')
tracks.create('tracks')

for name,r in [('sea',2400),('contact',.5)]:
    plane=Mesh()
    plane.poly([(-r,0,-r),(-r,0,r),(r,0,r),(r,0,-r)],'ffffff')
    plane.create(name)
sky=Mesh();box(sky,0,-1,0,2,2,2,'ffffff');sky.create('sky')
# Thin overhead wires along selected blocks.
wire=Mesh()
for i in range(-2,2):
    for j in range(-4,4):
        x=i*B+10.5
        for k in range(8):
            for z0 in [j*B+k*10.5]:
                pt=lambda z:(x,9+(height(x,j*B)*(1-(z-j*B)/B)+height(x,(j+1)*B)*(z-j*B)/B)-1.2*sin((z-j*B)/B*pi),z)
                p,q=pt(z0),pt(z0+10.5)
                wire.poly([p,q,(x,q[1]+.041,q[2]),(x,p[1]+.041,p[2])],'352b34')
wire.create('wires')
bpy.ops.export_scene.gltf(filepath=os.path.join(root,'public/models/landscape.glb'),export_format='GLB',export_yup=True,export_normals=True,export_texcoords=False,export_vertex_color='ACTIVE')
