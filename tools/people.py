"""Bayline character workshop. All geometry is built here in Blender.
blender -b --factory-startup -P tools/people.py [-- player ped6 cyclist]

Each actor uses a small articulated rig. Disconnected meshes have shared
rounded joint volumes and local origins where the animation expects them.
The player, crowd and cyclist use the same silhouette, face and garment
tools. Named parts export smooth normals and baked, open-air vertex colors.
"""
from functools import lru_cache
from pathlib import Path
from math import cos, sin, pi, tau, sqrt, asin, exp, copysign
from random import Random
import sys
import bpy
import bmesh
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1]/'public'/'models'
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
SIDES=(-1,1)
INK='191b24'
BLACK='0c0d10'
CHROME='c5c7c7'
IVORY='f4f0e7'
GOLD='dca351'
BRASS='b97732'
STEEL='737f8c'


@lru_cache(None)
def rgb(hex):
    return tuple(x/255 for x in bytes.fromhex(hex))


def color(c):
    return rgb(c) if isinstance(c,str) else c


def dye(c,f):
    return tuple(max(0,min(1,k*f)) for k in color(c))


def mix(c,d,t):
    return tuple(max(0,min(1,x*(1-t)+y*t)) for x,y in zip(color(c),color(d)))


def gauss(x,r):
    return exp(-(x/r)**2)


def unit(t):
    return max(0,min(1,t))


def arc(n):
    return [tau*i/n for i in range(n)]


def rounded_square(x,e):
    return copysign(abs(x)**e,x)


def smooth(points,n=2):
    """Cardinal spline through a seam, strand, or section table."""
    out=[]
    for a,b,c,d in zip([points[0]]+points,points,points[1:],points[2:]+[points[-1]]):
        for i in range(n):
            t=i/n
            out.append(tuple(w+.5*t*((x-v)+t*(2*v-5*w+4*x-y+t*(3*(w-x)+y-v)))
                             for v,w,x,y in zip(a,b,c,d)))
    return out+[points[-1]]


def section(table,z):
    if z<=table[0][0]:return table[0][1:]
    for a,b in zip(table,table[1:]):
        if z<=b[0]:
            t=(z-a[0])/(b[0]-a[0])
            return tuple(x+(y-x)*t for x,y in zip(a[1:],b[1:]))
    return table[-1][1:]


def start(name):
    global parts,rng,hero
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts=[]
    rng=Random(name)
    hero=name=='player'


class Part:
    def __init__(self,name='body',pivot=(0,0,0)):
        self.pivot=V(pivot)
        self.points=[]
        self.faces=[]
        self.colors=[]
        self.surfaces=[]
        self.finish=0
        self.name=name
        self.offset=V()
        parts.append(self)

    def point(self,pt,c):
        index=len(self.points)
        self.points.append(V(pt)+self.offset)
        self.colors.append(color(c))
        self.surfaces.append(self.finish)
        return index

    def panel(self,pts,c,flip=False):
        face=[self.point(p,c) for p in pts]
        self.faces.append(face[::-1] if flip else face)

    def grid(self,rows,loop=True,flip=False,caps=False):
        """Rows of shared point indices, ordered bottom to top, then clockwise."""
        n=len(rows[0])
        for lower,upper in zip(rows,rows[1:]):
            for j in range(0 if loop else 1,n):
                face=(lower[j-1],upper[j-1],upper[j],lower[j])
                self.faces.append(face[::-1] if flip else face)
        if caps:
            for edge in (rows[0],rows[-1][::-1]):
                self.faces.append(edge[::-1] if flip else edge)

    def loft(self,c,table,n=16,warp=None,shade=None,e=1,caps=True):
        """Variable elliptical sections, with optional local surface displacement."""
        rows=[]
        for k,(z,x,y,w,d) in enumerate(table):
            row=[]
            for a in arc(n):
                u,v=rounded_square(sin(a),e),rounded_square(cos(a),e)
                pt=V((x+w*u,y+d*v,z))
                if warp:pt=warp(pt,z,a,k)
                row.append(self.point(pt,shade(c,z,a,k) if shade else c))
            rows.append(row)
        self.grid(rows,caps=caps)

    def path(self,c,pts,r,n=7,curve=1,depth=1,axis=None,caps=True,shade=None):
        """Sweep a tapered elliptical section along a spatial curve."""
        rr=[r]*len(pts) if isinstance(r,(int,float)) else r
        table=[(*p,w) for p,w in zip(pts,rr)]
        if curve>1:table=smooth(table,curve)
        centers=[V(row[:3]) for row in table]
        rows=[]
        u=axis
        for k,(p,(_,_,_,radius)) in enumerate(zip(centers,table)):
            tangent=(centers[min(len(table)-1,k+1)]-centers[max(0,k-1)]).normalized()
            if u is None or abs(u.dot(tangent))>.985:
                u=Z if abs(tangent.z)<.97 else X
            v=tangent.cross(u).normalized()
            u=v.cross(tangent).normalized()
            rows.append([self.point(p+(u*sin(a)+v*cos(a)*depth)*max(.0001,radius),
                                    shade(c,k/(len(table)-1),a) if shade else c) for a in arc(n)])
        self.grid(rows,caps=caps)

    def oval(self,c,center,w,d,h,n=9,m=5,lean=0):
        x,y,z=center
        table=[]
        for i in range(m+1):
            a=pi*(i/m-.5)*.975
            table.append((z+h*sin(a),x+lean*sin(a),y,w*cos(a),d*cos(a)))
        self.loft(c,table,n)

    def patch(self,c,pts,widths,normal):
        rows=[]
        for i,pt in enumerate(pts):
            t=V(pts[min(len(pts)-1,i+1)])-V(pts[max(0,i-1)])
            u=V(normal).cross(t).normalized()*widths[i]*.5
            rows.append([self.point(V(pt)-u,c),self.point(V(pt)+u,c)])
        self.grid(rows,loop=False)


@lru_cache(None)
def textile_pixels():
    """Neutral, repeatable fabric/skin atlas. Baked once for the whole cast."""
    rand=Random(223454)
    pixels=[]
    for y in range(256):
        for x in range(256):
            grain=rand.uniform(-1,1)
            if y<128 and x<128: # Cotton twill
                value=.855+.061*sin(x*pi*.5+y*.79)+.047*cos(y*pi*.5)+.109*grain
            elif y<128: # Stone-washed denim
                k=sin((x-y)*pi*.5)
                value=.805+grain*.104+k*.092+.021*sin(y*.394)+.03*cos(.12*x+.29*y)
            elif x<128: # Skin
                value=.946+.05*grain+.016*cos(.28*x-.37*y)
            else: # Combed hair
                value=.798+.094*sin(1.67*x+4*sin(y*.039))+.155*grain
            f=round(min(1,max(.33,value))*73)/73
            pixels.extend((f,f,f,1.))
    return pixels


def unwrap(mesh,part):
    # Box-project short patches in metres. Snap each face's offset to a
    # repeating section, preserving unbroken UVs across adjacent polygons.
    uv=mesh.uv_layers.new(name='Tailoring')
    for face in mesh.polygons:
        normal=face.normal
        axes=(1,2) if abs(normal.x)>.66 else (0,1) if abs(normal.z)>.75 else (0,2)
        style=part.surfaces[face.vertices[0]]
        scale=(.263,.233,.16,.185)[style]
        tx,ty=style%2,style//2
        a,b=axes
        cx=round(face.center[a]/scale)
        cy=round(face.center[b]/scale)
        for i in face.loop_indices:
            p=mesh.vertices[mesh.loops[i].vertex_index].co
            u=unit(.5+p[a]/scale-cx)
            v=unit(.5+p[b]/scale-cy)
            uv.data[i].uv=(.5*tx+.003+u*.494,.5*ty+.003+v*.494)


