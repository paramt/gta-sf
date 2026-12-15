"""Build Bayline's Comet GT interior, authored with a driver-relative origin.

Run with blender --background --factory-startup --python tools/cockpit.py
Blender +Y points down the road, Z is height above the driver's eyes.
The moving parts have local pivots. Displays and mirrors export UVs.
"""
from math import cos, sin, radians, pi, tau, sqrt
from pathlib import Path
import sys
import bpy
import bmesh

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from architecture import Geometry, Plane, disc, label, tint, mix, ROOT
from interiors import tube

OUT = ROOT / 'public' / 'models' / 'cockpit.glb'
DARK = '0a101b'
RUBBER = '181d26'
LEATHER = '323241'
SHADOW = '131521'
METAL = '7a8793'
SILVER = 'c5ced1'
WARM = 'fff0c6'
GOLD = 'f6a235'
RED = 'ff472d'
CENTER = .34
WHEEL = -.036


def part(name):
    return Plane(Geometry(name))


def finish(p,x=0,y=0,z=0):
    obj = p.g.finish()
    obj.location=(x,y,z)
    mesh=obj.data
    # The architecture builder assigns facade UVs, while this view uses
    # local surface coordinates except on its two mirrors and LCDs.
    while len(mesh.uv_layers): mesh.uv_layers.remove(mesh.uv_layers[0])
    if obj.name not in ('trip','radioScreen','wingGlass','rearGlass','windscreen','backlight'):
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=0.000003)
        bm.normal_update()
        for f in bm.faces: f.smooth=True
        for e in bm.edges:
            e.smooth=e.is_manifold and e.calc_face_angle(0)<radians(50)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
    return obj


def contour(w,h,r,n=4):
    """Counterclockwise rounded rectangular trim profile."""
    for i,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for j in range(n+1):
            a=(i+j/n)*pi/2
            yield u*(w/2-r)+r*cos(a),v*(h/2-r)+r*sin(a)


def trim(f,x,y,z,w,h,r,c,d=0,bevel=.002,base=None):
    p=list(contour(w,h,r))
    edges=[(a+x,y,b+z) for a,b in p]
    f.poly(edges,c)
    if d:
        rim=list(contour(w+bevel*2,h+bevel*2,r+bevel))
        for i,(a,b) in enumerate(rim):
            u,v=rim[i-1]
            f.poly([edges[i-1],(x+u,y+d,z+v),(x+a,y+d,z+b),edges[i]],base or tint(c,.7))


def display(name,x,y,z,w,h,r):
    p=part(name)
    trim(p,0,0,0,w,h,r,'ffffff')
    obj=finish(p,x,y,z)
    uv=obj.data.uv_layers.new(name='display')
    for loop,coord in zip(obj.data.loops,uv.data):
        a,_,b=obj.data.vertices[loop.vertex_index].co
        coord.uv=(.5+a/w,.5+b/h)


def profile(f,x,y,z,rows,n=48):
    """Turn a machined part about the Y axis. Rows are radius, axial point, finish."""
    for (r,a,c),(s,b,_) in zip(rows,rows[1:]):
        for i in range(n):
            v,w=tau*i/n,tau*(i+1)/n
            color=tint(c,.91+.09*cos(2*v)+.095*cos(5*v)) if c in [METAL,SILVER,WARM,GOLD] else c
            f.poly([(x+r*cos(v),y+a,z+r*sin(v)),(x+r*cos(w),y+a,z+r*sin(w)),
                    (x+s*cos(w),y+b,z+s*sin(w)),(x+s*cos(v),y+b,z+s*sin(v))],color)


