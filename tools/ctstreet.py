"""Chinatown street furnishings. Run with Blender -b --factory-startup -P tools/ctstreet.py.
Local front faces -Y. Full-scale castings and a simpler silhouette for long views.
Lamp and booth profiles informed by Phil Pasquini's street photographs
https://www.philpasquini.com/dragon-lamps.html
https://www.philpasquini.com/chinese-phone-booths.html
Square references and planning studies: https://sfrecpark.org/1166/Portsmouth-Square-Improvement-Project
"""
import sys
from math import cos, sin, pi, tau, sqrt, radians
from pathlib import Path
from random import Random
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from northmesh import begin, face, detail, box, lathe, rod, save, placement, panel, disc

rng = Random(3212)
red, lacquer, ox = "C43122", "A21C19", "641C1B"
jade, pine, green, patina = "217F69", "14322C", "236152", "68A691"
gold, bronze, cream = "E9AF43", "94632F", "FFDE8D"
dark, iron = "181F21", "283834"
glass, milk = ("FFEDBF", 1), ("FFEAC1", 2)
begin(["DragonPost", "DragonWork", "Silk", "Fringe", "SilkFar", "Booth", "Pavilion", "Eaves", "TeaTable",
       "Produce", "Greens", "Steamers", "Camellia", "News", "MoonWindow", "Umbrella", "Azalea"], "Grant metal, paper, stone and tile")


def sweep(path, radii, color, n=6):
    last = None
    points = list(map(Vector, path))
    pole = Vector((0, 1, 0))
    for i, (pt, r) in enumerate(zip(points, radii)):
        tangent = (points[min(i+1, len(points)-1)]-points[max(0,i-1)]).normalized()
        axis = tangent.cross(pole)
        if axis.length < .001:
            axis = tangent.cross(Vector((1, 0, 0)))
        axis.normalize()
        pole = axis.cross(tangent)
        ring = [tuple(pt + r*(cos(tau*j/n)*axis+sin(tau*j/n)*pole)) for j in range(n)]
        if last:
            for j in range(n):
                face([last[j-1],ring[j-1],ring[j],last[j]], color)
        last = ring


def beam(a,b,r,color,n=5):
    sweep([a,b],[r,r],color,n)


def oval(x,y,z,w,d,h,color,n=8,m=5):
    for j in range(m+1):
        a = pi*(j/m-.5)
        loop = [(x+w*cos(a)*cos(k*tau/n),y+d*cos(a)*sin(k*tau/n),z+h*sin(a)) for k in range(n)]
        if j:
            for k in range(n):
                poly = [prev[k-1],prev[k],loop[k],loop[k-1]]
                face(poly[1:] if j==1 else poly[:3] if j==m else poly,color)
        prev = loop


def roof(radius,z,rise,sides,corner,tile,trim,lines):
    """Swept eaves. The upper surface is concave between hip rafters."""
    for i in range(sides):
        angle = (i+.5)*tau/sides
        def point(u,t,dy=0):
            x = cos(pi/sides)*t*radius
            y = sin(pi/sides)*u*t*radius
            ht = z+rise*max(0,1-t)**1.69+corner*(abs(u)**3)*t*t+dy
            return (x*cos(angle)-y*sin(angle),y*cos(angle)+x*sin(angle),ht)
        step = 2/lines
        for a in range(lines):
            u = a*step-1
            for j in range(4):
                t = .05+.95*j/4
                b = t+.95/4
                face([point(u,t),point(u,b),point(u+step,b),point(u+step,t)],tile)
            r=radius*.016 if lines<9 else .041
            face([point(u,1),point(u,1,-r*4),point(u+step,1,-r*4),point(u+step,1)],trim)
            if lines>=9:
                with detail("Eaves"):
                    path = [point(u,.14+.86*j/5,.017) for j in range(6)]
                    sweep(path,[.021,.024,.029,.035,.044,.052],jade if a%4 else "2A8B79",5)
                    v = Vector(point(u,1.01,-.047))
                    beam(v,point(u,1.022,-.047),.037,gold,6)
            else:
                beam(point(u,.28),point(u,1),.0125,red)
        s=radius
        path = [point(1,t,.007*s) for t in [.03,.24,.5,.74,.94,1.05,1.083]]
        sweep(path,[.019*s]*6+[.001],trim)
        x,y,h=point(1,1,-.031*s)
        rod(x,y,h-.092*s,h,.008*s,bronze,5)
        lathe(x,y,[(h-.204*s,.01*s,None),(h-.195*s,.028*s,gold),(h-.177*s,.011*s,gold),
                   (h-.162*s,.051*s,bronze),(h-.135*s,.037*s,gold),(h-.098*s,.03*s,gold),(h-.089*s,.002*s,cream)],6)


