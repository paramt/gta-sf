"""Blender procedural tree builder with CC0 bark and leaf scans.

Run Blender in background mode with -P tools/foliage.py. BAYLINE_DATA may
point at a reusable scan cache. The exported GLB is self-contained.
"""
import bpy
import hashlib
import numpy as np
import os
import random
import subprocess
import tempfile
from itertools import pairwise
from math import cos, sin, tau, pi, sqrt
from mathutils import Vector
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[1] / "public/models/foliage.glb"
OUTPUT.parent.mkdir(parents=True,exist_ok=True)
CACHE = Path(os.getenv('BAYLINE_DATA',Path(tempfile.gettempdir())/'bayline-foliage'))
CACHE.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


def scan(path,md5):
    """Cache a pinned texture, then read its channels with Blender."""
    file=CACHE/Path(path).name
    if not file.is_file() or hashlib.md5(file.read_bytes()).hexdigest()!=md5:
        url='https://dl.polyhaven.org/file/ph-assets/'+path
        subprocess.run(['curl','-fsSL','--retry','3','--output',str(file),url],check=True)
    if hashlib.md5(file.read_bytes()).hexdigest()!=md5:
        raise RuntimeError(f'Asset changed at source: {path}')
    image=bpy.data.images.load(str(file))
    image.colorspace_settings.name='Non-Color'
    pixels=np.empty((image.size[1],image.size[0],4),dtype=np.float32)
    image.pixels.foreach_get(pixels.ravel())
    bpy.data.images.remove(image)
    return pixels


# Photogrammetry textures by Dimitrios Savva (Bark Platanus), Rob Tuytel
# and Rico Cilliers (Island Tree 01). CC0, https://polyhaven.com/license.
wood=scan('Textures/jpg/1k/bark_platanus/bark_platanus_diff_1k.jpg','2824272c2b693b7784bc2515d0728a8a')
leaves=scan('Models/png/1k/island_tree_01/island_tree_01_leaves_diff_1k.png','f5dcd85f170c154cba9cb8367af5dbdd')
# A single cutout material for all levels of detail. The bottom quarter of
# the atlas holds the bark. Four variants of leafy shoots occupy the rest.
W,H=1536,1024
pixels=np.zeros((H,W,4),dtype=np.float32)
pixels[:,:,:3]=(.359,.481,.203)
pixels[:256,:,:3]=np.clip(wood[307:563,np.arange(W)%1024,:3]*1.381,0,1)
pixels[:256,:,3]=1
rng=random.Random(96)
# UV coordinates of the individual specimens in the source contact sheet.
# Each tuple is center, half width, tip and base in 600-unit page space.
specimens=[(49,42,10,242),(151,52,11,235),(251,39,15,216),
           (357,41,29,218),(454,41,12,247),(61,51,376,582),
           (173,44,345,584),(296,44,362,596)]


def paint(xmin,xmax,ymin,ymax):
    left=max(0,int(xmin))
    right=min(W,int(xmax)+2)
    bottom=max(256,int(ymin))
    top=min(H,int(ymax)+2)
    yy,xx=np.ogrid[bottom:top,left:right]
    return pixels[bottom:top,left:right],xx,yy