def save(name):
    """Bake short-range crevice shading while all joints are in bind pose."""
    points=[]
    faces=[]
    for part in parts:
        offset=len(points)
        points.extend(part.points)
        faces.extend(tuple(i+offset for i in face) for face in part.faces)
    bvh=BVHTree.FromPolygons(points,faces)
    mat=bpy.data.materials.new('Tailoring')
    mat.use_backface_culling=True
    tree=mat.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.71
    attr=tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Color'
    # glTF multiplies mesh color by the exported material texture.
    image=bpy.data.images.new('Bayline weaves',256,256,alpha=False)
    image.pixels.foreach_set(textile_pixels())
    image.pack()
    texture=tree.nodes.new('ShaderNodeTexImage')
    texture.image=image
    mul=tree.nodes.new('ShaderNodeMixRGB')
    mul.blend_type='MULTIPLY'
    mul.inputs[0].default_value=1
    tree.links.new(texture.outputs['Color'],mul.inputs[1])
    tree.links.new(attr.outputs['Color'],mul.inputs[2])
    tree.links.new(mul.outputs[0],shader.inputs['Base Color'])
    samples=18 if hero else 10
    rays=[V((cos(i*2.4)*sqrt(1-(i/samples)**2),sin(i*2.4)*sqrt(1-(i/samples)**2),i/samples))
          for i in range(samples)]
    for part in parts:
        mesh=bpy.data.meshes.new(part.name)
        mesh.from_pydata([p-part.pivot for p in part.points],[],part.faces)
        for polygon in mesh.polygons:polygon.use_smooth=True
        mesh.update()
        assert not mesh.validate(),part.name
        col=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
        for v,entry,pt,c in zip(mesh.vertices,col.data,part.points,part.colors):
            normal=v.normal
            sample=pt+normal*.0028
            ao=0
            for r in rays:
                ray=(normal+r*(1 if r.dot(normal)>0 else -1)).normalized()
                distance=bvh.ray_cast(sample,ray,.105)[3]
                if distance is not None:ao+=1-distance/.105
            factor=(1-.44*ao/samples)*(.96+.04*normal.z)
            entry.color_srgb=(*dye(c,factor),1)
        mesh.color_attributes.active_color_index=0
        unwrap(mesh,part)
        mesh.materials.append(mat)
        obj=bpy.data.objects.new(part.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location=part.pivot
    print('Actor',name,'vertices',len(points),'triangles',sum(len(f)-2 for f in faces))
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',
          export_texcoords=True,export_vertex_color='ACTIVE',export_animations=False,export_yup=True)
    lod(name,mat,attr,shader)


def lod(name,mat,attr,shader):
    """Keep joint origins intact. Drop tiny islands before quadric collapse."""
    mat.node_tree.links.new(attr.outputs['Color'],shader.inputs['Base Color'])
    count=0
    for obj in list(bpy.context.scene.objects):
        mesh=obj.data
        bm=bmesh.new()
        bm.from_mesh(mesh)
        visited=set()
        small=[]
        for vertex in bm.verts:
            if vertex in visited:continue
            stack=[vertex]
            visited.add(vertex)
            component=[]
            while stack:
                v=stack.pop()
                component.append(v)
                for edge in v.link_edges:
                    u=edge.other_vert(v)
                    if u not in visited:
                        visited.add(u)
                        stack.append(u)
            size=max((v.co-vertex.co).length_squared for v in component)
            if size<.038**2 or len(component)<6:small.extend(component)
        if small:bmesh.ops.delete(bm,geom=small,context='VERTS')
        bm.to_mesh(mesh)
        bm.free()
        while mesh.uv_layers:mesh.uv_layers.remove(mesh.uv_layers[0])
        target={'body':815,'frame':1190,'wheel':249,'thigh':155,
                'shoe':119,'arm':121,'leg':135,'forearm':144,'shin':186,'calf':91}
        budget=target.get(obj.name.rstrip('LRF'),130)
        triangles=sum(len(f.vertices)-2 for f in mesh.polygons)
        mod=obj.modifiers.new('Distant silhouette','DECIMATE')
        mod.ratio=min(1,budget/max(1,triangles))
        mod.use_collapse_triangulate=True
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mesh=obj.data
        count+=sum(len(f.vertices)-2 for f in mesh.polygons)
        uv=mesh.uv_layers.new(name='Tailoring')
        for entry in uv.data:entry.uv=(.23,.16)
    print('LOD',name,count,'triangles')
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'-low.glb')),export_format='GLB',
          export_texcoords=True,export_vertex_color='ACTIVE',export_animations=False,export_yup=True)


# The head uses a horizontal section table from chin to crown. Brow ridges,
# cheeks, orbits and the nose share a continuous surface. Eyes and lips follow
# that surface so the geometry still reads in profile.
def portrait(b,id,skin,hair,female=False):
    biker=id=='cyclist'
    b.finish=2
    specs={
        'player':(1.03,.98,.98),'ped1':(.98,.94,.94),'ped2':(1.04,1.02,1.11),
        'ped3':(1.07,1.03,1.1),'ped4':(.97,.93,1.08),'ped5':(1.04,1.12,.94),
        'ped6':(.94,.95,.95),'ped7':(.96,1.02,1.08),'ped8':(.99,.98,1.08),
        'cyclist':(1,1,1)}
    wide,long,nose=specs[id]
    table=[
       (1.519,.111,.013,.014),(1.525,.098,.032,.032),(1.534,.077,.047,.057),
       (1.545,.061,.056,.071),(1.555,.053,.06,.079),(1.566,.047,.063,.087),
       (1.575,.042,.065,.089),(1.584,.04,.066,.091),(1.591,.037,.068,.092),
       (1.597,.034,.07,.094),(1.604,.032,.073,.095),(1.616,.029,.077,.096),
       (1.627,.027,.079,.096),(1.638,.025,.079,.096),(1.647,.024,.08,.099),
       (1.657,.023,.081,.104),(1.666,.021,.082,.107),(1.683,.017,.083,.111),
       (1.703,.014,.083,.109),(1.728,.011,.074,.095),(1.748,.01,.059,.074),
       (1.762,.014,.034,.046),(1.768,.014,.005,.009)]
    table=[(z,y,w*wide*(.91 if female and z<1.583 else 1),d*long) for z,y,w,d in table]
    table=smooth(table,2)
    def shape(x,z):
        a=abs(x)
        cheek=.008*gauss(a-.043,.024)*gauss(z-1.613,.019)
        eye=-.008*gauss(a-.032,.018)*gauss(z-1.639,.013)
        ridge=.004*gauss(a-.028,.024)*gauss(z-1.657,.008)
        bridge=.018*gauss(a,.012)*gauss(z-1.624,.033)
        tip=.016*gauss(a,.014)*gauss(z-1.603,.011)
        sides=.01*gauss(a-.012,.008)*gauss(z-1.598,.008)
        phil=.0024*gauss(a-.004,.003)*gauss(z-1.584,.009)
        return (bridge+tip+sides)*nose*(.86 if female else 1)+eye+ridge+cheek+phil
    def face(x,z,d=0):
        y,w,v=section(table,z)
        return (x,y+v*sqrt(max(0,1-(x/w)**2))+shape(x,z)+d,z)
    n=52 if hero else 36
    rows=[]
    beard=id in ['ped3','ped5']
    for z,y,w,d in table:
        row=[]
        for i in range(n):
            a=(i/n-.5)*tau
            a-=.47*sin(a)
            x=w*sin(a)
            front=cos(a)
            u=abs(x)
            t=skin
            if front>0:
                t=mix(t,'be533e',.22*gauss(u-.046,.018)*gauss(z-1.61,.02))
                t=dye(t,1-.36*gauss(u-.032,.022)*gauss(z-1.64,.015))
                t=dye(t,1-.18*gauss(u,.014)*gauss(z-1.591,.005))
                stubble=unit((1.573+u*.36-z)/.015)
                t=mix(t,hair,stubble*(.8 if beard else 0 if female else .21))
            if z>1.706 or (z>1.678 and front<.24):t=hair
            row.append(b.point((x,y+d*front+shape(x,z)*unit(front*4),z),t))
        rows.append(row)
    b.grid(rows,caps=True)
    eye_color='513324' if id not in ['ped1','ped3','ped6'] else '375350'
    glasses=hero or biker or id=='ped3'
    for s in SIDES:
        ear_x=s*.079*wide
        b.oval(mix(skin,'c26754',.21),(ear_x,.031,1.616),.012,.018,.029,9,5,.003*s)
        b.oval(dye(skin,.73),(ear_x+s*.0094,.035,1.617),.003,.009,.016,8,4)
        if female or hero:
            b.oval(GOLD if female else CHROME,(ear_x+s*.006,.039,1.592),.005,.005,.006,7,4)
        b.oval(dye(skin,.91),face(.013*s,1.599,-.0039),.0067,.0056,.0057,9,5)
        b.oval(dye(skin,.55),face(.0104*s,1.595,.001),.0031,.0016,.0011,7,4)
        if not glasses:
            x=.032*s
            # Almond-shaped white, iris, lid crease, and a tapered brow.
            eye=[]
            for i in range(9):
                a=i/4-1
                xx=x+s*a*.0143
                z=1.637+.0016*a
                h=.0049*sqrt(max(.02,1-a*a))
                eye.append([b.point(face(xx,z+k*h,.003+.0035*(1-a*a)*(1-k*k)),c)
                         for k,c in [(-.79,'aa9384'),(.02,'b9afa1'),(1,'988678')]])
            b.grid(eye,loop=False,flip=s>0)
            b.oval(eye_color,face(x,1.637,.0058),.0058,.0018,.0048,9,4)
            b.oval('17161a',face(x,1.637,.0073),.0031,.0015,.0033,7,4)
            b.oval('ffffee',face(x-.0017,1.639,.0089),.0009,.0005,.001,5,3)
            b.path(mix(skin,hair,.41),[face(x+s*.015*a,1.64+.002*a+.0055*sqrt(max(.01,1-a*a)),.002)
                     for a in (-1,-.65,0,.63,1)],[.0002,.0013,.0014,.0013,.0002],5)
            b.path(dye(hair,.67),[face(x+s*.0143*a,1.637+.0016*a+.0054*sqrt(max(.01,1-a*a)),.004)
                     for a in (-1,-.65,0,.63,1)],[.0004,.001,.0013,.0012,.0005],5)
            b.path(mix(skin,hair,.45),[face(x+s*.014*a,1.635+.0012*a-.003*sqrt(max(0,1-a*a)),.002)
                     for a in (-1,0,1)],[.0001,.0007,.0003],4)
        b.path(dye(hair,.86),[face(s*u,z,.0015) for u,z in
                  [(.011,1.65),(.019,1.654),(.032,1.657),(.044,1.658),(.056,1.653)]],
                [.0007,.0033,.0036,.0026,.0005],6,axis=Z,depth=.73)
    pink=mix(skin,'b33142',.54 if female else .28)
    mouth=[]
    for i in range(13):
        t=i/6-1
        x=t*.026
        z=1.567+.004*t*t
        h=.005*max(.05,1-t*t)
        mouth.append([b.point(face(x,z+dz*h,dy*h),c) for dz,dy,c in [
            (-1.32,.12,dye(pink,.84)),(-.63,1.28,pink),(-.09,.86,dye(pink,.48)),
            (.14,.93,dye(pink,.43)),(.48,1.13,dye(pink,.74)),
            (1.18-.4*gauss(x,.004),.21,pink)]])
    b.grid(mouth,loop=False,flip=True)
    if glasses:
        sunglasses(b,hero)
    if beard or id=='ped8':
        for s in SIDES:
            b.path(dye(hair,.92),[face(s*x,z,.005) for x,z in
                [(.001,1.578),(.009,1.578),(.019,1.575),(.028,1.565)]],
                [.003,.005,.0058,.002],7,curve=2,axis=Z)
    if beard:
        b.loft(hair,[(1.49,0,.101,.024,.025),(1.51,0,.082,.048,.059),
                     (1.536,0,.078,.06,.063),(1.55,0,.094,.043,.046)],14)
    b.finish=3
    haircut(b,id,hair)