# Cast foot, fluted bamboo shaft, collars, lotus calyx and opaline cabinet.
lathe(0,0,[(-.23,.245,None),(.053,.245,pine),(.098,.218,jade),(.14,.203,bronze),
           (.19,.166,gold),(.61,.157,pine),(.685,.194,jade),(.724,.19,gold),(.86,.103,green),
           (4.17,.083,green),(4.38,.163,red),(4.43,.256,gold),(4.518,.266,lacquer),
           (4.558,.211,jade),(5.186,.315,glass),(5.227,.351,gold),(5.312,.402,red)],8,pi/8)
for z in [1.02,1.65,2.28,2.91,3.54,4.15]:
    lathe(0,0,[(z,.104,None),(z+.03,.123,jade),(z+.054,.12,gold),(z+.074,.1,green)],8)
for i in range(8):
    with placement(0,0,i*tau/8+pi/8):
        beam((.202,0,4.52),(.32,0,5.21),.02,red)
        with detail("DragonWork"):
            box(.159,0,.033,.073,.21,.583,jade)
            beam((.235,0,4.58),(.295,0,5.19),.0095,gold,4)
            beam((.102,0,.893),(.086,0,4.19),.012,patina,4)
roof(.557,5.329,.352,8,.081,lacquer,gold,3)
lathe(0,0,[(5.57,.071,None),(5.68,.064,green),(5.708,.089,bronze),(5.793,.061,gold),(5.929,.002,cream)])
# The opposed dragon bodies follow the pole, their snouts pointing down the street.
for a in [0,pi]:
    with placement(0,0,a):
        sweep([(.105,0,3.15),(.23,0,3.29),(.303,0,3.49),(.22,0,3.66),(.153,0,3.875),(.218,0,4.045),(.33,0,4.08)],
              [.016,.052,.075,.085,.091,.104,.106],gold,7)
        oval(.326,0,4.078,.142,.106,.112,gold,7,4)
        with detail("DragonWork"):
            for j in range(9):
                t=j/8
                x=.215+.079*sin(t*6.72)
                sweep([(x,0,3.355+t*.59),(x+.094,0,3.43+t*.59),(x+.11,0,3.52+t*.59)],[.041,.028,.002],red)
            for sign in [-1,1]:
                y=sign*.08
                sweep([(.3,y*.68,4.14),(.228,y,4.206),(.15,y,4.23),(.093,1.1*y,4.332)],[.035,.026,.02,.002],cream)
                oval(.381,y,4.119,.037,.026,.036,cream,6,3)
                oval(.392,y*1.213,4.122,.021,.014,.02,pine,5,3)
                sweep([(.485,y,4.065),(.574,y,4.11),(.591,y*1.4,4.189),(.575,y*1.45,4.209)],[.013,.009,.007,.002],gold)
                sweep([(.207,y,3.784),(.26,y*1.36,3.878),(.174,y*1.67,3.98),(.097,y*.64,4.05)],
                      [.04,.035,.033,.021],gold)
            box(.443,0,.147,.135,4.04,4.094,gold)
            box(.422,0,.117,.117,4.007,4.04,ox)
            box(.425,0,.154,.14,3.983,4.013,cream)
            sweep([(.417,0,3.995),(.406,0,3.907),(.441,0,3.879),(.48,0,3.929)],[.032,.018,.014,.003],gold)