def dash():
    p=part('dashboard')
    # Rolled leather eyebrow and curved dash top.
    sections=[(.692,-.673,SHADOW),(.692,-.483,RUBBER),(.701,-.46,METAL),
              (.705,-.455,DARK),(.705,-.267,RUBBER),(.693,-.264,SHADOW),
              (.685,-.253,LEATHER),(.687,-.241,'3f4351'),(.704,-.23,'4b505c'),
              (.739,-.226,'414452'),(.886,-.246,'333a4a'),(1.063,-.337,SHADOW)]
    spans=[-.58,-.44,-.352,-.29,-.27,-.24,-.22,-.17,.098,.145,.174,.195,
           .216,.24,.33,.52,.71,.94,1.145,1.255]
    def row(x,i):
        y,z,c=sections[i]
        bulge=max(0,min(1,(.249-abs(x-WHEEL))*12))
        return x,y+max(0,abs(x-CENTER)-.665)*.48,z+(bulge-1)*.043*max(0,min(1,(i-3)/3))
    for a,b in zip(spans,spans[1:]):
        for j,(_,_,col) in enumerate(sections[:-1]):
            p.poly([row(a,j),row(b,j),row(b,j+1),row(a,j+1)],col)
    # Stitching inset in the brow.
    for a,b in zip(spans,spans[1:]):
        n=max(1,int((b-a)/.009))
        for i in range(n):
            x=a+(b-a)*(i+.05)/n
            xx=a+(b-a)*(i+.74)/n
            _,y,z=row(x,6)
            _,yy,zz=row(xx,6)
            p.poly([(x,y-.0006,z+.004),(xx,yy-.0006,zz+.004),
                        (xx,yy-.0004,zz+.0053),(x,y-.0004,z+.0053)],'d79a61')
    # Bevelled instrument binnacle.
    for w,h,d,c in [(.48,.211,.682,'646779'),(.476,.207,.679,SILVER),
                    (.467,.2,.676,'121625'),(.46,.194,.675,'20202a')]:
        trim(p,WHEEL,d,-.356,w,h,.042,c,.007)
    p.box(WHEEL,.672,-.492,.177,.032,.075,DARK)
    for i in (-1,1):
        x=WHEEL+.193*i
        for j,c in enumerate([GOLD,'71e888','ff5e40']):
            z=-.32-.027*j
            disc(p,x,.672,z,.0088,SILVER,12)
            disc(p,x,.671,z,.0073,DARK,12)
            disc(p,x,.67,z,.0058,tint(c,.52),12)
        for z in (-.279,-.433):
            disc(p,x,.673,z,.005,SILVER,10)
            p.stroke(x-.003,z-.001,x+.003,z+.001,.672,.0014,DARK)
    # Rosewood passenger fascia. Thin inlaid strips surround the glovebox.
    for x,w in [(.744,.94),(-.414,.288)]:
        p.box(x,.693,-.459,w,.02,.182,'382129','994e31')
        for z in (-.46,-.282):
            p.box(x,.69,z,w,.008,.004,SILVER)
        if x<0: continue
        trim(p,.79,.69,-.373,.427,.128,.012,'3a2425')
        trim(p,.79,.687,-.373,.421,.121,.012,'623c33')
        trim(p,.79,.684,-.33,.122,.012,.004,SILVER,.004)
        label(p,'COMET',.813,.683,-.395,.023,WARM)
        label(p,'GT',.923,.682,-.395,.023,GOLD)
    for x in [-.375,1.099]:
        z=-.343
        profile(p,x,.676,z,[(.066,.019,RUBBER),(.064,.002,SILVER),(.061,-.001,METAL),
                            (.058,.004,DARK),(.054,.008,DARK)])
        disc(p,x,.684,z,.054,DARK,36)
        for j in range(-4,5):
            h=j*.011
            p.box(x,.678,z+h,2*sqrt(.053**2-h*h),.005,.004,'444d56',SILVER)
        p.box(x,.674,z-.009,.022,.007,.013,METAL)
    # Radio and climate controls.
    trim(p,.376,.677,-.414,.309,.262,.017,METAL,.021)
    trim(p,.376,.674,-.414,.303,.253,.015,DARK,.003)
    trim(p,.376,.672,-.414,.294,.245,.013,'292b32',.004)
    for x in [.314,.438]:
        trim(p,x,.669,-.316,.116,.034,.006,METAL)
        trim(p,x,.667,-.316,.11,.03,.005,DARK)
        for j in range(3):
            p.box(x,.663,-.328+j*.01,.102,.005,.002,METAL)
        p.box(x,.66,-.321,.022,.006,.006,SILVER)
    trim(p,.376,.667,-.388,.281,.096,.005,METAL)
    trim(p,.376,.663,-.388,.275,.09,.004,RUBBER)
    trim(p,.376,.661,-.381,.204,.062,.003,DARK)
    display('radioScreen',.376,.66,-.381,.197,.056,.003)
    for i in range(7):
        x=.295+i*.027
        p.box(x,.651,-.43,.023,.018,.012,'373d49',METAL)
        p.panel(x,.650,-.425,.012,.0016,GOLD if i==2 else SILVER)
    for x in [.257,.495]:
        z=-.387
        profile(p,x,.66,z,[(.023,.005,DARK),(.023,.001,METAL),(.021,-.001,SILVER),
                           (.019,-.015,METAL),(.017,-.017,RUBBER)],24)
        disc(p,x,.643,z,.017,RUBBER,24)
        disc(p,x,.642,z+.01,.0025,WARM)
        for i in range(11):
            a=radians(i*27-45)
            p.stroke(x+.027*cos(a),z+.027*sin(a),x+.03*cos(a),z+.03*sin(a),.661,.0015,SILVER)
    for i in range(3):
        x=.294+i*.082
        profile(p,x,.665,-.482,[(.034,.008,DARK),(.034,.003,METAL),(.031,-.003,SILVER),
                   (.028,-.014,RUBBER),(.025,-.019,LEATHER)],28)
        disc(p,x,.646,-.482,.025,RUBBER,28)
        p.stroke(x,-.473,x+.003,-.462,.645,.003,WARM)
    # Steering column stalks.
    for side in [-1,1]:
        a=.19*side+WHEEL
        tube(p,(WHEEL,.625,-.389),(a,.626,-.383),.009,RUBBER)
        tube(p,(a,.626,-.383),(a+.054*side,.615,-.378),.016,LEATHER,16,.018)
        for t in (.01,.018,.047):
            tube(p,(a+side*t,.623,-.382),(a+side*(t+.002),.623,-.382),.018,SILVER)
    finish(p)


