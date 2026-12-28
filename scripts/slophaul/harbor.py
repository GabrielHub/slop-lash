"""Rebuild the SlopHaul toy harbor with blender -b --factory-startup -P scripts/slophaul/harbor.py"""
import math
import random
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(root / "scripts/slopfight/blender"))
from common import Geo, export_glb, reset_scene

reset_scene()
rng = random.Random(12)
ink = "#102441"
steel = "#3c5874"
silver = "#b7d4ee"
orange = "#ff782c"
gold = "#ffbf18"
white = "#fffdf2"
aqua = "#50edf0"
red = "#f43845"


# Prop_ bakes each unassembled model in isolation at its own origin.
def radial(n, radius, h):
    for i in range(n):
        a = math.tau * i / n
        yield (radius * math.cos(a), radius * math.sin(a), h)


def block(g, loc, size, color, bevel=.02, rot=None):
    g.box(size, loc, bevel=bevel, seg=1, color=color, rot=rot)


def disc(g, z, r, h, color, bevel=.012):
    g.cyl(r, h, (0, 0, z), bevel=bevel, segs=32, color=color)


def orb(g, loc, r, color, rot=None):
    g.sphere(r, loc, segs=16, rings=10, color=color, rot=rot)


def face(g, z, distance, width, size):
    for s in (-1, 1):
        x = width * s
        orb(g, (x, -distance, z), (size, size*.65, size*1.24), ink)
        orb(g, (x-size*.29, -distance-size*.6, z+size*.36), size*.33, white)
        orb(g, (x*1.27, -distance+.02, z-size*1.13), (size*.82, .017, size*.39), "#ff8989")


def duck():
    g = Geo("Prop_Duck")
    orb(g, (0, .042, .22), (.37, .38, .256), "#ffb502")
    for s in (-1, 1):
        orb(g, (s*.325, -.01, .23), (.106, .235, .128), "#ffe335", (15, 0, 0))
        orb(g, (s*.151, -.22, .065), (.139, .178, .06), orange)
    orb(g, (0, .335, .301), (.135, .186, .105), "#ffdd23", (37,0,0))
    orb(g, (0, -.074, .523), (.348, .33, .315), "#ffdf25")
    face(g, .545, .369, .146, .058)
    orb(g, (0, -.401, .445), (.153, .122, .043), "#e75520")
    orb(g, (0, -.418, .48), (.167, .135, .055), "#ff8e23")
    # Reflective vest, safety collar and zip.
    orb(g,(0,.051,.179),(.384,.38,.186),"#ff7b17")
    block(g,(0,-.332,.197),(.027,.028,.214),ink,.006)
    for side in [-1,1]:
        block(g,(side*.117,-.313,.196),(.072,.027,.16),gold,.012,(0,8*side,12*side))
    g.torus(.322,.044,(0,0,.298),segs=28,color="#064359")
    g.build()
    g=Geo("Prop_Helmet")
    # Hard hat with a raised crest and a small enamel badge.
    orb(g, (0, -.046, .711), (.336, .326, .213), orange)
    orb(g, (0, -.046, .746), (.075, .325, .201), "#ffa41a")
    orb(g, (0, -.103, .706), (.383,.384,.041), "#ff7b17")
    block(g, (0,-.364,.792), (.2,.046,.143), white)
    block(g, (0,-.389,.792), (.11,.014,.043), "#06888f")
    block(g, (0,-.389,.792), (.043,.014,.09), "#06888f")
    for side in (-1,1):
        for i in range(3):
            block(g,(side*(.122+.039*i),-.292,.811),(.021,.03,.059),ink,.006,(0,0,32*side))
    g.build()