# The local origin is the suspension point. _finish = 3 for lit paper, 4 for tassels.
for near in [True,False]:
    with detail("Silk" if near else "SilkFar"):
        paper=("E4211E",3)
        n=14 if near else 7
        rod(0,0,-.191,0,.013,iron,4)
        lathe(0,0,[(-1.009,.101,None),(-.929,.16,bronze),(-.883,.16,gold),(-.81,.3,paper),
                   (-.68,.386,paper),(-.54,.422,paper),(-.398,.388,paper),(-.266,.3,paper),
                   (-.198,.16,paper),(-.141,.16,gold),(-.11,.073,bronze),(-.089,.014,iron)],n)
        if not near:
            rod(0,0,-1.356,-.99,.032,("F9B12A",4),4)
with detail("Fringe"):
    lathe(0,0,[(-1.354,.021,None),(-1.339,.057,("E7A33F",4)),(-1.126,.027,("F6B439",4)),
               (-1.1,.047,red),(-1.072,.046,gold),(-1.05,.019,red),(-1.027,.034,red),(-.97,.008,bronze)],7)
    for i in range(7):
        with placement(0,0,i*tau/7):
            sweep([(.015,0,-1.1),(.047,0,-1.326),(.069,0,-1.388)],[.007,.008,.001],("FEBD45",4),3)
# Glazed, pagoda-topped telephone kiosk. Signs use the shared lettering atlas.
with detail("Booth"):
    box(0,0,1,1,-.19,.119,iron)
    box(0,0,.918,.918,.12,.76,lacquer)
    box(0,0,.916,.916,.76,2.17,("294A44",2))
    for i in range(4):
        with placement(0,0,i*pi/2):
            box(.472,-.472,.089,.09,.087,2.38,red)
            for h in [.158,.68,.76,2.034,2.09,2.4]:
                box(0,-.487,1,.058,h,h+.031,gold if h in [.76,2.4] else red)
            for x in [-.228,0,.228]:
                box(x,-.483,.028,.034,.774,2.04,red)
            for h in [1.099,1.42,1.74]:
                box(0,-.489,.92,.035,h,h+.03,red)
            panel(0,-.478,.748,.225,.63,ox)
            panel(0,-.484,.678,.253,.59,red)
            disc(0,-.487,.42,.115,gold,10)
            disc(0,-.491,.42,.094,jade,10)
            panel(0,-.496,.916,2.113,2.38,("FFFFFF",5))
    box(-.39,-.522,.038,.048,.887,1.241,gold)
    box(0,0,1.18,1.18,2.403,2.501,green)
    roof(1.015,2.537,.52,4,.14,green,gold,7)
    lathe(0,0,[(2.95,.073,None),(3.06,.101,pine),(3.099,.104,gold),(3.245,.008,gold)])