def sunglasses(b,hero):
    trim='b59660' if hero else INK
    for s in SIDES:
        def lens(t,k=1):
            x=.036+.031*k*cos(t)
            return V((s*x,.155-.0075*(cos(t)+1)*k,1.634+.022*k*sin(t)+.004*cos(t)))
        n=22 if hero else 14
        ring=[lens(a) for a in arc(n)]
        rim=ring+[ring[0]]
        b.path(trim,rim,.002 if hero else .003,6)
        b.grid([[b.point(lens(a,k)+Y*.003*(1-k),mix('121c23','537087',unit(.44+.61*k*sin(a))))
                 for a in arc(n)] for k in [.006,.54,1]],flip=s>0,caps=True)
        b.path(trim,[(s*.066,.144,1.641),(s*.081,.129,1.64),(s*.088,.046,1.64),
                     (s*.089,.025,1.626)],.0027,6,curve=2)
    b.path(trim,[(-.01,.155,1.643),(0,.166,1.647),(.01,.155,1.643)],.0022,6,curve=2)


def haircut(b,id,hair):
    long=id in ['ped1','ped6']
    hat=id in ['ped5','ped3','cyclist']
    # Scalp shape transitions into short sideburns and a natural asymmetric hairline.
    def scalp(a,t):
        u=cos(a)
        slope=unit((u-.52)*3.4)
        base=1.562+.071*unit(u+.96)+.063*slope+.008*cos(4*a+.8)*slope
        if long:base-=.15*unit(.55-u)
        crown=(1.773 if not hat else 1.741)+(.016 if id=='ped2' else 0)
        z=base+(crown-base)*t
        shrink=sqrt(max(.003,1-unit((z-1.68)/(crown-1.68))**2))
        width=.092 if not long else .103
        if id=='ped2':width=.108
        radius=(.133 if u<0 else .105)+(.011 if long else 0)
        if not long:
            radius*=1-.51*unit((1.655-z)/.12)
            width*=1-.29*unit((1.645-z)/.09)
        else:
            radius*=1-.19*unit((1.645-z)/.18)
        if id=='ped7':width+=.003
        return V((width*sin(a)*shrink,.022+radius*u*shrink,z))
    hair_rows=[]
    n=36 if hero else 24
    for t in (0,.06,.24,.45,.61,.77,.91,.984,1):
        hair_rows.append([b.point(scalp(a,t),dye(hair,.83+.14*sin(a*19)+.18*t)) for a in arc(n)])
    b.grid(hair_rows,caps=True)
    if hero or id=='ped8':
        # Brushed side part with broad sculpted locks and fine sunlit strands.
        n=33 if hero else 16
        for i in range(n):
            t=i/(n-1)
            x=t*.155-.078
            height=sqrt(max(.01,1-(x/.087)**2))
            front=.061+.069*height
            shift=.006-.038*t+.009*sin(7*t)
            variation=.004*cos(t*7)+rng.uniform(-.002,.002)
            points=[(x,front-.005,1.684+.025*height),
                    (x+.006,front+.006,1.695+.039*height+variation),
                    (x+shift,front-.017,1.728+.041*height+variation),
                    (x+shift*.71,.037,1.708+.067*height+variation),
                    (x-.006,-.03,1.699+.057*height),
                    (x*.97,-.057,1.64+.07*height)]
            if not hero:points=[(u,v,z-.006) for u,v,z in points]
            b.path(dye(hair,rng.uniform(.86,1.45)),points,
                   [.002,.008,.011,.012,.009,.002],7 if hero else 5,curve=3 if hero else 2,
                   depth=1.29,axis=X,
                   shade=lambda c,t,a:dye(c,1+.13*sin(2*a)+.23*sin(t*pi)))
            if hero and i%2==0:
                b.path(mix(hair,'94573e',rng.uniform(.1,.35)),
                       [(u,v+.009,z+.012) for u,v,z in points[1:5]],
                       [.0002,.0012,.001,.0002],5,curve=3)
    if long:
        for j in range(28):
            a=1.05+(tau-2.1)*j/27
            points=[]
            for t in (1,.9,.76,.53,.33,.15,0):
                pt=scalp(a+.074*sin(t*6+a),t)
                if t<.51:
                    pt.z-=.08*unit(1-2*t)+(.025 if id=='ped6' else 0)
                    pt.y-=.045*unit(1-2*t)
                points.append(pt)
            c=dye(hair,rng.uniform(.8,1.25))
            b.path(c,points,[.003,.011,.015,.019,.019,.015,.0014],6,curve=2,depth=1.23)
        for s in SIDES:
            b.path(dye(hair,1.13),[(.004,.084,1.754),(.043*s,.125,1.715),
                    (.07*s,.098,1.67),(.083*s,.069,1.595),(.081*s,.082,1.503)],
                    [.008,.021,.018,.016,.001],7,curve=2,depth=.84)
    if id=='ped2':
        for j in range(102):
            a=j*2.4
            t=(j+.5)/(102)
            r=rng.uniform(.011,.023)
            b.oval(dye(hair,rng.uniform(.82,1.37)),scalp(a,t),r,r,r*.84,6,4)
    if id=='ped7':
        b.oval(hair,(0,-.075,1.75),.064,.066,.071,12,7)
        for s in SIDES:
            b.oval(INK,(s*.092,.029,1.628),.026,.046,.049,12,6)
            b.oval('fac24e',(s*.108,.029,1.628),.018,.039,.044,10,5)
        b.path('383542',[(.104*cos(t),.026,1.646+.14*sin(t)) for t in [pi*i/12 for i in range(13)]],
               .012,7,axis=Y,depth=.55)
    if id=='ped4':
        b.path(hair,[(0,-.052,1.716),(0,-.112,1.712),(.008,-.151,1.682),
                     (.016,-.17,1.567),(.035,-.193,1.438),(.062,-.189,1.404)],
               [.036,.033,.047,.041,.019,.002],12,curve=2)
        b.path('55bda9',[(0,-.106,1.713),(0,-.12,1.708)],.036,12)
    if not hat:
        for i in range(65 if hero else 21):
            a=.97+(tau-1.94)*rng.random()
            points=[scalp(a+.084*sin(t*4),t)+V((sin(a),cos(a),0))*.0007
                    for t in (.016,.14,.27,.47,.64,.8,.92)]
            b.path(dye(hair,rng.uniform(1.07,1.48)),points,[.0002,.0014,.003,.0035,.003,.0024,.0004],5,curve=2 if hero else 1)
    if id=='ped3':
        b.loft('cda46a',[(1.681,0,.016,.18,.193),(1.69,0,.016,.18,.193),
                    (1.696,0,.016,.109,.138),(1.708,0,.016,.108,.137),
                    (1.781,0,.006,.096,.113),(1.792,0,.005,.084,.101)],24,
                    warp=lambda p,z,a,k:p+Z*(.013*sin(a*2+.1) if k<2 else .005*cos(a*2)))
        b.loft('6a4335',[(1.698,0,.016,.11,.139),(1.721,0,.014,.107,.136)],24)
    if id=='ped5':
        b.loft('a85937',[(1.672,0,.022,.098,.125),(1.682,0,.022,.1,.126),
            (1.731,0,.022,.094,.117),(1.76,0,.015,.073,.098),(1.783,0,.009,.034,.047),
            (1.785,0,.008,.004,.006)],18)
        b.oval('965035',(0,.145,1.675),.095,.084,.008,18,4)
        b.oval('f4d6a6',(0,.147,1.707),.019,.004,.019,10,5)
    if id=='cyclist':
        b.oval('ebecdf',(0,.009,1.711),.105,.141,.078,18,8)
        b.oval(INK,(0,.008,1.677),.101,.138,.031,16,5)
        for i in range(-2,3):
            x=i*.029
            b.oval('2c394a',(x,.017,1.775-.0023*i*i),.007,.071,.015,8,4)
        for s in SIDES:
            b.path(INK,[(s*.093,.069,1.697),(s*.074,.067,1.587),
                   (s*.041,.089,1.528),(0,.099,1.516)],.005,5)


