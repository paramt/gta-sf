"""Sierra hardtop. Run blender -b --factory-startup -P tools/northcruiser.py."""
from pathlib import Path
from math import sin, cos, tau, sqrt, pi
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vehicles import (
    Part, V, X, Y, Z, SIDES, DARK, RUBBER, CHROME, STEEL, EDGE, BRAKE, GOLD,
    AMBER, start, save, cabin, lettering, insert, line, skin, spin, interval,
)

# The three lacquer shades and the LED diffusers are keyed in northHydraulics.js.
CANDY, SHADE, PEARL, LED, CONE = 'df0e50', '890829', 'f3789d', '31f6eb', '373146'
IVORY, HEAD = 'ffefd1', 'fff3cf'
AXLES = (-1.52, 1.502)


def wheel(s):
    # Centre and rolling radius use the Sierra's traffic rig. Share both
    # axles' geometry, but reverse the spoke lacing on the passenger side.
    b = Part('left' if s < 0 else 'right')
    axis = s * X
    def lathe(color, *section):
        spin(b, color, V(), axis, section, 40)

    lathe(RUBBER, (.001,-.073), (.287,-.104), (.331,-.092), (.35,-.068),
          (.35,-.025), (.344,-.021), (.35,-.017), (.35,.065), (.342,.082),
          (.309,.102), (.295,.105), (.198,.106))
    lathe(IVORY, (.294,.105), (.283,.109), (.216,.11), (.205,.106))
    lathe(GOLD, (.267,.11), (.262,.111))
    lathe(CHROME, (.209,.102), (.209,.114), (.198,.123), (.191,.12),
          (.187,.111), (.185,.078), (.173,.052))
    lathe(DARK, (.174,.052), (.161,.035), (.001,.034))
    for j in range(32):
        a = tau*j/32
        for k in SIDES:
            point = lambda t,r,h: V((s*h, r*cos(t), r*sin(t)))
            p = point(a, .047, .096 + k*.009)
            q = point(a + k*.45, .184, .079 + k*.009)
            n = axis.cross(q-p).normalized()*.0034
            b.add(CHROME if k > 0 else 'ecc475', [p-n,p+n,q+n,q-n], axis)
    lathe(GOLD, (.061,.073), (.061,.116), (.05,.129), (.037,.128), (.001,.14))
    for i in range(3):
        a = tau*i/3
        p = V((s*.118,0,0))
        b.tube(CHROME, p, p+V((s*.016,.083*cos(a),.083*sin(a))), .018, .011, 6)


def suspension():
    # Local Z spans [0,1] from the inboard end of the spindle to the
    # chassis rail. The renderer aims each ram between those two pivots.
    b = Part('ram')
    spin(b, CHROME, V(), Z, [(.028,0),(.028,1)], 12)
    spin(b, GOLD, V(), Z, [(.049,.44),(.049,.95)], 12)
    for z in (.4,.77,.95):
        spin(b, CHROME, V(), Z, [(.029,z),(.057,z+.01),(.057,z+.049),(.029,z+.06)], 12)
    b = Part('link')
    spin(b, STEEL, V(), Z, [(.041,0),(.034,.09),(.034,.91),(.041,1)], 10)
    for z in (.062,.87):
        spin(b, GOLD, V(), Z, [(.043,z),(.043,z+.064)], 10)
    b = Part('axle')
    spin(b, CHROME, V(), X, [(.048,-.85),(.055,-.72),(.055,.72),(.048,.85)], 12)
    spin(b, EDGE, V(), X, [(.06,-.172),(.12,-.104),(.136,0),(.12,.104),(.06,.172)], 16)
    spin(b, GOLD, V(), X, [(.136,-.02),(.136,.02)], 16)
    for s in SIDES:
        spin(b, STEEL, V(), s*X, [(.054,.588),(.089,.61),(.089,.746),(.054,.778)], 12)
        spin(b, GOLD, V(), s*X, [(.09,.712),(.09,.733)], 12)
        for t in SIDES:
            p = V((s*.67,t*.078,0))
            b.tube(STEEL,p,p-t*Y*.022,.055,n=8)