# A two-stage pavilion. Large panels alternate with open bays for the chess tables.
with detail("Pavilion"):
    for i in range(6):
        with placement(0,0,tau*i/6):
            lathe(3.33,0,[(-.85,.284,None),(.153,.284,"8A8072"),(.246,.23,"DCBF93"),(.34,.227,gold),
                          (.431,.163,ox),(3.08,.15,red),(3.14,.185,bronze),(3.24,.21,gold),(3.56,.164,lacquer)],12)
            beam((3.33,0,3.23),(1.665,2.884,3.23),.145,pine,8)
            beam((3.33,0,3.51),(1.665,2.884,3.51),.163,red,8)
            beam((3.33,0,3.39),(1.665,2.884,3.39),.052,gold)
            beam((0,0,4.68),(4.01,0,3.86),.152,ox,8)
            box(3.33,0,.93,.32,3.25,3.51,pine)
            box(3.33,0,1.25,.284,3.51,3.68,jade)
            box(3.33,0,1.48,.225,3.68,3.82,gold)
            beam((3.33,0,2.67),(2.867,.79,3.18),.088,green,6)
            beam((3.33,0,2.67),(2.867,-.79,3.18),.088,green,6)
            rod(2.58,0,4.08,5.553,.139,red)
            with detail("Eaves"):
                for s in [-1,1]:
                    for j in [0,1,2]:
                        box(3.33+s*(.3+j*.182),0,.19,.22,3.31+j*.136,3.449+j*.136,red)
                        box(3.33+s*(.3+j*.182),0,.14,.235,3.34+j*.136,3.412+j*.136,gold)
                    beam((3.33,0,2.73),(2.881,.781*s,3.21),.048,gold,5)
                for j in range(15):
                    u=j/15
                    x,y=3.33-1.665*u,2.884*u
                    beam((x,y,3.24),(x,y,3.495),.034,cream)
                    beam((x,y,3.58),(1.19*x,1.19*y,3.76),.048,lacquer)
                rod(2.54,0,2.77,3.85,.014,iron)
                lathe(2.54,0,[(2.38,.033,None),(2.427,.146,gold),(2.56,.202,glass),(2.76,.137,glass),(2.8,.039,gold)],8)
    lathe(0,0,[(4.32,2.56,None),(5.19,2.56,green),(5.23,2.67,gold),(5.312,2.81,red)],6)
    # Recessed fretwork, lozenges and a five-petal blossom on each face.
    with detail("Eaves"):
        for i in range(6):
            with placement(0,0,tau*(i+2)/6):
                panel(0,-2.223,2.38,4.358,5.148,gold)
                panel(0,-2.228,2.31,4.394,5.111,pine)
                for side in [-1,1]:
                    for k in range(3):
                        x=side*(.489+k*.248)
                        for d in [-1,1]:
                            for q in [-1,1]:
                                beam((x,-2.243,4.753+d*.298),(x+q*.156,-2.243,4.753),.015,patina,4)
                        disc(x,-2.249,4.753,.037,gold,6)
                disc(0,-2.251,4.753,.332,gold,20)
                disc(0,-2.255,4.753,.297,lacquer,20)
                for k in range(5):
                    disc(.135*sin(k*tau/5),-2.261,4.753+.135*cos(k*tau/5),.106,cream,9)
                disc(0,-2.269,4.753,.067,red,10)
    roof(4.256,3.865,1.351,6,.546,pine,gold,18)
    roof(3.456,5.426,2.059,6,.419,pine,gold,16)
    lathe(0,0,[(7.18,.264,None),(7.46,.241,green),(7.59,.249,gold),(7.75,.149,bronze),(7.882,.209,gold),
               (8.044,.15,gold),(8.172,.102,cream),(8.456,.006,gold)],12)

with detail("TeaTable"):
    stone,edge,footer="C4B5A2","847568","564B43"
    lathe(0,0,[(-.19,.24,None),(.07,.24,footer),(.127,.146,edge),(.58,.146,stone),(.678,.313,edge)],8)
    box(0,0,.877,.877,.66,.737,edge)
    box(0,0,.889,.889,.714,.784,stone)
    # Xiangqi grid, river, diagonal palace lines and turned wooden counters.
    box(0,0,.563,.613,.784,.79,"DCAB6D")
    for i in range(10):
        box(0,(i-4.5)*.06,.484,.003,.79,.791,ox)
    for i in range(9):
        for s in [-1,1]:
            box((i-4)*.06,.15*s,.003,.24,.79,.791,ox)
    for s in [-1,1]:
        box(.24*s,0,.003,.54,.79,.791,ox)
        for k in [-1,1]:
            beam((-.06*k,.15*s,.791),(.06*k,.27*s,.791),.002,ox,4)
        for i,j in [(0,0),(1,0),(4,0),(6,0),(7,0),(2,2),(1,4),(5,2),(7,3),(0,3),(4,4),(8,3)]:
            x,y=(i-4)*s*.06,(j-4.5)*s*.06
            lathe(x,y,[(.791,.022,None),(.809,.022,bronze),(.811,.022,"F5D4A4"),(.812,.012,cream),
                       (.813,.0001,lacquer if s<0 else iron)],8)
        lathe(0,s*.79,[(-.37,.142,None),(.351,.14,edge),(.381,.201,footer),(.463,.221,red),(.476,.002,ox)],10)
        lathe(.371*s,.245*s,[(.79,.028,None),(.903,.04,milk),(.905,.028,"FDF6DF"),(.904,.001,"B88D4A")],8)