# Folds radiate from a seam or pressure point. Fade toward the other side of
# the limb, with a dark trough next to the highlighted fold crest.
def ripple(a,z,seams):
    result=0
    for base,angle,slope,size,span,depth in seams:
        u=sin(a-angle)
        d=z-base-u*slope
        strength=gauss(1-cos(a-angle),span)
        result+=strength*depth*(gauss(d,size)-.63*gauss(d+size*1.07,size*.8))
    return result


def fabric(part,c,rows,n,seams=(),e=1,variation=0):
    def fold(z,a):
        return ripple(a,z,seams)+variation*sin(a*6+z*10)*sin(a*3-z*15)
    def warp(p,z,a,k):
        t=fold(z,a)
        p.x+=sin(a)*t
        p.y+=cos(a)*t
        return p
    def color(c,z,a,k):
        t=fold(z,a)
        return dye(c,1+t*8+.037*cos(7*a-3*z)+.029*rng.uniform(-1,1))
    part.loft(c,rows,n,warp,color,e)


def shirt(b,id,skin,jacket,pants,accent,female):
    slender=id=='ped7'
    blazer=id=='ped8'
    width=.157 if female else .187 if id in ['player','ped5'] else .176
    hip=.165 if female else .158
    mid=.122 if female else .151 if not blazer else .148
    length=.943 if id in ['ped1','ped2','ped6','ped8'] else .984
    depth=.105 if female else .117
    d=.118 if female else .128
    b.finish=1
    b.loft(pants,[(.803,0,-.011,.092,.073),(.831,0,-.014,hip-.024,.095),
                 (.865,0,-.012,hip+.01,.112),(.913,0,-.011,hip+.014,.117),(.953,0,-.012,hip+.012,.114),
                 (1.025,0,-.005,mid,.099)],20)
    b.loft('49342e',[(.983,0,-.002,mid+.012,.111),(1.014,0,-.002,mid+.011,.11)],20)
    if hero:b.oval(BRASS,(0,.109,.966),.032,.006,.012,8,4)
    b.finish=0
    body=[
        (length,0,0,hip+.007,depth+.006),(length+.01,0,0,hip+.009,depth+.01),
        (length+.047,0,.001,hip+.008,depth+.01),(1.082,0,.004,mid+.018,depth+.007),
        (1.118,0,.004,mid+.009,depth),
        (1.149,0,.005,mid+.008,depth+.001),
        (1.211,0,.008,mid+.022,depth+.004),
        (1.255,0,.011,width-.024,d-.006),
        (1.302,0,.012,width-.013,d+.006),
        (1.342,0,.014,width-.008,d+.004),
        (1.385,0,.01,width+.001,d-.007),
        (1.419,0,.009,width-.003,d-.019),
        (1.444,0,.007,width-.031,d-.036),
        (1.463,0,.008,.103,.077),
        (1.481,0,.02,.071,.065)]
    body=smooth(body,3 if hero else 2)
    n=40 if hero else 24
    seams=[(1.078,.64,-.05,.014,.6,.012),(1.134,-.7,.08,.019,.5,.01),
           (1.093,2.85,-.082,.018,.55,.011),(1.063,-1.76,.026,.013,.6,.01),
           (1.19,1.93,-.036,.014,.46,.01),(1.102,3.88,.019,.012,.49,.013),
           (1.28,1.46,.082,.023,.26,.011),(1.266,-1.27,-.098,.023,.25,.013),
           (1.395,.94,-.153,.019,.22,.008),(1.417,-1.31,.083,.027,.31,.012)]
    def displacement(z,a):
        if blazer:return .004*cos(a*6+z*3)
        return ripple(a,z,seams)+.0027*sin(a*9+z*8)*sin(a*3+z*4)
    def shape(z,a):
        chest=.011*gauss(z-1.334,.041)*gauss(abs(sin(a))-.35,.31)*unit(cos(a)*4) if female else 0
        return displacement(z,a)+chest
    def warp(p,z,a,k):
        return p+V((sin(a),cos(a),0))*shape(z,a)
    def shade(c,z,a,k):
        s=1+.029*sin(a*9+z*17)+displacement(z,a)*11
        s*=1-.07*gauss(z-length-.018,.012)-.11*gauss(z-1.457,.018)
        if id=='ped2' and abs(z-1.326)<.025:c=accent
        if id=='ped7' and abs(z-1.18)<.013:c=accent
        return dye(c,s)
    b.loft(jacket,body,n,warp,shade)
    def on(x,z,side=1,offset=.003):
        _,y,w,d=section(body,z)
        a=asin(max(-1,min(1,x/w)))
        if side==-1:a=pi-a
        t=shape(z,a)
        return (x,y+side*(sqrt(max(0,1-(x/w)**2))*d+t+offset),z)
    def band(c,x1,x2,z1,z2,side=1,m=3,n=8,offset=.004):
        rows=[]
        for i in range(m+1):
            z=z1+i/m*(z2-z1)
            rows.append([b.point(on(x1+k/n*(x2-x1),z,side,offset),c) for k in range(n+1)])
        b.grid(rows,loop=False,flip=side<0)
    def trace(c,path,w,side=1,depth=.006,m=3):
        b.path(c,[on(x,z,side,depth) for x,z in smooth(path,m)],w,5)
    b.finish=2
    # Neck tendons, a knit collar, a crew neckline.
    b.loft(skin,[(1.427,0,.012,.078,.064),(1.484,0,.019,.061,.061),
                 (1.537,0,.023,.055,.058),(1.591,0,.031,.062,.064)],16)
    b.finish=0
    if hero or id in ['ped1','ped5']:
        for s in SIDES:
            def denim(u,z):
                x=.086+u
                y=-.012-.12*sqrt(max(.05,1-(x/.176)**2))
                y=min(y,-.012-.1*sqrt(max(.05,1-(u/.088)**2)))
                return (s*x,y-.002,z)
            outlines=[]
            for j in range(4):
                outlines.append([b.point(denim(k*.016,.856+j*.029+(.018*abs(k)/3 if j==0 else 0)),
                           dye(pants,.91)) for k in range(-3,4)])
            b.grid(outlines,loop=False,flip=s>0)
            b.path('a37653',[denim(u,z) for u,z in
               [(-.046,.938),(-.046,.875),(-.021,.864),(0,.858),(.023,.867),(.046,.875),(.046,.939)]],.0011,4)
    collar=dye(jacket,.65) if not hero else '152738'
    b.loft(collar,[(1.451,0,.01,.11,.089),(1.468,0,.012,.098,.084),
                   (1.48,0,.016,.083,.073),(1.484,0,.018,.065,.065)],22)
    if hero:
        b.loft('1b2a3d',[(1.466,0,.012,.098,.088),(1.487,0,.016,.091,.084),
                          (1.503,0,.019,.086,.075),(1.506,0,.019,.076,.07)],32)
        b.loft(accent,[(1.49,0,.016,.091,.083),(1.494,0,.016,.09,.082)],32)
    if hero or id in ['ped1','ped2','ped6']:
        b.loft(collar,[(length-.006,0,0,hip+.01,depth+.01),(length+.003,0,0,hip+.013,depth+.013),
                 (length+.039,0,.001,hip+.014,depth+.014),(length+.044,0,.001,hip+.011,depth+.013)],26)
        if hero:
            b.loft(accent,[(.988,0,0,hip+.014,depth+.014),(.997,0,0,hip+.015,depth+.015)],32)
        if hero or id=='ped6':
            # Ribbed hem knit.
            for a in arc(63 if hero else 34):
                x,y=sin(a)*(hip+.0135),cos(a)*(depth+.014)
                b.path(dye(collar,1.39),[(x,y,length+.019),(x,y,length+.037)],.00086,4,caps=False)
    if hero or blazer or id in ['ped1','ped5']:
        # T-shirt insert and seam-following zipper or blazer lapel.
        rows=[]
        low=1.288 if not blazer else 1.188
        for i in range(14):
            t=i/13
            z=low+t*(1.455-low)
            w=.003+.067*t
            rows.append([b.point(on((k/4-1)*w,z,1,.007),IVORY) for k in range(9)])
        b.grid(rows,loop=False)
        for s in SIDES:
            dark='19293b' if hero else dye(jacket,.75)
            trace(dark,[(s*.002,low),(s*.054,1.401),(s*.077,1.454)],.008,1,.012,5)
            trace(accent if hero else dye(jacket,1.16),[(s*.004,low),(s*.058,1.406),(s*.08,1.45)],
                  .002,1,.019,5)
            trace(dark,[(s*.106,1.11),(s*.139,1.184)],.007,1,.005)
            trace(dye(jacket,1.3),[(s*.102,1.107),(s*.134,1.179)],.002,1,.011)
            if not blazer:
                trace(dark,[(s*.008,length+.021),(s*.007,1.167),(s*.004,low)],.006,1,.007,8)
        if not blazer:
            trace(CHROME,[(0,length+.016),(0,1.192),(0,low)],.0029,1,.011,9)
            b.oval(BRASS,on(.002,low-.012,1,.018),.007,.006,.014,8,4)
        else:
            trace(accent,[(0,1.432),(0,1.31),(0,1.223)],.018,1,.013,4)
            for k in range(3):b.oval(INK,on(0,1.197-k*.052,1,.008),.009,.005,.009,7,4)
    if hero:
        # A quilted wing motif embroidered onto a leather back panel.
        for s in SIDES:
            trace('182635',[(s*.07,1.458),(s*.138,1.397),(s*.155,1.348)],.003,-1)
            trace('466080',[(s*.074,1.458),(s*.142,1.397),(s*.159,1.348)],.0011,-1)
            for j in range(3):
                a=.158-.021*j
                h=1.364-.029*j
                rows=[]
                for k in range(4):
                    row=[]
                    for i in range(12):
                        t=i/11
                        x=s*(.052+t*(a-.052))
                        z=h+.026*t*t-.023+k*.0064-.007*t*k/3
                        c='f6dbad' if j==0 else accent
                        row.append(b.point(on(x,z,-1,.006),dye(c,.75 if k==0 else 1.05)))
                    rows.append(row)
                b.grid(rows,loop=False,flip=s>0)
        # Split-color raised lightning flash, progressively following the spine.
        top=[(1.29,-.047,.008),(1.296,-.047,.009),(1.316,-.033,.013),
             (1.344,-.014,.022),(1.369,.005,.03),(1.392,.018,.035),(1.419,.039,.04)]
        lower=[(1.191,-.041,-.04),(1.22,-.034,-.019),(1.258,-.019,.011),
               (1.287,-.012,.032),(1.303,-.009,.045),(1.312,-.006,.049)]
        for i,panel in enumerate([top,lower]):
            rows=[]
            for z,a,d in panel:
                rows.append([b.point(on(a+(d-a)*k/5,z,-1,.007+.002*i),
                       mix(accent,'ec5131',unit((1.354-z)*6))) for k in range(6)])
            b.grid(rows,loop=False,flip=True)
    if id=='ped3':
        for i in range(6):b.oval(IVORY,on(0,1.145+.055*i),.005,.004,.006,7,4)
        # Printed hibiscus pattern.
        for j in range(48):
            x=rng.uniform(-.143,.143)
            z=rng.uniform(1.057,1.41)
            for a in arc(5):
                b.panel([on(x+.011*k*cos(a+t),z+.011*k*sin(a+t),1,.005)
                         for k,t in [(0,0),(1,.4),(.86,-.4)]],dye(accent,.9))
    if id=='ped6':
        # Tonal argyle yarn.
        for i in [-1,0,1]:
            for j in range(3):
                rows=[]
                for k in range(7):
                    w=.043*(1-abs(k/3-1))+.0003
                    z=1.117+.098*j+.015*k
                    rows.append([b.point(on(i*.087+w*(u/2-1),z,1,.005),dye(jacket,.72 if j%2 else 1.18))
                                 for u in range(5)])
                b.grid(rows,loop=False)
    if id=='ped7':
        band('f4ecda',-.073,.073,1.222,1.328,-1)
        for x in (-.039,0,.039):band(INK,x-.008,x+.007,1.242,1.302,-1,m=2,n=2,offset=.007)
    if id in ['ped1','ped3']:
        for side in SIDES:
            trace('6c422f',[(-.102,1.444),(-.043,1.353),(.089,1.169),(.151,1.064)],.014,side,.011,6)
        b.loft('895035',[(.89,.161,-.062,.042,.099),(.904,.161,-.062,.055,.111),
                (1.051,.161,-.062,.056,.113),(1.085,.161,-.062,.042,.1)],14,e=.47)
        b.loft('6f3e2f',[(.975,.161,-.062,.057,.114),(1.05,.161,-.062,.058,.114),
               (1.078,.161,-.062,.05,.111)],14,e=.48)
        b.oval(BRASS,(.218,-.059,.981),.005,.016,.021,7,4)
    if id=='ped5':
        pack(b)
    return width