def instruments():
    dial=part('binnacle')
    lenses=part('gaugeGlass')
    lamps=part('backlight')
    for index,name in enumerate(('speed','rev')):
        x=WHEEL+(-.096 if not index else .096)
        y=.663
        z=-.339
        profile(dial,x,y,z,[(.084,.013,SHADOW),(.083,.001,METAL),(.08,-.007,SILVER),
                 (.077,-.009,WARM),(.075,-.009,METAL),(.074,-.004,DARK),(.072,.002,RUBBER)],64)
        # Slightly domed instrument glass set just inside the deep bezel.
        profile(lenses,x,.651,z,[(.073,.003,DARK),(.063,.001,DARK),
                    (.041,-.002,DARK),(.002,-.003,DARK)],40)
        disc(lenses,x,.648,z,.002,DARK,12)
        disc(dial,x,.665,z,.072,DARK,64)
        disc(dial,x,.664,z,.051,'111826',60)
        for i in range(41):
            a=radians(218-256*i/40)
            def at(r): return x+r*cos(a),z+r*sin(a)
            c=RED if index and i>=33 else WARM
            lamps.stroke(*at(.057 if i%5==0 else .062),*at(.069),.662,
                         .0029 if i%5==0 else .0012,c)
            if i%5==0:
                u,v=at(.046)
                h=.009 if not index else .011
                label(lamps,str(i//5 if index else i*4),u,.661,v-h*.5,h,c)
        label(lamps,'RPM' if index else 'MPH',x,.661,z+.017,.007,WARM)
        label(lamps,'X1000' if index else 'GT',x,.661,z-.027,.0058,GOLD)
        needle=part(name+'Needle')
        needle.poly([(-.003,0,-.012),(.003,0,-.012),(.001,0,.063),(-.001,0,.063)],RED)
        needle.stroke(-.0005,-.007,-.0005,.06,-.0002,.0014,'ffbb62')
        disc(needle,0,-.001,0,.009,SILVER,24)
        disc(needle,0,-.002,0,.006,SHADOW,24)
        disc(needle,0,-.003,0,.002,'eeb978',16)
        finish(needle,x,.657,z)
    trim(dial,WHEEL,.651,-.269,.086,.036,.006,METAL,.009)
    trim(dial,WHEEL,.65,-.269,.083,.033,.004,DARK)
    display('trip',WHEEL,.649,-.269,.075,.03,.002)
    finish(lenses)
    finish(dial)
    finish(lamps)


def wheel():
    p=part('steering')
    # Leather rim with twin waxed seams and a hand-stitched centre stripe.
    radius=.173
    n=112
    for k in range(14):
        a,b=tau*k/14,tau*(k+1)/14
        for i in range(n):
            t,u=tau*i/n,tau*(i+1)/n
            def point(beta,alpha):
                r=radius+.018*cos(beta)
                return r*cos(alpha),.019*sin(beta),r*sin(alpha)
            c='272531' if k<11 else '34323c'
            if k in (8,9): c='24232d'
            if 26<=i<=29: c=GOLD if i in (27,28) else 'd79c46'
            p.poly([point(a,t),point(b,t),point(b,u),point(a,u)],c)
    for i in range(n):
        for j in [-1,1]:
            a,b=tau*i/n,tau*(i+.61)/n
            p.stroke((radius+j*.0065)*cos(a),(radius+j*.0065)*sin(a),
                     (radius+j*.0065)*cos(b),(radius+j*.0065)*sin(b),-.0189,
                     .0014,'d5974a' if j<0 else '996348')
    # Anodised slotted spokes, hub bolts and the winged bolt grille badge.
    for a in map(radians,(-90,178,2)):
        def pt(u,z,y):return u*cos(a)-z*sin(a),y,u*sin(a)+z*cos(a)
        p.poly([pt(.033,-.027,-.031),pt(.163,-.017,-.004),
                pt(.174,.018,-.004),pt(.031,.024,-.031)],METAL,SILVER)
        for u in (.081,.11,.139):
            x,y,z=pt(u,0,-.033+.202*(u-.033))
            disc(p,x,y-.002,z,.0095,'e2d7bb',20)
            disc(p,x,y-.003,z,.008,DARK,20)
    profile(p,0,0,0,[(.052,.092,SHADOW),(.067,-.023,RUBBER),(.064,-.031,METAL),
             (.061,-.033,SILVER),(.058,-.034,'33323d'),(.043,-.036,GOLD),
             (.04,-.039,WARM),(.038,-.04,RUBBER),(.035,-.04,DARK)])
    disc(p,0,-.04,0,.036,DARK,48)
    for i in range(6):
        a=tau*i/6
        x,z=.05*cos(a),.05*sin(a)
        disc(p,x,-.036,z,.0047,SHADOW,12)
        disc(p,x,-.037,z,.0035,SILVER,6)
        disc(p,x,-.038,z,.0017,RUBBER,6)
    p.poly([(x,-.042,z) for x,z in [(.012,.029),(-.02,-.001),(-.004,-.001),
            (-.012,-.029),(.02,.001),(.004,.001)]],GOLD,WARM)
    finish(p,WHEEL,.553,-.339)


def driver():
    # A glove wraps over the top of the driver's thumb pad. Stitching, vents
    # and an open thumb tip sit on the outer face, facing the camera.
    skin='c88053'
    for sign,side in [(-1,'L'),(1,'R')]:
        p=part('grip'+side)
        def palm(rows,c):
            for (x,y,z,w,d),(xx,yy,zz,u,v) in zip(rows,rows[1:]):
                def ptr(i,x,y,z,w,d):
                    a=tau*i/14
                    return sign*(x+w*cos(a)),y+d*sin(a),z
                for j in range(14):
                    p.poly([ptr(j,x,y,z,w,d),ptr(j+1,x,y,z,w,d),
                            ptr(j+1,xx,yy,zz,u,v),ptr(j,xx,yy,zz,u,v)][::sign],
                           tint(c,.9),tint(c,1.07))
        palm([(.195,-.06,-.038,.031,.032),(.188,-.042,-.017,.039,.033),
              (.181,-.031,.003,.039,.031),(.179,-.025,.016,.037,.028),
              (.175,-.022,.031,.037,.026),(.171,-.019,.042,.033,.023),
              (.17,-.017,.052,.026,.019),(.168,-.017,.055,.017,.014),
              (.167,-.017,.057,.003,.003)],'5c3829')
        # Perforated leather, waxed seams and articulated knuckles.
        for j in range(4):
            x=.169+j*.009
            for k in range(4):
                u=x-.0011*k
                depth=-.064+.004*k+(u-.182)**2*11
                disc(p,u*sign,depth,.003+.007*k,.00215,'351e18',10)
                disc(p,u*sign,depth-.0005,.0037+.007*k,.00145,DARK,10)
        for j in range(12):
            z=-.032+j*.006
            x=.206-.21*(z+.032)
            y=-.091+.51*(z+.032)
            tube(p,(x*sign,y,z),((x-.001)*sign,y+.0022,z+.004),.00078,'b68554',5)
        for j in range(6):
            z=.031+j*.003
            y=-.051+.53*(z-.031)
            tube(p,(.168*sign,y,z),(.188*sign,y,z+.003),.0013,'513125',6)
        # The band surrounds the wrist without intersecting the sleeve cuff.
        tube(p,(.193*sign,-.057,-.028),(.201*sign,-.107,-.071),.035,'322624',22,.033)
        tube(p,(.194*sign,-.062,-.033),(.199*sign,-.09,-.057),.037,'24232c',24,.037)
        tube(p,(.194*sign,-.061,-.032),(.194*sign,-.063,-.034),.0374,'584339',24)
        if side=='R':
            disc(p,.197,-.107,-.034,.009,'16151c',18)
            disc(p,.197,-.108,-.034,.0068,'96724e',18)
            disc(p,.197,-.109,-.034,.0038,'322624',18)
        if side=='L':
            tube(p,(-.198,-.097,-.042),(-.198,-.117,-.042),.03,METAL,32)
            for y,r,c in [(-.118,.031,GOLD),(-.12,.027,SILVER),(-.121,.025,DARK)]:
                disc(p,-.198,y,-.042,r,c,28)
            for j in range(12):
                a=j*tau/12
                p.stroke(-.198+.02*cos(a),-.042+.02*sin(a),
                         -.198+.023*cos(a),-.042+.023*sin(a),-.122,.0018,WARM)
            p.stroke(-.211,-.033,-.198,-.042,-.123,.0023,WARM)
            p.stroke(-.198,-.042,-.194,-.022,-.123,.0016,GOLD)
            p.stroke(-.198,-.042,-.18,-.051,-.123,.00072,RED)
            disc(p,-.198,-.124,-.042,.0021,WARM,10)

        for j in range(4):
            z=.042-j*.021
            x=.17+.003*j
            r=.011 if j<3 else .0097
            tube(p,((x+.004)*sign,-.028,z),((x+.03)*sign,-.005,z),r*1.18,'46332e',10,r)
            tube(p,((x+.028)*sign,-.009,z),((x+.021)*sign,.019,z),r*1.05,'4b3731',10,r*.88)
            tube(p,((x+.021)*sign,.016,z),((x-.018)*sign,.026,z+.003),r*.92,
                 tint(skin,.91),10,r*.86)
            tube(p,((x-.014)*sign,.024,z),((x-.021)*sign,.01,z+.003),r*.87,skin,10,r*.71)
        # Half-thumb gauntlet, shaped nail bed and a rounded leather welt.
        palm([(.146,-.029,.033,.013,.015),(.144,-.024,.041,.013,.015),
              (.144,-.018,.049,.0124,.014),(.145,-.014,.055,.0113,.0124),
              (.147,-.013,.059,.0096,.01),(.147,-.012,.062,.006,.006),
              (.147,-.012,.063,.002,.002)],'bf744f')
        palm([(.168,-.042,-.012,.0215,.02),(.164,-.046,-.002,.021,.019),
              (.157,-.048,.008,.02,.019),(.15,-.043,.016,.017,.017),
              (.146,-.038,.024,.016,.015),(.144,-.033,.03,.015,.016),
              (.144,-.03,.033,.016,.017),(.144,-.029,.036,.015,.016),
              (.144,-.029,.037,.012,.013)],'57342a')
        palm([(.146,-.032,.043,.005,.005),(.146,-.03,.046,.006,.0055),
              (.147,-.026,.054,.0058,.0048),(.147,-.024,.056,.004,.004),
              (.147,-.022,.057,.002,.002)],'db946d')
        for k in range(6):
            a=(k-3)*.45
            p.stroke(sign*(.144+.014*sin(a)),.031-.003*cos(a),
                     sign*(.144+.014*sin(a+.27)),.031-.003*cos(a+.27),
                     -.036-.016*cos(a),.0011,'ce955f')
        finish(p)
        sleeve=part('sleeve'+side)
        profile(sleeve,0,0,0,[(.043,.013,'121725'),(.046,.009,'222537'),(.047,-.014,'132235'),
                 (.048,-.02,'304565'),(.05,-.024,GOLD),(.051,-.04,'253a51'),
                 (.055,-.046,'2d435e'),(.058,-.067,'1f344b'),(.057,-.072,'314962'),
                 (.061,-.083,'22344b'),(.063,-.147,'2e405d'),(.065,-.22,'344564'),
                 (.071,-.34,'233951'),(.068,-.44,'233951')],16)
        finish(sleeve)


def body():
    p=part('shell')
    paint=part('paint')
    accents=part('accent')
    stripes=part('stripes')
    for i in (-1,1):
        x=CENTER+i*.856
        # A-pillars with painted lips, quarter windows and door cards.
        for d,r,c in [(-.014,.043,'1a1a26'),(-.023,.034,'41404a')]:
            tube(p,(x+d*i,1.049,-.345),(x-.122*i,.337,.37),r,c,10,r*.75)
        tube(paint,(x+i*.009,1.062,-.36),(x-.103*i,.35,.375),.046,'ffffff',10,.034)
        # Gloss rubber lip, bright reveal and stitched inner welt.
        tube(p,(x-.052*i,1.018,-.32),(x-.147*i,.325,.363),.009,'13161b',12,.006)
        tube(p,(x-.052*i,1.009,-.324),(x-.147*i,.319,.359),.0024,METAL,8,.0019)
        tube(p,(x+.004*i,.999,-.341),(x-.107*i,.301,.35),.0033,'23202a',8,.0028)
        for j in range(74):
            def stitch(t):
                return x+(-.033-.098*t)*i,.999-.692*t,-.343+.691*t
            tube(p,stitch(j/74),stitch((j+.61)/74),.00082,'9c7354',4)
        tube(p,(x+i*.036,.667,-.271),(x-.046*i,.5,.145),.008,METAL)
        p.box(x+.029*i,-.51,-.704,.085,1.49,.419,'121728','262836')
        p.box(x+.036*i,-.51,-.285,.115,1.49,.036,'353443','464754')
        p.box(x+.082*i,-.51,-.249,.065,1.49,.014,SILVER)
        p.box(x-.004*i,-.51,-.369,.04,1.24,.041,'593129','794b39')
        p.box(x-.006*i,-.51,-.327,.041,1.24,.006,SILVER)
        p.box(x-.022*i,.16,-.46,.046,.119,.033,'687077',METAL)
        # Wing mirror and housing.
        if i==-1:
            tube(p,(x,.715,-.247),(x-.153,.711,-.184),.025,METAL,10)
            trim(paint,-.682,.68,-.166,.184,.11,.023,'ffffff',.068,.009)
            trim(p,-.682,.677,-.166,.172,.102,.021,DARK)
            trim(p,-.682,.676,-.166,.164,.096,.019,SILVER)
            display('wingGlass',-.682,.675,-.166,.158,.09,.017)
        # Front edge of headliner and rubber wind seals.
        tube(p,(x-.122*i,.228,.37),(x-.111*i,-.61,.337),.05,'282837')
        tube(p,(x,.988,-.306),(CENTER,.988,-.306),.026,'151921')
    tube(p,(-.445,.337,.342),(1.125,.337,.342),.056,'1e2132')
    p.box(CENTER,-.83,.296,1.58,1.208,.042,'262736')
    p.box(CENTER,-.45,-.934,1.99,1.623,.245,SHADOW)
    p.box(CENTER,.84,-.812,1.88,.35,.44,SHADOW)
    p.box(.016,.248,.273,.526,.104,.04,'30323f')
    p.box(CENTER,1.02,-.665,1.866,.162,.336,DARK)
    p.box(CENTER,.969,-.37,1.772,.07,.094,SHADOW)
    # Wedge-shaped hood with twin cream racing stripes, hood vents and pins.
    for i in (-1,1):
        for obj,a,b,dz,col in [(paint,0,.865,0,'ffffff'),(stripes,.034,.247,.002,'ffffff'),
                              (stripes,.263,.274,.002,GOLD)]:
            def v(x,y):
                depth=y-1.06
                return CENTER+x*i,y,-.276-.051*depth-.014*depth**2-.025*x*x+dz
            for j in range(8):
                y,yy=1.02+1.397*j/8,1.02+1.397*(j+1)/8
                for k in range(6):
                    u,vv=a+(b-a)*k/6,a+(b-a)*(k+1)/6
                    obj.poly([v(u,y),v(vv,y),v(vv,yy),v(u,yy)][::i],col)
        x=CENTER+.867*i
        tube(paint,(x,1.038,-.297),(x,2.4,-.382),.043,'ffffff',10,.027)
        tube(accents,(x-.043*i,1.59,-.328),(x-.043*i,2.382,-.369),.009,'ffffff')
        x=CENTER+.498*i
        accents.box(x,1.404,-.331,.217,.355,.038,'ffffff')
        p.box(x,1.423,-.308,.192,.314,.018,DARK)
        for j in range(5):
            p.box(x,1.43+j*.061,-.29,.188,.018,.012,'394355',METAL)
        p.round(CENTER+.653*i,2.193,-.352,.038,.021,16,SILVER)
        p.round(CENTER+.653*i,2.193,-.331,.019,.006,12,RUBBER)
        wiper=part('wiper'+('L' if i<0 else 'R'))
        tube(wiper,(0,0,0),(-.347,0,.008),.009,'313642',8,.006)
        wiper.box(-.404,-.008,.006,.473,.016,.018,DARK)
        wiper.box(-.404,-.009,.019,.446,.021,.006,'464854')
        tube(wiper,(0,-.021,0),(0,.014,0),.018,METAL,12)
        finish(wiper,.12 if i<0 else .813,.981,-.276)
    # Rearview mirror, frame, adjuster lever and support stem.
    tube(p,(.218,.459,.18),(.218,.362,.32),.011,RUBBER,12)
    trim(p,.218,.437,.168,.18,.06,.012,'10111a',.011,.004,'292c37')
    trim(p,.218,.436,.168,.174,.056,.01,'656777')
    trim(p,.218,.435,.168,.172,.053,.009,'2b3340')
    display('rearGlass',.218,.434,.168,.168,.051,.008)
    p.box(.218,.44,.134,.034,.011,.006,RUBBER)
    finish(p)
    finish(paint)
    finish(accents)
    finish(stripes)
    glass=part('windscreen')
    # Constant windshield rake matches the sweep of both wipers in game.
    for a,b in [(-.52,.34),(.34,1.2)]:
        def v(x,z):return x,.712-z,z
        glass.poly([v(a,-.308),v(b,-.308),v(CENTER+(b-CENTER)*.85,.366),
                    v(CENTER+(a-CENTER)*.85,.366)],'ffffff')
    finish(glass)


if __name__ == '__main__':
    dash()
    instruments()
    wheel()
    driver()
    body()
    bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_extras=True,
                              export_vertex_color='ACTIVE',export_texcoords=True,
                              export_animations=False,export_yup=True,export_cameras=False)