def body(b):
    # Smooth rolled shoulders, high rear fins and flared wheel arch lips.
    def section(y):
        end = max(0, abs(y)-2.18)
        width = 1.016 - .43*end*end
        height = .919 - .012*y + .057*max(0,-y-1.51)
        return width, height
    ys = set(interval(-2.418,2.418,24))
    for axle in AXLES:
        ys.update(axle+.423*cos(i*pi/16) for i in range(17))
        ys.update([axle-.437,axle+.437])
    ys = sorted(ys)
    for s in SIDES:
        flanks = []
        deck = []
        for y in ys:
            w,h = section(y)
            d = min(abs(y-a) for a in AXLES)
            base = .17 if d > .42301 else .35 + sqrt(max(0,.423**2-d*d))
            flanks.append([V((s*(w+u),y,z)) for u,z in [
                (-.11,h),(-.059,h+.005),(-.031,h),(-.008,h-.017),(0,h-.048),
                (0,h-.086),(-.009,h-.106),(-.016,(h+base)*.5-.05),(-.028,base)]])
            deck.append([V((s*x,y,h+lift)) for x,lift in [
                (0,.011),(.42,.01),(.63,.013),(.65,.002),(.82,-.009),(w-.11,0)]])
        skin(b, CANDY, flanks, X*s)
        skin(b, CANDY, deck, Z)
        skin(b, DARK, [[row[-1],row[-1]-s*.334*X] for row in flanks], -Z)
        line(b,CHROME,[row[-1] for row in flanks],.012,5)
        for idx, end in [(0,-1),(-1,1)]:
            edge = deck[idx][:-1]+flanks[idx][:5]
            skin(b,CANDY,[[V((p.x,p.y,.17)),p] for p in edge],end*Y)
        # Gold-leaf outlines and two-tone inset spear ending at the nose.
        def stripe(y, t, lift=.004):
            w,h = section(y)
            return V(((w+lift)*s, y, h-.061-t*(.04-.012*y)))
        for color, a, d in [(GOLD,-.19,0),(PEARL,0,.64),(SHADE,.64,1.25),(CHROME,1.25,1.52)]:
            skin(b,color,[[stripe(y,k) for k in (a,d)] for y in ys],s*X)
        # A hand-lined pearl scallop inside the darker inset on each door.
        def scallop(t, k):
            y = -1.02 + 2.026*t
            h = .695-.133*t-(1-t)*k*(.377-.138*sin(t*pi))
            return V((s*(.997+.029*h),y,h))
        for color,a,d in [(GOLD,0,.045),(SHADE,.045,.21),(PEARL,.21,.57),
                          (SHADE,.57,.82),(IVORY,.82,.85),(SHADE,.85,.96),(GOLD,.96,1)]:
            skin(b,color,[[scallop(t,k) for k in (a,d)] for t in interval(0,1,15)],s*X)
        lettering(b,'SIERRA',(s*1.021,-.65,.521),.014,IVORY,s*X)
        for y in (-.95,.869):
            line(b,EDGE,[(s*x,y,z) for x,z in [(.991,.184),(1.011,.72),(1.02,.85),(1.001,.907)]],.005,4)
        b.box(CHROME,(s*1.009,-.764,.778),(.034,.17,.027),.008)
        b.box(CHROME,(s*.995,-.01,.228),(.02,2.11,.035))
        b.box(LED,(s*.978,-.01,.169),(.021,2.10,.018))
        # Round wing mirrors and cast rocker emblems.
        p = V((s*1.083,.632,1.012))
        b.tube(CHROME,(s*.934,.69,.908),p,.022,.012)
        spin(b,CHROME,p,-Y,[(.01,-.06),(.071,-.012),(.073,.015),(.062,.021)],18)
        b.tube(STEEL,p,p-Y*.02,.063,n=18)
        for i in range(3):
            b.beam(GOLD,(s*1.005,2.04+i*.078,.492),(s*1.012,2.11+i*.078,.671),.019)
        # Thin coachlines scalloped into the bonnet.
        for x,k,color in [(.618,.011,GOLD),(.594,.006,IVORY)]:
            skin(b,color,[[V((s*(x+dx-.426*(1-u)**3),2.367-u*1.4,section(2.367-u*1.4)[1]+.018))
                           for dx in (-k,k)] for u in interval(0,1,15)],Z)
    # Blacked-out inner wheel tubs, boxed frame and polished exhausts.
    b.box(DARK,(0,0,.498),(1.392,4.792,.669))
    for x in (-.53,.53):
        b.box(STEEL,(x,0,.17),(.086,4.24,.07))
        spin(b,CHROME,(x,-2.42,.184),-Y,[(.051,-.27),(.051,.065),(.041,.069)],18)
        b.tube(EDGE,(x,-2.42,.184),(x,-2.484,.184),.044,n=18)
    cabin(b,IVORY,(-1.409,.937,.903,.906),(-1.093,.403,.793,1.344))
    for s in SIDES:
        line(b,CHROME,[(s*.795,y,1.344+.014*sin((y+1.093)*pi/1.496))
                        for y in interval(-1.093,.403,14)],.014)
    b.tube(CHROME,(.851,-2.176,1.001),(.873,-2.374,1.911),.009,.003)
    b.tube(GOLD,(.851,-2.176,.962),(.851,-2.176,1.04),.03,.015)