def pack(b):
    canvas='425466'
    trim='22323c'
    b.loft(canvas,[(1.027,0,-.17,.119,.064),(1.048,0,-.181,.153,.083),
                (1.256,0,-.19,.161,.092),(1.346,0,-.178,.156,.083),
                (1.391,0,-.168,.126,.064),(1.418,0,-.167,.089,.046)],16,e=.55)
    b.loft('936548',[(1.025,0,-.168,.121,.067),(1.043,0,-.181,.154,.085),
                    (1.098,0,-.189,.158,.084)],16,e=.56)
    b.loft(dye(canvas,1.16),[(1.097,0,-.259,.091,.027),
                  (1.114,0,-.262,.119,.036),(1.221,0,-.265,.121,.034),
                  (1.247,0,-.264,.103,.024)],14,e=.52)
    b.oval('b38859',(0,-.269,1.302),.022,.008,.024,9,5)
    for s in SIDES:
        b.path(trim,[(s*.101,-.179,1.353),(s*.111,-.039,1.456),(s*.14,.061,1.424),
                 (s*.151,.106,1.328),(s*.178,.059,1.236),(s*.157,-.123,1.118)],.026,
                 8,curve=3,depth=.32,axis=X)
        b.path('948375',[(s*.111,-.281,1.161),(s*.109,-.294,1.216),
                    (s*.083,-.296,1.229),(0,-.297,1.229)],.003,5,curve=2)