def cake():
    g = Geo("Prop_Cake")
    for r,z,h,n in [(.424,0,.29,16),(.302,.29,.24,12),(.19,.53,.189,9)]:
        if z==.29:
            g.build()
            g=Geo("Prop_Tiers")
        disc(g,z,r,h,"#ff92a8")
        disc(g,z+.087,r+.008,.013,"#ffb541")
        disc(g,z+.028,r+.008,.045,"#fc5078")
        disc(g,z+h-.056,r+.016,.065,white)
        for i,(x,y,_) in enumerate(radial(n,r,h+z-.06)):
            g.sphere((.058,.058,.079 if i%2 else .049),(x,y,h+z-.06),segs=8,rings=6,color=white)
        for p in radial(n,r+.006,z+.015):
            g.sphere(.03,p,segs=6,rings=4,color="#ffe1cb")
    for p in radial(8,.34,.341):
        orb(g,p,(.052,.052,.067),red)
        g.sphere((.033,.035,.014),(p[0],p[1],.404),segs=6,rings=4,color="#52bf58")
    for p in radial(7,.24,.59):
        g.sphere(.028,p,segs=7,rings=5,color=gold)
    for angle in (0,90,180,270):
        a=math.radians(angle)
        x=.277*math.sin(a)
        y=.277*math.cos(a)
        g.sphere((.062,.035,.057),(x,y,.401),segs=8,rings=6,color=red)
    for s in (-1,1):
        orb(g,(s*.067,0,.842),(.091,.062,.114),red,(0,25*s,0))
        orb(g,(s*.067,-.044,.892),.022,white)
        orb(g,(s*.124,-.14,.743),(.065,.065,.075),"#fffddf")
    g.build()


def ufo():
    g = Geo("Prop_Ufo")
    g.lathe([(0,0),(.19,.01),(.37,.15),(.48,.22),(.48,.278),(.33,.39),(0,.39)], color="#524baa",segs=32)
    disc(g,.167,.399,.051,"#31236a")
    disc(g,.226,.491,.042,aqua)
    for p in radial(10,.421,.327):
        orb(g,p,(.045,.045,.039),gold)
    disc(g,.365,.324,.042,ink)
    disc(g,.407,.296,.032,aqua)
    for x,y,z in radial(10,.456,.302):
        g.sphere(.021,(x,y,z),segs=6,rings=4,color=white)
    g.build()
    g=Geo("Prop_Pilot")
    orb(g, (0,0,.591),(.267,.257,.223),"#a4f846")
    face(g,.615,.223,.109,.059)
    g.tube([(-.046,-.249,.559),(0,-.258,.54),(.046,-.249,.559)],.011,color=ink)
    for s in (-1,1):
        g.stick((.078*s,0,.758),(.173*s,0,.93),.017,color="#83de22")
        orb(g,(.173*s,0,.93),.051,"#ffce24")
        g.tube([(.282*s,-.055,.398),(.367*s,-.089,.492),(.395*s,-.069,.608)],.036,color="#86e837")
        orb(g,(.395*s,-.069,.611),.052,"#afff68")
    g.build()