def twig(a,b,weight,color):
    x0,y0=a
    x1,y1=b
    w=weight+2
    image,x,y=paint(min(x0,x1)-w,max(x0,x1)+w,min(y0,y1)-w,max(y0,y1)+w)
    dist=(x1-x0)**2+(y1-y0)**2
    t=np.clip(((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/max(.001,dist),0,1)
    mask=(x-x0-t*(x1-x0))**2+(y-y0-t*(y1-y0))**2 < weight**2
    image[mask]=(*color,1.)


def leaf(origin,angle,length,light):
    """Place one leaf on a twig in atlas space, rooted precisely at the stem."""
    px,py=origin
    extent=length*1.12
    image,x,y=paint(px-extent,px+extent,py-extent,py+extent)
    u=((x-px)*cos(angle)+(y-py)*sin(angle))/length
    v=(-(x-px)*sin(angle)+(y-py)*cos(angle))/length
    cx,r,tip,stem=rng.choice(specimens)
    aspect=rng.uniform(.74,1.59)
    sx=cx+(stem-tip)*v*aspect
    sy=stem-(stem-tip)*u
    ix=np.clip((sx*(1024/600)).astype(np.int32),0,1023)
    iy=np.clip(1023-(sy*(1024/600)).astype(np.int32),0,1023)
    texel=leaves[iy,ix]
    shape=(abs(sx-cx)<r)&(u>=0)&(u<=1)&(texel[:,:,3]>.57)
    value=light*(.79+.41*u+(v>0)*.112)
    tint=np.array([rng.uniform(.724,.961),1.184,rng.uniform(1.25,1.57)])
    image[shape,:3]=np.clip(value[shape,None]*texel[shape,:3]*tint,0,1)
    image[shape,3]=1


def spray(x,y,w,h,seed):
    rng.seed(seed)
    center=x+.5*w
    base=y+17
    rise=h-92
    curve=rng.uniform(-.085,.085)
    def stem(t):
        return center+curve*w*sin(t*2.816),base+rise*t
    for j in range(13):
        twig(stem(j/13),stem((j+1)/13),3.968-j*.232,(.36,.294,.219))
    for j in range(1,15):
        f=(j+rng.uniform(-.38,.48)+1)/17
        start=stem(f)
        s=(-1)**j
        length=(rng.uniform(.129,.238)+.058*sin(pi*f))*w*(1-.499*f**4)
        target=(center+s*length,start[1]+rng.uniform(.077,.153)*h)
        def branch(t):
            u=start[0]+t*(target[0]-start[0])
            v=start[1]+t*(target[1]-start[1])-.05*h*sin(pi*t)
            return u,v
        for k in range(6):
            twig(branch(k/6),branch((k+1)/6),2.07-k*.19,(.356,.327,.221))
        for k in range(6):
            o=branch((k+rng.random())/6)
            a=rng.uniform(-.789,1.304)+(k%2)*1.001
            a=a if s>0 else pi-a
            leaf(o,a,rng.uniform(39,76),rng.uniform(.721,1.18))
    for k in range(20):
        o=stem(.161+k*.042)
        leaf(o,rng.uniform(-.75,pi+.75),rng.uniform(43,77),rng.uniform(.72,1.15))

for k in range(4):
    spray(k*384+39,265,306,727,k+90)
img=bpy.data.images.new("Plane tree foliage",width=W,height=H,alpha=True)
img.colorspace_settings.name='sRGB'
img.alpha_mode='STRAIGHT'
img.pixels.foreach_set(pixels.ravel())
img.update()
img.pack()
mat=bpy.data.materials.new("London plane")
if not mat.node_tree:
    mat.use_nodes=True
node=mat.node_tree.nodes
links=mat.node_tree.links
surface=node.get("Principled BSDF")
surface.inputs["Roughness"].default_value=.847
tex=node.new("ShaderNodeTexImage")
tex.image=img
tex.extension='REPEAT'
links.new(tex.outputs["Color"],surface.inputs["Base Color"])
# The glTF exporter recognizes round or a greater-than comparison as a mask.
test=node.new("ShaderNodeMath")
test.operation='GREATER_THAN'
test.inputs[1].default_value=.415
links.new(tex.outputs["Alpha"],test.inputs[0])
links.new(test.outputs["Value"],surface.inputs['Alpha'])
mat.use_backface_culling=False
if hasattr(mat,'surface_render_method'):
    mat.surface_render_method='DITHERED'

verts,texcoords,faces,colors,normals=[],[],[],[],[]
Z=Vector((0,0,1))


def srgb(s):
    return Vector(tuple(int(s[i:i+2],16)/255 for i in (0,2,4)))


def polygon(vertices,uv,tints,shading=None):
    n=len(verts)
    verts.extend(vertices)
    normals.extend(shading or ((0,0,0),)*len(vertices))
    faces.append(tuple(range(n,n+len(vertices))))
    for tex,col in zip(uv,tints):
        texcoords.extend(tex)
        colors.extend((*col,1.))


def vector(a,z):
    return Vector((cos(a),sin(a),z))


def bough(path,radii,segments,light,bark,twist=0):
    """Extrude tapered, slightly irregular rings along a rounded branch."""
    rings=[]
    axis=(path[1]-path[0]).normalized()
    tangent=axis.orthogonal().normalized()
    for i,p in enumerate(path):
        axis=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        tangent=(tangent-axis*tangent.dot(axis)).normalized()
        lateral=axis.cross(tangent)
        ring=[]
        for j in range(segments):
            a=tau*j/segments+twist*i
            off=(cos(a)*tangent+sin(a)*lateral)*radii[i]
            ring.append(p+off*rng.uniform(.893,1.134))
        rings.append(ring)
    ns=[[(q-p).normalized() for q in ring] for p,ring in zip(path,rings)]
    offset=rng.uniform(.004,.196)
    width=min(.795,max(.097,radii[0]*1.996))
    for i,(a,b) in enumerate(pairwise(rings)):
        for j in range(segments):
            col=light*bark*rng.uniform(.971,1.024)
            u,v=offset+width*j/segments,offset+width*(j+1)/segments
            h,k=(.011,.235) if i%2==0 else (.235,.011)
            polygon((a[j-1],a[j],b[j],b[j-1]),((u,h),(v,h),(v,k),(u,k)),(col,)*4,
                    (ns[i][j-1],ns[i][j],ns[i+1][j],ns[i+1][j-1]))


def frond(a,b,width,angle,tint):
    axis=(b-a).normalized()
    left=axis.orthogonal().normalized()
    lateral=(left*cos(angle)+axis.cross(left)*sin(angle))*width*.5
    i=rng.randrange(4)
    u=(384*i+4)/W
    v=(384*i+380)/W
    polygon((a-lateral,a+lateral,b+lateral,b-lateral),
            ((u,.258),(v,.258),(v,.988),(u,.988)),
            (tint*.74,tint*.78,tint*1.096,tint*1.139))


def shape(name,seed,sprawl,hgt,palette,rough):
    rng.seed(seed)
    bark=srgb(rough)
    colorset=list(map(srgb,palette))
    axis=rng.random()*tau
    lean=vector(axis,0)*rng.uniform(.24,.72)*sprawl
    # Mature, irregular boles with root flare and a short pruned leader.
    paths=[]
    for i,h in enumerate([-.56,.025,.321,1.091,1.839,2.279,2.634]):
        paths.append(lean*(h/2.634)**2+Z*h*hgt+vector(rng.random()*tau,0)*(.016*i))
    bough(paths,[.491,.437,.347,.296,.284,.298,.242],11,.92,bark,.092)
    for j in range(6):
        root=vector(j*tau/6,0)*rng.uniform(.534,.882)
        bough([root-Z*.128,root*.579+Z*.144,paths[2]+Z*.192],[.069,.142,.162],5,.724,bark)
    plume=[]
    for i in range(7):
        a=i*2.399963+axis+rng.uniform(-.239,.174)
        radial=vector(a,0)
        tilt=vector(a+pi/2,0)
        root=paths[4+min(2,i//2)]
        reach=sprawl*rng.uniform(1.79,2.32)*(1.-.097*i)
        high=(4.12+i*.451+rng.uniform(-.21,.49))*hgt
        leader=radial*reach+Z*high+lean*.77
        path=[root,root.lerp(leader,.276)+tilt*.116,
              root.lerp(leader,.571)+tilt*rng.uniform(-.25,.32)+radial*.192,
              root.lerp(leader,.838)+tilt*rng.uniform(-.23,.187),
              leader]
        bough(path,[.167,.137,.107,.071,.036],6,.934,bark,.131)
        for j in range(5):
            base=path[2+j//2]
            s=(-1)**j
            # Lower limbs spread farther horizontally. Upper branches seek the sky.
            angle=a+s*rng.uniform(.33,1.839)
            run=vector(angle,0)*rng.uniform(.624,1.227)*sprawl
            tip=base+run+Z*rng.uniform(.54,1.242)*hgt
            elbow=base.lerp(tip,.527)+vector(angle+1.02,.968)*rng.uniform(-.164,.163)
            bough([base,elbow,tip],[.073,.042,.019],5,.98,bark,.126)
            for k in range(3):
                direction=angle+(-1)**k*rng.uniform(.763,1.978)
                hub=elbow if k==0 else tip
                q=hub+vector(direction,rng.uniform(.28,1.53))*rng.uniform(.315,.834)
                bough([hub,q],[.026,.0097],3,.871,bark)
                plume.append((hub,q,angle))
    # Terminal sprays grow along branch normals. A few droop below the crown.
    for hub,tip,a in plume:
        radial=sqrt(tip.x**2+tip.y**2)
        ao=min(1,.418+tip.z*.048+radial*.109)
        for j in range(10):
            d=a+j*2.39996+rng.uniform(-.22,.22)
            start=hub.lerp(tip,rng.uniform(.46,1.07))
            drop=rng.uniform(-.868,1.257)
            if tip.z<4.1:drop+=.27
            axis=vector(d,drop).normalized()
            length=rng.uniform(.798,1.33)
            end=start+axis*length
            color=rng.choice(colorset)*ao*rng.uniform(.981,1.198)
            frond(start,end,length*rng.uniform(.634,.767),rng.random()*pi,color)
    finish(name)


def finish(name):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    assert not data.validate()
    data.materials.append(mat)
    data.polygons.foreach_set('use_smooth',[True]*len(faces))
    data.normals_split_custom_set_from_vertices(normals)
    ca=data.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    ca.data.foreach_set('color_srgb',colors)
    data.uv_layers.new(name='UVMap')
    data.uv_layers.active.data.foreach_set('uv',texcoords)
    data.update()
    obj=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    print(name,len(faces)*2,"triangles")
    for a in [verts,faces,colors,texcoords,normals]:
        a.clear()


def distant(conifer):
    """Sparse crown sprays preserve the alpha silhouette past street range."""
    rng.seed(1478 if conifer else 110)
    bark=srgb('EDE6D8')
    h=8 if conifer else 4.7
    bough([-Z*.57,Z*2.61,Z*h],[.34,.239,.093],5,1,bark)
    if conifer:
        for j in range(63):
            a=j*2.399963
            f=j/62
            root=Z*(1.481+6.61*f)
            tip=root+vector(a,0)*rng.uniform(.71,1.57)*(1-.32*f)+Z*rng.uniform(1.174,2.311)
            tint=srgb('9EDEDA')*(.662+f*.29)*rng.uniform(.91,1.178)
            frond(root-Z*.72,tip,2.02-.719*f,rng.uniform(0,pi),tint)
        finish('cypressFar')
    else:
        for i in range(6):
            a=i*2.399963
            tip=vector(a,0)*rng.uniform(1.43,2.281)*(1.-.117*i)+Z*(4.278+i*.471)
            base=Z*(2.08+i*.173)
            bough([base,tip],[.142,.057],3,1,bark)
            for j in range(12):
                root=tip+vector(j*.485,0)*.362
                end=root+vector(j*2.399963,rng.uniform(-.56,1.68)).normalized()*rng.uniform(1.667,2.57)
                tint=srgb('C1E5CF')*rng.uniform(.827,1.141)
                frond(root-(end-root)*.209,end,rng.uniform(1.927,2.625),rng.random()*pi,tint)
        finish('treeFar')


shape("treeA",192,1,1,["B7F2CF","DAEFCE","FBF9DC","9CDBCA","B4EAD9"],"F2F4EF")
shape("treeB",143,1.167,.922,["B2ECD8","DBF4E2","B4EADA","ABD8D6","BDDCE2"],"DCD9D8")
shape("treeC",523,.823,1.08,["FFF5C0","E4F9AF","F0F6B2","FFF6B9","DCE6C5"],"FDF3E5")
distant(True)
distant(False)

bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT),export_format='GLB',export_yup=True,
    export_texcoords=True,export_normals=True,export_vertex_color='ACTIVE',
    export_animations=False,export_cameras=False,export_lights=False)