def hand(b,x,y,z,s,skin,glove=False):
    b.finish=2
    # Thenar pad, thumb and four articulated fingers, bent around the palm.
    c='392b2c' if glove else skin
    b.loft(c,[(z-.099,x+s*.004,y+.005,.018,.034),
              (z-.076,x+s*.003,y+.004,.022,.045),
              (z-.044,x,y,.023,.043),(z-.013,x,y,.021,.034),
              (z+.016,x,y,.024,.034)],10)
    b.path(c,[(x,y+.032,z-.039),(x-s*.011,y+.046,z-.057),
         (x-s*.022,y+.051,z-.076)], [.016,.014,.012],8)
    b.path(skin,[(x-s*.02,y+.05,z-.071),(x-s*.028,y+.05,z-.091),
         (x-s*.029,y+.048,z-.096)], [.012,.01,.004],7)
    for j,(length,r) in enumerate(((.071,.0104),(.078,.0104),(.072,.0096),(.057,.0083))):
        xx=x+s*.006
        yy=y+.033-.019*j
        zz=z-.079-.0015*j
        bend=1 if not glove else 1.28
        b.path(skin,[(xx,yy,zz),(xx+.002*s,yy+.001,zz-.015),
                (xx-.004*s,yy-.002,zz-length*.52),
                (xx-.019*s*bend,yy-.003,zz-length*.86),
                (xx-.028*s*bend,yy-.003,zz-length),
                (xx-.031*s*bend,yy-.003,zz-length-.001)],
                [r*.91,r*1.02,r,r*.86,r*.71,r*.28],7 if hero else 5)
        if glove:
            b.path(c,[(xx,yy,zz+.008),(xx+.002*s,yy+.001,zz-.023)],r*1.12,7)
    if glove:
        for j in range(4):
            b.oval(INK,(x+s*.023,y-.026+.018*j,z-.062),.003,.004,.005,6,3)


def watch(b,x,y,z,s):
    b.loft('30292b',[(z-.018,x,y,.037,.046),(z+.018,x,y,.037,.046)],12)
    for d,r,c in [(.035,.026,BRASS),(.039,.023,CHROME),(.04,.02,'16222d')]:
        b.path(c,[(x+s*(d-.006),y,z),(x+s*d,y,z)],r,16)
    b.path(GOLD,[(x+s*.042,y-.012,z+.004),(x+s*.042,y,z),
                        (x+s*.042,y+.004,z+.016)],.0016,4)


def sleeves(id,width,skin,jacket,accent,female,s,suffix):
    long=hero or id in ['ped1','ped6','ped8']
    shoulder=(width+.012)*s
    elbow=shoulder+.042*s
    wrist=elbow-.011*s
    arm=Part('arm'+suffix,(shoulder,.002,1.384))
    fore=Part('forearm'+suffix,(elbow,-.027,1.127))
    r=.049 if female else .058
    end=1.104 if long else 1.207
    rows=[(end,elbow,-.027,r*.88,r*1.01),(end+.014,elbow,-.027,r*.98,r*1.12),
          (end+.036,elbow,-.026,r*.98,r*1.1),
          (1.284,shoulder+.026*s,-.01,r*1.02,r*1.1),
          (1.336,shoulder+.014*s,-.001,r*1.05,r*1.19),
          (1.376,shoulder,.002,r*1.08,r*1.22),
          (1.402,shoulder-.013*s,.004,r*.99,r*1.11),
          (1.424,shoulder-.028*s,.009,r*.87,r*.88),
          (1.435,shoulder-.045*s,.011,r*.51,r*.58)]
    if long:rows[3:3]=[(1.184,elbow,-.02,r*.95,r*1.07),(1.235,elbow-.004*s,-.018,r*1.04,r*1.15)]
    sleeve_color=accent if id=='ped2' else jacket
    wrinkles=[(end+.031,.79*s,.026,.011,.91,.008),(1.364,-.33*s,-.061,.013,.41,.01),
              (1.156,1.57*s,.036,.014,.65,.008),(1.186,2.44*s,-.033,.012,.5,.008),
              (1.258,.28*s,-.065,.016,.42,.006)]
    fabric(arm,sleeve_color,smooth(rows,3 if hero else 2),20 if hero else 12,wrinkles,variation=.0018)
    if hero:
        for z in (1.279,1.316):
            ring=[]
            for h in (z,z+.002,z+.018,z+.02):
                x,y,w,d=section(rows,h)
                ring.append((h,x,y,w+.0068,d+.0068))
            arm.loft(accent,ring,24,warp=lambda p,z,a,k:p+V((sin(a),cos(a),0))*ripple(a,z,wrinkles))
        if s<0:
            arm.oval('182331',(elbow-.052,-.021,1.225),.014,.046,.055,12,6)
            arm.path(BRASS,[(elbow-.066,-.057,1.243),(elbow-.066,.006,1.245)],.002,5)
    if not long:
        arm.finish=2
        arm.loft(skin,[(1.103,elbow,-.023,r*.65,r*.74),
                       (1.118,elbow,-.024,r*.79,r*.81),
                       (1.146,elbow,-.022,r*.82,r*.87),
                       (1.213,elbow-.004*s,-.027,r*.76,r*.87),
                       (1.232,elbow-.004*s,-.026,r*.78,r*.86)],11)
    fore.finish=2
    fore.loft(skin,[(.854,wrist,.032,.018,.026),(.873,wrist,.032,.023,.032),
                (.904,wrist,.024,.029,.037),(.953,wrist,.011,.032,.038),
                (1.029,elbow,-.011,r*.72,r*.79),(1.069,elbow,-.018,r*.81,r*.91),
                (1.115,elbow,-.024,r*.81,r*.83),(1.149,elbow,-.024,r*.61,r*.72)],12)
    if long:
        fore.finish=0
        seam_color='142337' if hero else dye(jacket,.72)
        fore_rows=[(.918,wrist,.02,r*.68,r*.82),(.937,wrist,.019,r*.76,r*.86),
                   (.966,wrist,.013,r*.89,r*1.02),(.998,elbow-.003*s,.004,r*.87,r*.99),
                   (1.056,elbow,-.016,r*.94,r*1.05),(1.113,elbow,-.024,r*.94,r*1.1),
                   (1.144,elbow,-.027,r*.92,r*1.05),(1.164,elbow,-.027,r*.72,r*.83)]
        fabric(fore,jacket,smooth(fore_rows,3 if hero else 2),17 if hero else 12,
               [(.983,1.92*s,-.035,.012,.73,.009),(1.019,.9*s,.028,.012,.72,.008),
                (1.091,.01,.02,.012,.79,.008),(1.128,-.05,-.013,.009,.66,.008)],variation=.0017)
        fore.loft(seam_color,[(.902,wrist,.023,r*.67,r*.79),
           (.912,wrist,.022,r*.72,r*.81),(.949,wrist,.018,r*.81,r*.95)],14)
        if hero:
            fore.loft(accent,[(.92,wrist,.021,r*.754,r*.89),(.929,wrist,.019,r*.79,r*.91)],16)
    if s==-1 and (hero or id in ['ped4','ped8']):watch(fore,wrist,.031,.888,s)
    hand(fore,wrist,.032,.88,s,skin,hero)
    if s>0 and id=='ped8':
        for j in SIDES:
            fore.path('4e3428',[(wrist,.03,.775),(wrist,.03+j*.053,.759),
                 (wrist,.03+j*.059,.696)],.012,7,curve=2)
        fore.loft('58392b',[(.448,wrist,.032,.048,.193),(.461,wrist,.032,.053,.208),
                  (.696,wrist,.032,.053,.209),(.713,wrist,.032,.048,.198)],14,e=.31)
        for j in SIDES:
            fore.oval(BRASS,(wrist+.051,.032+j*.128,.639),.006,.026,.018,7,4)