def dock():
    g=Geo("Prop_Dock")
    block(g,(0,0,-.332),(10.44,7.44,.48),steel,.095)
    block(g,(0,0,-.164),(10.52,7.52,.141),ink)
    # Wide planks, scarf joints, nail heads and sun-bleached grain.
    for row in range(14):
        y=row*.5-3.25
        joint=rng.uniform(-3.85,3.85)
        for l,r in [(-5,joint),(joint,5)]:
            block(g,((r+l)*.5,y,-.058),(r-l-.009,.493,.117),rng.choice(["#edbe88","#f1c68f","#edbb7c","#edc184"]),.01)
            for x in (l+.075,r-.075):
                g.cyl(.019,.008,(x,y,.001),color="#926943",segs=7)
            for _ in range(int((r-l)*1.3)):
                x=rng.uniform(l+.27,r-.27)
                block(g,(x,y+rng.uniform(-.2,.2),.001),(rng.uniform(.16,.49),.014,.004),rng.choice(["#f5d6a2","#e5ad6d"]),0)
    for s in (-1,1):
        for i in range(25):
            block(g,(-4.8+i*.4,3.59*s,.002),(.391,.171,.129),gold if i%2==0 else ink,.013)
        for i in range(18):
            block(g,(5.09*s,-3.4+i*.4,.002),(.171,.391,.129),gold if i%2 else ink,.013)
        for i in range(22):
            block(g,(-4.52+.43*i,3.18*s,.006),(.245,.031,.009),"#fff5c8",0)
        for y in (-2.84,-1.56,1.56,2.84):
            block(g,(s*5.21,y,-.14),(.218,.48,.59),steel,.04)
            g.cyl(.083,.04,(s*5.21,y,.158),color=silver,segs=6)
        for x in (-4.45,-2.55,-.63,1.41,3.74):
            block(g,(x,s*3.72,-.22),(.32,.23,.62),ink,.045)
            block(g,(x,s*3.72,.08),(.24,.17,.06),silver)
    g.build()
    # Raised steel gantries keep the sling above the red fenders.
    g=Geo("Prop_Tower")
    block(g,(0,0,.057),(.988,.988,.226),ink,.07)
    block(g,(0,0,.173),(.918,.918,.114),gold,.025)
    disc(g,.225,.33,.711,steel)
    for s in (-1,1):
        for side in (-1,1):
            block(g,(s*.263,side*.263,.615),(.109,.109,.778),silver)
    for i in range(3):
        disc(g,.292+i*.218,.354,.109,orange)
    disc(g,.964,.404,.111,ink)
    g.build()
    # Hydraulic turntables on the four corner mounts.
    g=Geo("Prop_Winch")
    block(g,(0,0,.058),(.894,.894,.222),ink,.107)
    block(g,(0,0,.172),(.882,.882,.105),silver,.051)
    disc(g,.22,.404,.06,ink)
    disc(g,.28,.28,.128,steel)
    disc(g,.409,.406,.061,ink)
    for p in radial(8,.36,.47):
        g.cyl(.024,.02,p,color=silver,segs=6)
    g.build()
    g=Geo("Prop_Pad")
    disc(g,-.036,1.093,.056,steel)
    disc(g,.006,1.081,.031,ink)
    for i,(x,y,z) in enumerate(radial(28,1.142,.026)):
        angle=360*i/28
        block(g,(x,y,z),(.066,.2,.048),silver if i%7 else "#2edb7f",.011,(0,0,angle))
    g.build()
    g=Geo("Prop_Carrier")
    disc(g,.003,.436,.083,ink)
    disc(g,.086,.452,.071,silver)
    disc(g,.157,.421,.039,white)
    for i,(x,y,z) in enumerate(radial(20,.446,.118)):
        block(g,(x,y,z),(.027,.098,.057),gold if i%2 else ink,.004,(0,0,18*i))
    for p in radial(16,.398,.196):
        g.cyl(.02,.009,p,color=steel,segs=6)
    g.build()
    g=Geo("Prop_Bumper")
    disc(g,0,1,.22,ink)
    disc(g,.22,.95,.091,white)
    disc(g,.311,.862,.12,red)
    for i,(x,y,z) in enumerate(radial(18,.989,.119)):
        block(g,(x,y,z),(.036,.222,.129),red,.011,(0,0,i*20))
    g.torus(.824,.024,(0,0,.425),segs=32,color="#ff9380")
    g.torus(.949,.047,(0,0,.173),segs=32,color="#ed2e47")
    for a in (45,-45):
        block(g,(0,0,.446),(1.093,.24,.064),white,.026,(0,0,a))
    for x,y,z in radial(10,.918,.311):
        g.cyl(.029,.018,(x,y,z),segs=7,color=steel)
    g.build()


