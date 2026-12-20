"""Moroccan market for Music. Run blender -b -P tools/data/music/build_souk.py [-- preview.png].

The street is on the +Y side in Blender. Collections separate the pitches, objects the
fittings. The GLB joins each pitch at its foot and shares one atlas across the market.
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import blendkit as kit

# Eight columns. The painted cells follow the raw materials and the dyes.
WOOD, CEDAR, BRASS, BRONZE, EARTH, CLAY, STRAW, REED = range(8)
RED, OCHRE, SAFFRON, LIME, MINT, BLUE, WINE, CREAM = range(8, 16)
RUG, CANVAS, GLAZE, TRIM, LEAF, BLOOM, WATER = 16, 24, 32, 40, 48, 56, 63
DYES = [(190, 37, 45), (222, 90, 26), (247, 179, 34), (149, 166, 68),
        (16, 143, 133), (26, 74, 164), (109, 29, 66), (255, 227, 173)]


def kilim(u, v, k):
    """Nested diamonds, comb borders and small stepped knots woven from three yarns. Pure."""
    base, line, edge = DYES[k], DYES[(k+3) % 8], DYES[7 if k < 7 else 5]
    x = abs(u-.5)
    y = abs(v-.5)
    border = np.maximum(x, y)
    diamond = x+abs(v*(2+k % 2) % 1-.5)
    knot = abs(u*10 % 1-.5)+abs(v*16 % 1-.5)
    cloth = np.full((*u.shape, 3), base, float)
    cloth[(diamond < .355) | (border > .4)] = line
    cloth[(diamond < .235) | (border > .46)] = base
    cloth[(abs(diamond-.335) < .023) | (abs(diamond-.187) < .02) | (abs(border-.443) < .018)] = edge
    cloth[(knot < .235) & ((diamond > .44) | (diamond < .135))] = edge
    cloth[abs(border-.47) < .01] = (44, 27, 38)
    return cloth


def zellige(u, v, k):
    """Alternating eight-point stars, crosses and narrow glazed borders on pottery and stone. Pure."""
    a, b = np.abs(2*(u-.5)), np.abs(2*((v*4) % 1-.5))
    d = np.minimum(np.maximum(a, b), (a+b)*.707)
    tile = np.full((*a.shape, 3), DYES[k], float)
    tile[(d < .5) | (abs(d-.65) < .075) | (abs(a-.78) < .063)] = (245, 222, 174)
    tile[(d < .26) | (a > .88)] = (30, 48, 72)
    tile[d < .12] = (251, 171, 45)
    return tile


def atlas():
    """Paint the shared atlas. U runs upwards on turned vessels, across on hanging cloth."""
    a = kit.Atlas(cols=8, size=256, gutter=12, seed=493)
    v, u = np.mgrid[0:a.M, 0:a.M]/a.M
    raw = [(105, 53, 29), (158, 95, 55), (231, 155, 56), (80, 46, 34),
           (47, 28, 29), (187, 80, 42), (223, 172, 103), (153, 94, 48)]
    for k, colour in enumerate(raw+DYES):
        grain = a.noise(64, 3)*.10+a.noise(17, 7)*.09
        if k in (STRAW, REED):
            grain += .15*np.sin(23*tau*u)+.07*np.cos(19*tau*v+np.sin(23*tau*u))
        if k >= 8 or k in (CLAY, EARTH):
            grain = a.noise(6, 6)*.035+a.noise(100, 100)*.065
        a.add((1.+grain[..., None])*colour)
    for k in range(8):
        a.add(kilim(u, v, k)*(.91+.08*np.sin(tau*47*v)+a.noise(72, 58)*.07)[..., None])
    for k, colour in enumerate(DYES):
        canvas = np.full((*u.shape, 3), colour, float)
        stripe = abs(u-.5)
        canvas[stripe > .3] = (252, 218, 164)
        canvas[(stripe > .324) & (stripe < .36)] = colour
        a.add(canvas*(.92+.065*np.cos(tau*3*u)+a.noise(3, 64)*.055)[..., None])
    for k in range(8):
        a.add(zellige(u, v, k)*(1.+a.noise(40, 40)*.045)[..., None])
    for k, colour in enumerate(DYES):
        braid = np.full((*u.shape, 3), colour, float)
        braid[abs(v-.5)+.6*abs(u*4 % 1-.5) < .33] = (251, 192, 89)
        braid[abs(v-.5) > .36] = (51, 24, 42)
        braid[abs(v-.5) > .43] = (255, 222, 148)
        a.add(braid)
    for colour in ((122, 161, 99), (58, 114, 81), (83, 133, 86), (51, 97, 51),
                   (102, 143, 46), (75, 120, 35), (62, 128, 99), (156, 175, 62)):
        a.add((.54+.62*u+.12*np.sin(v*tau*2)+a.noise(3, 24)*.08)[..., None]*colour)
    for colour in ((230, 29, 89), (255, 65, 126), (165, 12, 73), (255, 147, 18),
                   (239, 191, 44), (238, 72, 37), (126, 158, 31)):
        a.add((.74+.39*u+a.noise(14, 14)*.05)[..., None]*colour)
    depth = a.noise(9, 10)
    caustic = np.exp(-15*np.abs(a.noise(16, 23)+.09*a.noise(54, 58)))
    a.add((.9+.08*depth+.05*a.noise(23, 26))[..., None]*(48, 155, 141)+caustic[..., None]*69)
    a.pack("Mellah")
    return a


class Fitting(kit.Module):
    """A closed, textured group in one stall or planter."""

    def plank(self, x, y, z, width, depth, height, tile=WOOD):
        """Box centred at (x,y,z), with grain along X."""
        self.grid([[(end, y+j*depth/2, z+k*height/2) for j, k in ((-1,-1), (1,-1), (1,1), (-1,1))]
                   for end in (x-width/2, x+width/2)], tile)

    def fabric(self, surface, tile, cols, rows, thickness):
        """Curve both sides over a grid, connecting only the outer hem."""
        index = len(self.vertices)
        for t in (0., 1.):
            for i in range(cols+1):
                for j in range(rows+1):
                    self.vertices.append(surface(i/cols,j/rows)+t*np.array(thickness))

        def face(*corners):
            self.faces.append(tuple(index+((t*(cols+1)+i)*(rows+1)+j) for t,i,j in corners))
            self.uv.extend(kit.STATE["atlas"].uv(tile,i/cols,j/rows) for t,i,j in corners)

        for i in range(cols):
            for j in range(rows):
                for t in (0,1):
                    face((t,i,j),(t,i+1,j),(t,i+1,j+1),(t,i,j+1))
            for j in (0,rows):
                face((0,i,j),(0,i+1,j),(1,i+1,j),(1,i,j))
        for j in range(rows):
            for i in (0,cols):
                face((0,i,j),(0,i,j+1),(1,i,j+1),(1,i,j))

    def drape(self, x, y, z, w, h, tile, angle=0.):
        """Loose hems fan out below the more tightly pleated upper selvedge."""
        def fold(u,v):
            dx = (u-.5)*w*(1.-.048*v)
            phase = u*5*pi+.62*x+v*sin(9*u)
            dy = .042*sin(phase)+.014*cos(phase*2)-.018*v+.025*(1.-v)**4
            height = z-(1.-v)*h-.05*sin(pi*u)+.012*cos(phase)
            return x+dx*cos(angle)-dy*sin(angle), y+dy*cos(angle)+dx*sin(angle), height
        self.fabric(fold,tile,20,4,(.015*sin(angle),-.015*cos(angle),0))


def lantern(m, x, y, z, length):
    """Gilt lamp, glass panes, pierced cap and drop finial."""
    kit.sweep(m, [(x,y,z,.009), (x,y,z-length,.009)], BRONZE, 4)
    mount = z-length
    profile = [(.01,-.518),(.04,-.476),(.032,-.45),(.115,-.396),(.155,-.38),(.142,-.36),
               (.152,-.167),(.164,-.15),(.135,-.143),(.088,-.081),(.04,-.054),(.022,0)]
    kit.lathe(m, (x,y,mount), profile, BRASS, sides=12)
    kit.lathe(m, (x,y,mount), [(.146,-.365), (.156,-.165)], GLAZE+1, sides=12)
    for angle in np.arange(6)*tau/6:
        u,v = cos(angle),sin(angle)
        kit.sweep(m, [(x+.146*u,y+.146*v,mount-.378,.009),
                      (x+.156*u,y+.156*v,mount-.152,.009)], BRONZE,4)


def roof(m, k):
    """Alternating open and peaked awnings with a sagging hem, on a lashed timber frame."""
    dye = (0, 2, 4, 5)[k]
    front = (2.43, 2.67, 2.39, 2.52)[k]
    back = (2.63, 2.45, 2.58, 2.65)[k]
    ridge = (3.17, 2.92, 3.32, 3.08)[k]
    for y,h in ((-1.22, back-.095), (1.22, front-.095)):
        m.plank(0,y,h-.05,4.51,.1,.11)
        for x in (-2.09, 2.09):
            m.plank(x,y,h/2,.095,.095,h,CEDAR)
            m.plank(x,y,.115,.18,.18,.23,BRONZE)
            kit.sweep(m, [(x,y,h-.52,.044), (.76*x,y,h-.045,.044)], WOOD, 5)
            kit.lathe(m, (x,y,h-.195), [(.081,0), (.081,.09)], STRAW, sides=7)
    for x in (-2.09, 2.09):
        kit.sweep(m, [(x,-1.24,back-.14,.052), (x,0,ridge-.247,.052), (x,1.24,front-.14,.052)], WOOD, 6)
    m.plank(0,0,ridge-.155,4.68,.09,.18)
    n = (7, 5, 6, 8)[k]
    for i in range(n):
        def shade(u,v,i=i):
            x = -2.36+4.72*(i+u)/n+.001*(u-.5)
            fall = (ridge-(front if v>.5 else back))*abs(2*v-1)
            sag = .052*sin(pi*u)+.096*abs(sin(tau*v))
            z = ridge-fall-sag+.014*sin(u*4*pi+v*5)*sin(pi*u)
            return x, (v-.5)*3.28, z

        def valance(u,v):
            x,y,z = shade(u,1.)
            return x, y+.024*sin(u*3*pi)*(1.-v), z-(1.-v)*(.19+.103*sin(pi*u))

        m.fabric(shade, CANVAS+dye if k != 1 else TRIM+((dye+i*3)%8), 8, 8, (0,0,-.013))
        m.fabric(valance, TRIM+dye, 10, 2, (0,-.017,0))
    for x in (-1.68, 1.68):
        lantern(m, x, 1.22, front-.185, .16 if x > 0 else .28)
    for i in range(3):
        tile = RUG+(k+3*i)%8 if k in (0, 1) else CANVAS+dye
        m.drape(-1.36+i*1.36,-1.20,back-.143,1.38,back-.24,tile)
    if k == 3:
        for side in (-1, 1):
            m.drape(side*2.08,-.62,2.38,1.08,2.26,RUG+4+side,pi/2)


def display(m, k):
    """Wooden display counter, textile front and low rear shelf."""
    m.plank(0,.66,.42,3.98,.93,.84,WOOD)
    m.plank(0,.66,.855,4.09,1.04,.08,CEDAR)
    if k == 2:
        for height in (.21, .46, .71):
            m.plank(0,1.145,height,3.98,.045,.18,CEDAR)
        for x in (-1.9,0.,1.9):
            m.plank(x,1.186,.42,.12,.06,.84,WOOD)
    else:
        count = (3,5,0,4)[k]
        for i in range(count):
            m.drape((i+.5)*4/count-2,1.21,.89,3.96/count,.79,RUG+(2*i+k)%8)
    for x in (-1.85, 1.85):
        m.plank(x,-.78,.57,.085,.38,1.14,WOOD)
    m.plank(0,-.78,1.18,3.82,.48,.08,CEDAR)


def spices(m):
    """Cones of paprika, turmeric, cumin, aniseed and saffron in braided baskets."""
    for row in range(2):
        for i in range(7):
            x = (i-3)*.56
            y = .4+.57*row
            r = .268
            kit.lathe(m, (x,y,.895), [(.19,0),(.236,.094),(r,.24),(r+.009,.267),(r,.29)],
                      REED if row else STRAW, sides=16)
            h = (.97 if row else 1.34)+.14*sin(i*3.97)
            kit.lathe(m, (x,y,1.18), [(r-.01,0),(.205,.11),(.033,h-.421),(.008,h-.39)],
                      (RED,SAFFRON,CLAY,LIME,OCHRE,STRAW,WINE)[(i+row*3)%7], sides=16,
                      shape=lambda t,i=i: 1.+.025*cos(5*t+i))
    for i in range(5):
        kit.lathe(m, ((i-2)*.52,-.78,1.22), [(.18,0), (.22,.23), (.12,.34), (.15,.38)], GLAZE+i, sides=8)
    for x,h,dye in ((-.73,.51,SAFFRON),(-.21,.62,RED),(.31,.44,LIME)):
        kit.lathe(m,(x,1.443,0),[(.211,0),(.25,h*.55),(.198,h-.06),(.236,h)],STRAW,sides=20)
        kit.lathe(m,(x,1.443,h-.01),[(.211,0),(.036,.122)],dye,sides=20)


def rugs(m):
    """Draped carpet samples, folded stacks and a fan of rolled rugs."""
    for i in range(5):
        m.drape((i-2)*.8, .14, 2.65, .79, (1.5, 1.33, 1.62)[i%3], RUG+(7+3*i)%8)
    m.plank(0,.16,2.65,4.22,.065,.065)
    for x in (-2.06,2.06):
        m.plank(x,.16,1.33,.06,.065,2.66)
    for side in (-1, 1):
        m.drape(side*2.08,-.43,2.37,1.38,2.23,RUG+(1+side),pi/2)
        for i in range(5):
            kit.bud(m, (side*1.3, .81, .98+i*.157), (.63,.39,.092), TRIM+(3*i+side)%8,
                    rotation=kit.turn(.11*sin(4*i)), sides=12, rows=6, power=.4)
    for i in range(4):
        x = (i-1.5)*.303
        kit.sweep(m, [(x,.94,.9,.144), (1.19*x,.72,1.68+.21*cos(i*2),.144)], RUG+2*i, 16)


def produce(m):
    """Citrus crates with irregular fruit silhouettes over a shaded base."""
    rng = np.random.default_rng(721)
    for i in range(5):
        x = (i-2)*.79
        m.plank(x,.72,1.01,.76,.92,.23,REED)
        for side in (-1,1):
            m.plank(x+.34*side,1.18,1.02,.067,.053,.29,CEDAR)
        shade = BLOOM+(3,6,4,3,5)[i]
        kit.bud(m,(x,.71,1.13),(.36,.42,.107),shade,power=.54,rows=4,sides=6)
        for j in range(4):
            for l in range(4):
                centre = (x+(j-1.5)*.171, .67+(l-1.5)*.185, 1.34-.043*((j-1.5)**2+(l-1.5)**2))
                fruit = centre+rng.uniform(-.021,.021,3)
                kit.bud(m, fruit, (.099,.097,.101), shade, rows=6, sides=9)
                if (j+l+i)%3 == 0:
                    kit.bud(m, fruit+[.035,0,.097], (.07,.032,.009), LEAF+3,
                            rotation=kit.turn(2.4*j+l,-.24),rows=3,sides=5)
        kit.lathe(m,(x,-.79,1.22),[(.092,0),(.153,.09),(.145,.26),(.052,.37),(.057,.48)],GLAZE+i,sides=14)


def ceramics(m):
    """Tagines, long-necked vases and painted plates propped against the rear cloth."""
    for i in range(6):
        x = (i-2.5)*.64
        pan = [(.17,0),(.224,.018),(.273,.067),(.297,.142),(.307,.166),(.297,.184),(.25,.215)]
        lid = [(.26,0),(.27,.025),(.237,.064),(.081,.35),(.078,.41),(.106,.438),(.098,.457)]
        kit.lathe(m,(x,.91,.895),pan,CLAY,sides=24)
        kit.lathe(m,(x,.91,1.1),lid,GLAZE+(5+i*3)%8,sides=24)
        kit.lathe(m,(x,-.83,1.59),[(.15,-.054),(.32,.058),(.312,.08),(.20,.04)],
                  GLAZE+(4+i*3)%8,rotation=kit.turn(roll=-1.24),sides=24)
        vase = [(.132,0),(.141,.039),(.227,.164),(.244,.306),(.224,.423),(.118,.563),
                (.074,.661),(.079,.91),(.112,.94),(.101,.967),(.068,.953),(.058,.907)]
        kit.lathe(m,(x,.37,.895),vase,GLAZE+(3+i)%8,sides=20)


def foliage(m, x, y, z, size, flower):
    """Two tiers of pointed, folded leaves and an optional spray of pink bracts."""
    for i in range(17):
        angle = i*2.4
        reach = size*(.47+.4*i/16)
        lift = 1.43*size*(1.-.71*i/16)
        rows = []
        for f in np.linspace(.035,1.,7):
            t = (.056*(1.-f)+.005+.073*sin(pi*f))*size
            h = f+.23*sin(pi*f)
            centre = np.array((x,y,z))+[cos(angle)*reach*f, sin(angle)*reach*f, lift*h]
            rows.append([centre+kit.turn(angle) @ (dx*t,dy*t,0)
                         for dx,dy in ((0,-1),(.26,0),(0,1),(-.21,0))])
        m.grid(rows, LEAF+(i%5+3 if flower else i%3))
    if flower:
        for i in range(9):
            c = (x+.41*size*cos(i*2.4), y+.41*size*sin(i*2.4), z+size*(1.17+.46*sin(i*3.4)))
            kit.sweep(m, [(x,y,z,.014),(*c,.009)], LEAF+3,6)
            for j in range(7):
                angle = j*2.4+i
                point = np.array(c)+[.074*cos(angle),.074*sin(angle),.046*sin(4*j)]
                kit.bud(m,point,(.092,.056,.061),BLOOM+(i+j)%3,
                        rotation=kit.turn(angle,-.48,j),rows=4,sides=7,power=.72)


def bush(m, pink):
    """Woody crowns of oleander or flowering broom, with arching sprays and folded leaves."""
    rng = np.random.default_rng(59 if pink else 74)
    for i in range(26):
        angle = 2.4*i+rng.uniform(-.26,.26)
        spread = (i/26)**.65
        radius = (.14+.77*spread)*rng.uniform(.84,1.08)
        height = (1.87 if pink else 1.57)*(1.-.56*spread**2)*rng.uniform(.82,1.08)
        out = np.array([cos(angle),sin(angle),0])
        base = out*rng.uniform(.025,.16)
        joint = out*(.62*radius)+[0,0,.47*height]
        kit.sweep(m, [(*base,.029), (*(base+[0,0,.12]),.026), (*joint,.014)], WOOD, 6)
        for k in (-1,1):
            a = angle+k*rng.uniform(.17,.55)
            tip = radius*np.array([cos(a),sin(a),0])+[0,0,height*rng.uniform(.85,1.03)]
            elbow = .5*(joint+tip)+out*.055+[0,0,.08]
            kit.sweep(m, [(*joint,.015), (*elbow,.012), (*tip,.004)], LEAF+3, 5)
            for j in range(12):
                t = (j+.35)/12
                root = (1-t)*joint+t*tip+4*t*(1-t)*(elbow-.5*(joint+tip))
                az = a+2.4*j
                size = rng.uniform(.21,.36) if pink else rng.uniform(.18,.31)
                width = size*(.18 if pink else .115)
                lift = t*.77+rng.uniform(-.4,.15)
                rows = []
                for f, breadth in ((0,.12),(.45,1.),(.83,.58),(1.,.04)):
                    centre = root+size*np.array([f*cos(az),f*sin(az),lift*f+.23*sin(pi*f)])
                    rows.append([centre+kit.turn(az)@(0,dy*width*breadth,dz*width*breadth)
                                 for dy,dz in ((-1,0),(0,.21),(1,0),(0,.09))])
                m.grid(rows, LEAF+int(rng.choice((1,2,3,4) if pink else (0,4,5,7))))
            if rng.random() < (.53 if pink else .74):
                for j in range(5):
                    a = j*tau/5
                    c = tip+[.046*cos(a),.046*sin(a),rng.uniform(-.02,.04)]
                    kit.bud(m,c,(.061,.037,.036) if pink else (.044,.028,.034),
                            BLOOM+int(rng.choice((0,1,2) if pink else (3,4))),
                            rotation=kit.turn(a,-.42,j),rows=3,sides=5)


def planters(m, flower):
    """A tall glazed urn between two squat terracotta pots."""
    for i,(x,y,r,h) in enumerate(((0,-.135,.338,.755),(-.716,.121,.241,.412),(.692,.153,.268,.507))):
        profile = [(.58,0),(.62,.06),(.62,.12),(.85,.28),(.992,.52),(1,.66),(.86,.87),
                   (.97,.91),(.97,.97),(.93,1.),(.863,.99),(.843,.95)]
        kit.lathe(m,(x,y,0),[(a*r,b*h) for a,b in profile],CLAY if i else GLAZE+(5 if flower else 4),sides=24)
        kit.lathe(m,(x,y,h-.024),[(.851*r,0),(.851*r,.016)],EARTH,sides=24)
        foliage(m,x,y,h-.012,r*1.94,flower)


def fountain(m):
    """Two concentric pools ringed in dark green and ivory zellige, beneath a fluted bowl."""
    for z,r,h in ((0,2.99,.485),(.346,1.785,.58)):
        kit.lathe(m,(0,0,z),[(r-.065,0),(r,.09),(r-.058,.13),(r-.065,h-.09),
                              (r,h-.06),(r,h),(r-.197,h),(r-.25,h-.094)],CREAM,sides=96)
        m.grid([[(radius*cos(t), radius*sin(t), z+height) for t in np.arange(96)*tau/96]
                for radius,height in ((r-.048,.125),(r-.054,h-.087))], GLAZE+4, vlen=tau*r/12)
        kit.lathe(m,(0,0,z+h-.101),[(r-.216,0),(r-.216,.015)],WATER,sides=96)
    kit.lathe(m,(0,0,.828),[(.44,0),(.43,.119),(.235,.22),(.19,.62),(.719,.818),
                            (.804,.968),(.75,1.),(.64,.926)],CREAM,sides=96,shape=lambda t: 1.+.06*cos(t*12))
    kit.lathe(m,(0,0,1.75),[(.64,0),(.657,.044)],WATER,sides=96,shape=lambda t: 1.+.06*cos(t*12))
    kit.lathe(m,(0,0,1.77),[(.165,0),(.094,.124),(.099,.19),(.039,.24)],BRASS,sides=12)
    for i in range(8):
        x,y = cos(tau*i/8),sin(tau*i/8)
        kit.sweep(m,[(.48*x*t,.48*y*t,2.+.994*t-1.22*t*t,.023-.008*t)
                     for t in np.linspace(0,1,13)],WATER,7)


def study(role, location, *sections):
    """Keep the fittings individually editable in Blender, all sharing the same material."""
    collection = bpy.data.collections.new(role)
    bpy.context.scene.collection.children.link(collection)
    kit.use(ATLAS, collection, None)
    for name,build in sections:
        part = Fitting()
        build(part)
        obj = part.save(role, location)
        obj.name = role+" • "+name
        obj.data.materials[0] = bpy.data.materials[role]


def gallery():
    """Lay out one short souk, with a separate forecourt for the basin."""
    for k,make in enumerate((spices,rugs,produce,ceramics)):
        study(make.__name__,(7.5-k*5,0,0),("Awning",lambda m,k=k: roof(m,k)),
              ("Counter",lambda m,k=k: display(m,k)),("Goods",make))
    study("agave",(-5.,2.55,0),("Planters",lambda m: planters(m,False)))
    study("flowers",(5.,2.55,0),("Planters",lambda m: planters(m,True)))
    study("fountain",(-5.4,6.65,0),("Basin",fountain))
    study("oleander",(1.7,6.,0),("Pink flowering sprays",lambda m: bush(m,True)))
    study("broom",(4.8,6.,0),("Golden flowering sprays",lambda m: bush(m,False)))
    scene = bpy.context.scene
    kit.use(ATLAS, None, scene.collection)
    kit.ground("Plaza",-25,38,34,(.61,.39,.244),z=-.006,x0=-34)
    view = Vector((0,2.,1.27))
    lens = Vector((1.,18.,6.))
    kit.lighting(scene.collection,lens,(view-lens).to_track_quat("-Z","Y").to_euler(),view,view-lens,19.)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 5
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 840
    scene.render.resolution_percentage = 100


def export():
    """Merge each collection at the origin after saving the editable gallery."""
    bpy.ops.object.select_all(action="DESELECT")
    modules = []
    for group in bpy.context.scene.collection.children:
        items = [obj for obj in group.objects if obj.get("module")]
        if not items:
            continue
        for obj in items:
            obj.select_set(True)
        active = bpy.context.view_layer.objects.active = items[0]
        if len(items) > 1:
            bpy.ops.object.join()
        active.name = active.data.name = group.name
        active.location = (0,0,0)
        active.select_set(False)
        modules.append(active)
    for obj in modules:
        obj.select_set(True)
    target = HERE.parents[2]/"assets/music/souk.glb"
    bpy.ops.export_scene.gltf(filepath=str(target), use_selection=True, export_animations=False, export_format="GLB")


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ATLAS = atlas()
    gallery()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"song-souk.blend"), compress=True)
    if "--" in sys.argv:
        bpy.context.scene.render.filepath = sys.argv[sys.argv.index("--")+1]
        bpy.ops.render.render(write_still=True)
    export()