def lamps(b):
    for d in SIDES:
        insert(b,CHROME,(0,2.39*d,.391),Y*d,1.007,.107,.056,.133,.028)
        insert(b,DARK,(0,2.52*d,.375),Y*d,.972,.012,.009,.007)
        insert(b,CHROME,(0,2.41*d,.696),Y*d,.961,.164,.087,.055,.012)
        insert(b,EDGE,(0,2.458*d,.696),Y*d,.928,.141,.076,.013)
        for s in SIDES:
            b.box(CHROME,(s*.985,2.289*d,.392),(.07,.34,.162),.032)
            b.box(CHROME,(s*.541,2.512*d,.381),(.064,.066,.239),.016)
            b.box(AMBER,(s*.774,2.521*d,.441),(.159,.018,.054),.008)
            for i in range(2 if d == 1 else 3):
                p = V((s*(.546+i*.248 if d == 1 else .438+i*.19),2.47*d,.697))
                r = .118 if d == 1 else .087
                spin(b,CHROME,p,Y*d,[(r,-.004),(r,.03),(r-.015,.043),(r-.024,.032)],24)
                spin(b,HEAD if d == 1 else BRAKE,p,Y*d,
                     [(r-.02,.027),(r-.025,.043),(.03,.048),(.001,.051)],24)
                if d < 0:
                    b.tube('7b0c22',p,p-Y*.052,.041,n=14)
                    b.tube(CHROME,p,p-Y*.055,.021,n=14)
    for i in range(-11,12):
        b.box(STEEL,(i*.036,2.482,.697),(.009,.015,.24))
    for i in range(5):
        b.box(CHROME,(0,2.491,.591+i*.052),(.827,.009,.012))
    b.box(CHROME,(0,2.498,.695),(.196,.018,.101),.009)
    b.box(DARK,(0,2.507,.695),(.172,.009,.088))
    lettering(b,'SF',(0,2.515,.697),.012,GOLD)
    insert(b,CHROME,V((0,-2.47,.68)),-Y,.226,.114,.026,.043)
    insert(b,'111625',V((0,-2.51,.68)),-Y,.21,.1,.018,.013)
    lettering(b,'NORTH',(0,-2.525,.665),.018,'fac867',-Y)
    lettering(b,'CALIFORNIA',(0,-2.525,.744),.006,'fac867',-Y)


def stereo(b):
    # A leather-trimmed custom rear deck, recessed bass cones, two horns
    # and LED rings. Aim up and back for a clear sightline from the street.
    axis = V((0,-.94,.34)).normalized()
    up = axis.cross(X)
    centre = V((0,-1.936,1.179))
    b.box(CHROME,centre-axis*.119,(1.552,.466,.23),.033,(X,up,axis))
    b.box(EDGE,centre-axis*.116,(1.524,.433,.249),.024,(X,up,axis))
    for s in SIDES:
        for x,r in [(.228,.201),(.59,.134)]:
            p = centre+s*x*X
            spin(b,CHROME,p,axis,[(r,0),(r,.019),(.94*r,.028)],28)
            spin(b,LED,p,axis,[(.95*r,.027),(.833*r,.041)],28)
            spin(b,'484053',p,axis,[(.84*r,.043),(.755*r,.05),(.712*r,.036)],28)
            spin(b,CONE,p,axis,[(.723*r,.036),(.41*r,.012),(.33*r,.041),(.001,.064)],28)
            spin(b,'f9b15a',p,axis,[(.18*r,.054),(.001,.066)],16)
        for k in SIDES:
            b.box(LED,centre+s*.591*X+k*.169*up+.014*axis,(.199,.018,.019),axes=(X,up,axis))


start()
b = Part('coach')
body(b)
lamps(b)
stereo(b)
for s in SIDES:
    wheel(s)
suspension()
save('northcruiser')