def footwear(leg,x,s,c,id):
    leg.finish=0
    shoe=id=='ped8'
    sole='302829' if shoe else 'e8e4d8'
    n=24 if hero else 15
    def foot_shape(p,z,a,k):
        # Heel is narrower than the ball of the foot. Toe turns out slightly.
        p.x=x+(p.x-x)*(.89+.14*cos(a)+.11*sin(a)**2)+s*.086*p.y
        arch=gauss(p.y-.007,.034)
        p.z+=.009*arch*unit((.055-z)/.034)+.014*unit((p.y-.126)/.05)**2
        return p
    leg.loft(sole,[(.002,x,.042,.056,.128),(.01,x,.042,.059,.134),
            (.031,x,.042,.061,.135),(.038,x,.04,.059,.133)],n,foot_shape,e=.74)
    leg.loft(c,[(.034,x,.04,.058,.132),(.05,x,.04,.059,.132),
               (.071,x,.033,.057,.123),(.087,x,.016,.053,.101),
               (.106,x,-.007,.052,.076),(.126,x,-.02,.049,.06),
               (.132,x,-.022,.046,.051)],n,foot_shape,e=.81)
    if not shoe:
        accent='b33427' if hero else dye(c,.62)
        leg.path(accent,[(x+s*.047,-.051,.062),(x+s*.057,-.019,.07),
              (x+s*.063,.037,.051),(x+s*.061,.069,.059)],
               [.005,.009,.01,.001],6,axis=Z,curve=2)
        leg.loft(accent,[(.076,x,-.075,.038,.013),(.089,x,-.075,.041,.015),
                          (.1,x,-.074,.039,.014)],10,e=.61)
        leg.oval(INK,(x,-.015,.126),.047,.053,.014,10,4)
        if hero:
            leg.path('5a606d',[(x+s*.054,-.061,.093),(x+s*.057,-.019,.098),
                  (x+s*.059,.044,.067)],.002,5,curve=3)
            leg.path('b03e27',[(x-.018,.062,.105),(x,.061,.108),(x+.018,.062,.105)],.006,6)
            leg.path(INK,[(x-.031,-.083,.109),(x,-.085,.11),(x+.031,-.083,.109)],.003,5)
            for i in range(7):
                leg.path(INK,[(x-.048,-.062+i*.029,.009),(x+.051,-.062+i*.029,.009)],.005,4)
    for j in range(5 if hero else 3):
        y=.048+j*.012
        z=.117-j*.0064
        leg.path('2c2220' if shoe else IVORY,[(x-.028,y,z-.006),(x,y+.003,z),
                  (x+.03,y+.006,z-.006)],.0024,5)


def legs(id,s,suffix,skin,pants,shoes,female):
    shorts=id in ['ped3','ped4','ped7']
    x=s*(.087 if female else .091)
    k=x*1.08
    f=x*1.12
    thigh=Part('leg'+suffix,(x,0,.902))
    thigh.finish=1
    shin=Part('shin'+suffix,(k,.031,.491))
    shin.finish=1
    w=.082 if female else .087
    knee=.064 if female else .07
    rows=[(.458,k,.03,knee*.75,knee*.92),(.47,k,.03,knee*.92,knee*1.02),
          (.488,k,.03,knee,knee*1.12),(.513,k,.028,knee*1.04,knee*1.06),
          (.564,k,.021,knee*1.05,knee*1.14),(.609,x,.015,w*.86,w*.97),
          (.648,x,.006,w*.89,w*1.03),(.713,x,.003,w*.94,w*1.1),
          (.77,x,-.006,w,w*1.15),(.834,x,-.01,w*1.02,w*1.19),
          (.885,x,-.012,w*.97,w*1.19),(.917,x,-.011,w*.81,w*1.08),(.935,x,-.01,w*.66,w*.92)]
    if shorts:
        thigh.finish=2
        thigh.loft(skin,[(z,u,v,a*.88,d*.89) for z,u,v,a,d in rows[:8]],12)
        thigh.finish=1
        rows=rows[6:]
        rows.insert(0,(.639,x,.007,w*.943,w*1.11))
    fabric(thigh,pants,smooth(rows,3 if hero else 2),22 if hero else 13,
           [(.751,-s*.63,.095,.024,.42,.006),(.819,.13,-.076,.014,.32,.007),
            (.562,2.96,.033,.012,.71,.01),(.517,-1.38,.026,.013,.56,.007)],variation=.0024)
    if not shorts:
        seam=dye(pants,.76)
        thigh.path(seam,[(u+a*s,v,z) for z,u,v,a,d in rows],.0028,5)
    calf=[(.102,f,-.018,.038,.041),(.168,f,-.02,.037,.044),
          (.242,f,-.02,.041,.05),(.302,k,-.016,.05,.063),(.373,k,-.006,.059,.071),
          (.428,k,.015,.056,.067),(.467,k,.028,.053,.065),
          (.49,k,.029,.057,.067),(.516,k,.029,.047,.05)]
    if shorts:
        shin.finish=2
        shin.loft(skin,calf,12)
        shin.loft(IVORY,[(.102,f,-.018,.043,.05),(.139,f,-.018,.046,.05),
                  (.196,f,-.021,.04,.048),(.219,f,-.02,.044,.05)],12)
        shin.loft(pants,[(.196,f,-.021,.043,.049),(.205,f,-.021,.044,.049)],12)
    else:
        rows=[(.126,f,-.018,.057,.065),(.146,f,-.018,.06,.067),
           (.176,f,-.017,.062,.066),(.223,f,-.014,.059,.064),
           (.271,f,-.017,.063,.072),(.331,k,-.011,.069,.077),
           (.378,k,-.003,.069,.077),(.434,k,.013,.066,.073),
           (.473,k,.025,.066,.074),(.492,k,.029,.069,.08),(.519,k,.029,.054,.071)]
        fabric(shin,pants,smooth(rows,3 if hero else 2),18 if hero else 12,
           [(.166,.26,.033,.009,.73,.009),(.198,1.26,-.023,.011,.96,.009),
            (.232,3.56,.027,.013,.61,.008),(.45,2.9,-.021,.012,.8,.008),
            (.428,-.74,.026,.01,.63,.009),(.374,.46,-.039,.017,.6,.006)],variation=.0018)
        shin.path(dye(pants,.76),[(u+a*s,v,z) for z,u,v,a,d in rows],.002,5)
        if hero or female:
            shin.loft(dye(pants,1.31),[(.115,f,-.019,.058,.068),(.123,f,-.019,.062,.072),
                      (.156,f,-.018,.062,.07)],14)
    footwear(shin,f,s,shoes,id)


def person(id,skin,hair,jacket,pants,accent,shoes):
    start(id)
    female=id in ['ped1','ped4','ped6','ped7']
    body=Part()
    width=shirt(body,id,skin,jacket,pants,accent,female)
    portrait(body,id,skin,hair,female)
    for s,suffix in [(-1,'L'),(1,'R')]:
        sleeves(id,width,skin,jacket,accent,female,s,suffix)
        legs(id,s,suffix,skin,pants,shoes,female)
    save(id)


cast=[
    ('player','c88053','30201c','2a425d','364d65','e6a642','e7dfcc'),
    ('ped1','efb38c','8c402b','cd7b2d','2c4352','ffeabd','9a4f33'),
    ('ped2','814734','261b1b','37785f','6e5749','e3d9bb','514c40'),
    ('ped3','d39570','796c5e','a64938','bc986f','fae0a6','7e4630'),
    ('ped4','995939','2e1d22','ca513f','353443','9ed2ad','5798b7'),
    ('ped5','d39869','472e23','4a8394','253345','dee7e6','bb7958'),
    ('ped6','ebbb92','291f26','a54255','49485a','e0aa67','c4807e'),
    ('ped7','ad6848','281e20','65518d','3b3551','f1c34e','d6d56a'),
    ('ped8','7c5140','4d4140','67717a','4a5562','972832','473535')]