def harbor():
    # Pilings, lamps and a protective row of rubber fenders.
    g=Geo("Prop_Fenders")
    for i in range(7):
        x=(i-3)*1.18
        for side in (-1,1):
            g.torus(.185,.062,(x,3.796*side,-.163),rot=(90,0,0),segs=12,color=ink)
            block(g,(x,3.604*side,.072),(.162,.198,.069),silver)
            block(g,(x,3.604*side,.132),(.128,.165,.061),"#ff8c19")
    for side in (-1,1):
        for i in range(3):
            y=(i-1)*1.91
            g.torus(.194,.073,(5.268*side,y,-.162),rot=(0,90,0),segs=12,color=ink)
    g.build()
    # A separate quay, stacked containers and lattice jibs across the channel.
    g=Geo("Prop_Quay")
    block(g,(0,0,-.07),(21,2.57,.72),"#33577b",.08)
    block(g,(0,0,.318),(21,2.6,.133),"#89a9bb")
    for i in range(21):
        x=i-10
        block(g,(x,-1.31,.152),(.182,.214,.67),ink)
        block(g,(x,-1.31,.45),(.182,.214,.075),gold)
        if abs(x) in (4,5,6):
            continue
        for j in range(rng.randint(1,3)):
            z=.385+.505*j
            hue=rng.choice(["#e86348","#247990","#35b6a8","#ffb02e","#2e568c"])
            block(g,(x,.32,z+.25),(.96,1.48,.487),hue)
            for side in (-1,1):
                block(g,(x+side*.327,-.436,z+.25),(.035,.035,.411),silver,0)
    for s in (-1,1):
        x=5*s
        block(g,(x,0,.73),(1.47,1.45,.695),steel)
        for side in (-1,1):
            g.stick((x+side*.56,-.42,.998),(x+side*.276,-.42,2.398),.086,color=gold)
        block(g,(x,-.379,2.47),(.913,.922,.506),gold)
        block(g,(x,-.814,2.509),(.755,.142,.316),"#165071")
        for z in [2.851,3.21]:
            block(g,(x,-.369,z),(4.6,.513,.076),orange)
        for i in range(12):
            u=x-2.28+i*.38
            g.stick((u,-.585,2.85+.36*(i%2)),(u+.38,-.585,3.21-.36*(i%2)),.037,color=gold)
        for i in range(4):
            g.cyl(.07,.06,(x-.32+i*.21,-.371,3.28),segs=6,color=red)
        for offset in [-.09,.09]:
            g.stick((x-2*s+offset,-.4,2.88),(x-2*s+offset,-.4,1.77),.022,color=ink)
        block(g,(x-2*s,-.4,1.72),(.36,.42,.21),gold)
        g.torus(.117,.035,(x-2*s,-.4,1.539),rot=(90,0,0),color=ink)
    g.build()
    g=Geo("Prop_Launch")
    # A tiny tug with a two-tone hull, brass horn and rubber fenders.
    orb(g,(0,0,0),(.487,1.02,.298),red)
    orb(g,(0,0,.11),(.497,1.014,.224),ink)
    orb(g,(0,0,.186),(.46,.98,.18),"#ffae46")
    block(g,(0,-.03,.43),(.61,.78,.395),white,.079)
    block(g,(0,.01,.569),(.612,.774,.2),"#18638a",.063)
    block(g,(0,-.03,.709),(.742,.89,.112),white,.051)
    block(g,(0,-.03,.76),(.583,.71,.067),red)
    for side in (-1,1):
        for y in (-.265,-.132,0,.132,.265):
            block(g,(.312*side,y,.638),(.03,.023,.129),white,.003)
        for i in range(3):
            block(g,((i-1)*.145,side*.395,.642),(.022,.021,.126),white,.003)
    g.cyl(.127,.275,(0,-.606,.298),color=steel)
    g.cyl(.128,.079,(0,-.606,.573),color=red)
    g.cyl(.079,.082,(0,-.606,.583),color=ink)
    g.stick((0,.13,.69),(0,.13,1.019),.022,color=silver)
    orb(g,(0,.13,1.04),.063,gold)
    for s in (-1,1):
        for y in (-.46,.17):
            g.torus(.111,.038,(s*.466,y,.238),rot=(0,90,0),color=ink)
    g.build()
    g=Geo("Prop_Freight")
    block(g,(0,0,-.088),(1.273,5.451,.31),"#8e363e",.092)
    block(g,(0,0,.012),(1.29,5.46,.135),ink,.043)
    for i,c in enumerate(["#ec533b","#00979b","#1c598a"]):
        y=(i-1)*1.76
        block(g,(0,y,0),(1.108,1.69,.74),c,.045)
        for j in range(9):
            block(g,(0,y-.682+j*.17,.389),(.94,.066,.049),c,.016)
        for s in (-1,1):
            block(g,(s*.544,y,.361),(.046,1.694,.065),silver,.012)
            block(g,(.0,y+s*.8,.363),(1.045,.064,.065),silver)
    g.build()
    g=Geo("Prop_Float")
    g.torus(.22,.076,segs=28,color=red)
    for p in radial(4,.22,0):
        g.sphere((.089,.089,.081),p,color=white)
    g.build()


duck()
cake()
ufo()
dock()
harbor()
export_glb(str(root / "public/models/slophaul/harbor.glb"))