# Market trestles with tapered wooden trays, crates, produce and bamboo baskets.
for mode in ["Produce","Greens","Steamers"]:
    with detail(mode):
        for s in [-1,1]:
            for k in [-1,1]:
                box(.69*s,.251*k,.062,.069,-.136,.723,pine)
            box(0,.266*s,1.47,.057,.21,.312,"695446")
            box(0,.266*s,1.47,.063,.579,.71,bronze)
        box(0,0,1.54,.71,.693,.753,"B78558")
        for x in [-.49,.01,.51]:
            box(x,0,.451,.553,.281,.358,"64473A")
            for j in range(3):
                for s in [-1,1]:
                    box(x,s*.269,.439,.02,.31+j*.08,.372+j*.08,green if j==1 else pine)
        if mode=="Steamers":
            for i in range(6):
                x,y=(i%3-1)*.422,(i//3-.5)*.334
                for j in range([1,2,1,2,1,3][i]):
                    h=.755+j*.094
                    lathe(x,y,[(h,.162,None),(h+.071,.166,"DBAD66"),(h+.094,.168,"9D5C2B"),(h+.094,.146,"E4C88D"),
                               (h+.04,.143,"976233"),(h+.04,.0001,"9D763D")],14)
                for j in range(6):
                    oval(x+.091*cos(j*tau/6),y+.091*sin(j*tau/6),h+.088,.047,.044,.039,"FFEDD2" if i%2 else "F7BD60",6,3)
                oval(x,y,h+.09,.047,.044,.041,"FFE7CF",6,3)
        else:
            palette = [["FF902C","E87616","FFAB2B"],["CC3521","E05420","FF5632"],["E8CB67","FAD577","FFC351"]] if mode=="Produce" else [
                ["84BD48","4F8528","ABE02F"],["398137","7BB942","55812C"],["83A537","C2CE4F","D7E77A"]]
            for i in range(3):
                x = (i-1)*.504
                for s in [-1,1]:
                    box(x,s*.31,.487,.024,.751,.889,bronze)
                    box(x+.23*s,0,.018,.611,.751,.909,"CC9B5F")
                    box(x,s*.31,.491,.031,.853,.889,"E5B869")
                box(x,0,.446,.585,.753,.775,ox)
                for k in range(21):
                    u=x+((k%4)-1.5)*.103+rng.uniform(-.012,.012)
                    v=(k//4-2)*.116 if k<20 else .01
                    h= .872+(.087 if k==20 else rng.random()*.079)
                    oval(u,v,h,.06,.08,.07,rng.choice(palette[i]),5,3)
                # Price card
                box(x,-.333,.194,.009,.76,.877,cream)
                for k in range(4):
                    box(x+(k-1.5)*.034,-.34,.019,.005,.791,.836,lacquer)

with detail("Camellia"):
    lathe(0,0,[(-.16,.148,None),(.04,.15,pine),(.278,.209,green),(.322,.23,gold),(.364,.23,jade),(.331,.001,"493728")],10)
    rod(0,0,.245,1.03,.026,bronze)
    for j in range(39):
        r,a=rng.random()**.5*.304,j*2.4
        x,y,h=r*cos(a),r*sin(a),1.12-r*r*4.3+rng.uniform(-.33,.08)
        oval(x,y,h,.115,.119,.122,rng.choice(["29612F","44712A","64902D","1C5A34"]),5,3)
        if j%3==0:
            oval(x*1.32,y*1.32,h+.084,.062,.061,.058,rng.choice(["F86D85","DB2E4E","FB9C9E"]),5,3)
with detail("News"):
    box(0,0,.58,.472,-.087,.701,pine)
    box(0,0,.601,.491,.656,1.243,red)
    panel(0,-.249,.547,.71,1.223,iron)
    panel(0,-.254,.498,.757,1.214,"EBDEBE")
    panel(0,-.258,.442,1.114,1.184,lacquer)
    panel(-.088,-.263,.265,.947,1.082,"566869")
    for i in range(15):
        panel(.147 if i<8 else 0,-.263,.101 if i<8 else .421,1.082-i*.02,1.09-i*.02,iron)
    box(0,0,.64,.525,1.229,1.29,pine)
with detail("MoonWindow"):
    # Cast garden screen with a circular opening, behind the pavilion.
    for s in [-1,1]:
        box(s*1.58,0,.93,.21,-.59,2.219,"E0CFA6")
        box(s*2.02,0,.26,.34,-.56,2.224,red)
    for i in range(36):
        a=i*tau/36
        u=cos(a)*1.052
        v=sin(a)*1.052
        h=1.069
        def point(t,m,y):
            return (cos(t)*m,y,h+sin(t)*m)
        b=a+tau/36
        for s in [-1,1]:
            y=s*.105
            p,q=point(a,1.145,y),point(b,1.145,y)
            r=2.219 if i<18 else -.36
            face([p,q,(q[0],y,r),(p[0],y,r)],"E0CFA6")
            face([point(a,1.012,y*1.18),point(b,1.012,y*1.18),q,p],green)
        face([point(a,1.012,-.124),point(b,1.012,-.124),point(b,1.012,.124),point(a,1.012,.124)],pine)
    box(0,0,4.43,.42,2.213,2.331,pine)
    for i in range(28):
        beam((-2.14+i*.16,-.25,2.328),(-2.14+i*.16,.25,2.328),.074,jade,6)

with detail("Umbrella"):
    # The grip, local origin, tracks the shopper's left hand. The sagging
    # hem is scalloped between the ferrules, with a second layer at the vent.
    rod(0,0,-.128,.878,.011,"9498A1")
    rod(0,0,-.192,.076,.021,iron)
    sweep([(0,0,-.152),(0,0,-.191),(0,.032,-.226),(0,.082,-.2),(0,.084,-.15)],
          [.02]*5,"443625")
    for i in range(10):
        def cloth(u,v):
            a=(i+u)*tau/10
            r=.597*v*(1+.023*cos(u*tau)*v)
            return (r*cos(a),r*sin(a),.919-.282*v*v+.046*sin(pi*u)*v*v)
        for j in range(3):
            u=j/3
            for k in range(4):
                v=.065+.935*k/4
                d=v+.935/4
                face([cloth(u,v),cloth(u,d),cloth(u+1/3,d),cloth(u+1/3,v)],"FAFAFA" if i%2 else "DFDFDF")
            a,b=cloth(u,1),cloth(u+1/3,1)
            beam(a,b,.006,"FFE2BB",4)
        sweep([cloth(0,v) for v in [.069,.4,.762,1.015]],[.006]*4,iron,4)
        beam((0,0,.436),cloth(0,.583),.006,"908880",4)
    lathe(0,0,[(.909,.059,None),(.932,.031,"C3AA92"),(.972,.007,"392E2A")])

with detail("Azalea"):
    # A low mound of foliage with individual leaf sprays on the silhouette.
    oval(0,0,.278,.813,.706,.365,"304F25",9,5)
    for i in range(93):
        angle=i*2.39996
        r=sqrt(i/93)
        x,y=.773*r*cos(angle),.687*r*sin(angle)
        h=.332+.32*sqrt(1-r*r)+rng.uniform(-.027,.04)
        for j in range(4):
            a=angle+j*pi*.5
            along=(cos(a),sin(a))
            w=rng.uniform(.043,.081)
            d=rng.uniform(.141,.244)
            mid=Vector((x+along[0]*d*.51,y+along[1]*d*.51,h+.072))
            delta=Vector((-along[1]*w,along[0]*w,.019))
            end=(x+along[0]*d,y+along[1]*d,h+rng.uniform(-.03,.13))
            face([(x,y,h),mid-delta,end,mid+delta],rng.choice(["426732","5B812F","4F7738","324F26","648341"]))
        if i%6==2:
            oval(x,y,h+.115,.087,.079,.066,rng.choice(["D54A56","FFAA8E","FBA77C"]),5,3)

save(Path(__file__).resolve().parents[1] / "public/models/ctstreet.glb","Booth")