for actor in cast:
    if not ARGS or actor[0] in ARGS:person(*actor)


def bike_wheels(b):
    rust='ab3a25'
    metal='a6b3b9'
    for s,name in [(-1,'wheelR'),(1,'wheelF')]:
        hub=V((0,s*.532,.337))
        wheel=Part(name,hub)
        def ring(r,x,d,c,n=40,m=7):
            rows=[]
            for t in arc(n)+[0]:
                direction=Y*cos(t)+Z*sin(t)
                rows.append([wheel.point(hub+direction*(r+d*sin(a))+X*(x+d*cos(a)),c) for a in arc(m)])
            wheel.grid(rows,flip=True)
        ring(.319,0,.018,'1d2027')
        ring(.297,0,.013,metal,36,5)
        wheel.path(STEEL,[hub-X*.053,hub+X*.053],.022,12)
        for side in SIDES:
            ring(.314,.016*side,.0025,'bc936b',36,4)
            wheel.path(INK,[hub+X*(.029*side),hub+X*(.041*side)],.037,12)
            for a in arc(12):
                j=a+side*pi/24
                wheel.path(STEEL,[hub+X*(.034*side)+Y*(.03*cos(j-.6))+Z*(.03*sin(j-.6)),
                           hub+Y*(.293*cos(j))+Z*(.293*sin(j))],.0014,3,caps=False)
            start=hub+X*(.05*side)
            b.path(rust,[start,(.046*side,.414 if s>0 else -.125,.765)],.014,7)
            if s<0:
                b.path(rust,[start,(.039*side,0,.341)],.013,7)
        for a in (pi*3/8,pi*11/8):
            wheel.oval('e59b3f',hub+Y*(.22*cos(a))+Z*(.22*sin(a)),.009,.028,.015,7,4)
    # Chain, sprockets, bars, braided brake cables and bottle.
    b.path(STEEL,[(-.08,0,.341),(.08,0,.341)],.049,12)
    b.path(INK,[(.059,0,.341),(.07,0,.341)],.091,24)
    b.path(STEEL,[(.068,0,.341),(.072,0,.341)],.086,24)
    for i in range(8):
        a=i*pi/4
        b.path(INK,[(.071,.058*cos(a),.341+.058*sin(a)),
                    (.074,.058*cos(a),.341+.058*sin(a))],.019,7)
    for side in SIDES:
        b.path('353334',[(.051,-.532,.337+side*.032),(.063,0,.341+side*.09)],.006,5)
    for p,q,r in [((0,0,.341),(0,-.161,.903),.02),
                  ((0,0,.341),(0,.416,.728),.024),
                  ((0,-.115,.762),(0,.397,.79),.021)]:
        b.path(rust,[p,q],r,9)
    b.path(INK,[(0,.416,.728),(0,.377,.915)],.024,9)
    b.path(rust,[(-.05,.414,.759),(.05,.414,.759)],.021,8)
    b.path(INK,[(0,.38,.876),(0,.423,.876)],.018,8)
    b.path(metal,[(0,.377,.915),(0,.403,.954)],.018,8)
    b.path(INK,[(-.241,.358,.964),(-.146,.381,.956),(0,.403,.954),
                          (.146,.381,.956),(.241,.358,.964)],.015,8,curve=2)
    for s in SIDES:
        b.path(INK,[(.124*s,.39,.954),(.129*s,.489,.91),(.044*s,.502,.781),
                     (.029*s,.391,.739)],.0029,5,curve=3)
        b.path('5d4439',[(.15*s,.38,.958),(.242*s,.357,.965)],.02,9)
        b.path(metal,[(.151*s,.382,.964),(.168*s,.417,.962),(.214*s,.415,.962)],.005,6)
    b.oval(INK,(0,-.154,.91),.099,.139,.035,12,5)
    b.oval('cf4733',(0,-.217,.834),.036,.023,.022,9,4)
    b.path('ebe3ce',[(0,.419,.874),(0,.457,.874)],.038,10)
    b.path('e7ece2',[(0,-.014,.444),(0,-.057,.618)],.034,10)
    b.path(rust,[(0,-.057,.616),(0,-.062,.634)],.017,10)


def cyclist():
    start('cyclist')
    b=Part('frame')
    bike_wheels(b)
    skin,shorts,jersey='b37350','243752','dda741'
    # Rotate the torso into the saddle. Neck and head stay upright.
    pivot=V((0,0,.902))
    position=V((0,-.132,.981))
    begin=len(b.points)
    shirt(b,'cyclist',skin,jersey,shorts,IVORY,False)
    pack(b)
    angle=.663
    for i in range(begin,len(b.points)):
        p=b.points[i]-pivot
        b.points[i]=position+V((p.x,p.y*cos(angle)+p.z*sin(angle),p.z*cos(angle)-p.y*sin(angle)))
    neck=position+V((0,.03*cos(angle)+.625*sin(angle),.625*cos(angle)-.03*sin(angle)))
    b.finish=2
    b.path(skin,[neck+V((0,-.033,-.029)),neck+V((0,.04,.064))],.063,12)
    b.offset=neck+V((0,.018,.049))-V((0,.032,1.55))
    portrait(b,'cyclist',skin,'37261c')
    b.offset=V()
    for s,suffix in [(-1,'L'),(1,'R')]:
        x=.205*s
        b.finish=0
        b.path(jersey,[(s*.161,.143,1.378),(s*.192,.162,1.365),(x,.177,1.342),
                        (x,.192,1.281),(x,.203,1.237)],
                        [.039,.066,.068,.064,.057],12,curve=2)
        b.path(IVORY,[(x,.2,1.254),(x,.203,1.235)],.062,12)
        b.finish=2
        b.path(skin,[(x,.201,1.246),(x,.211,1.162),
                (x,.232,1.126),(x,.292,1.066),(x,.349,.997)],
                [.046,.043,.046,.039,.026],11,curve=2)
        b.oval(INK,(x,.361,.974),.045,.037,.036,10,5)
        for j in range(4):
            u=x-.028+j*.018
            b.path(skin,[(u,.386,.987),(u,.398,.96),(u,.387,.943),(u,.366,.948)],
                   [.011,.011,.009,.006],6,curve=2)
        x=.105*s
        thigh=Part('thigh'+suffix,(x,-.132,.981))
        thigh.loft(shorts,smooth([(.689,x,-.132,.076,.086),(.709,x,-.132,.078,.088),
                   (.78,x,-.132,.081,.092),(.907,x,-.137,.09,.104),
                   (.966,x,-.14,.088,.111),(1.015,x,-.141,.072,.091)],2),12)
        thigh.finish=2
        thigh.loft(skin,[(.516,x,-.132,.043,.046),(.55,x,-.132,.06,.062),
                   (.634,x,-.132,.065,.075),(.72,x,-.132,.072,.084)],12)
        knee=Part('calf'+suffix,(x,-.132,.55))
        knee.finish=2
        knee.loft(skin,smooth([(.179,x,-.132,.036,.039),(.234,x,-.136,.037,.044),
                  (.35,x,-.147,.048,.062),(.425,x,-.144,.058,.069),
                  (.495,x,-.132,.05,.064),(.55,x,-.132,.059,.066),
                  (.58,x,-.132,.05,.05)],2),12)
        knee.loft(IVORY,[(.091,x,-.132,.038,.041),(.211,x,-.132,.041,.047),
                    (.265,x,-.141,.047,.053)],12)
        knee.loft(jersey,[(.229,x,-.135,.045,.05),(.247,x,-.139,.048,.051)],12)
        shoe=Part('shoe'+suffix,(x,-.132,.119))
        shoe.offset=V((0,-.132,.02))
        footwear(shoe,x,s,'334053','cyclist')
        shoe.loft(INK,[(-.018,x,.034,.055,.049),(.003,x,.034,.055,.049)],8,e=.38)
    save('cyclist')


if not ARGS or 'cyclist' in ARGS:cyclist()
