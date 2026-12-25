# Everyday and sports cars that park in the Zhili B1 garage (vehicles/garage-cars.js POPULAR_MODELS / SPORTS_MODELS).
# Generic designs of our own, no badges or lettering. One parametric build: body loft, hollow cabin with real
# window openings and seats behind the glass, lamps, grille, shut lines and wheels per model.
# Run:  python -I everyday.py -- <out_dir> <model id> [glb,front,side,rear,top,low] [samples]
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender'))
from carbuild import build

A = sys.argv[sys.argv.index('--') + 1:]
OUT, ID = A[0], A[1]; SHOTS = A[2].split(',') if len(A) > 2 else ['front']; SAMPLES = int(A[3]) if len(A) > 3 else 12
os.makedirs(OUT, exist_ok=True)

# x as a fraction of half the length; half width factor; then heights: sill, waist, shoulder, crown, hood, centre
SEDAN = [(1.0, .74, .27, .47, .60, .625, .635, .64), (.955, .88, .20, .50, .67, .715, .73, .735), (.82, .965, .17, .54, .76, .815, .82, .825),
         (.61, 1.0, .17, .58, .825, .885, .88, .885), (.40, .985, .17, .60, .86, .92, .93, .94), (.10, .98, .17, .61, .885, .93, .93, .93),
         (-.25, .985, .17, .62, .905, .945, .945, .945), (-.59, 1.0, .18, .64, .925, .97, .97, .97), (-.84, .965, .21, .65, .935, .98, .985, .985),
         (-.96, .90, .26, .63, .91, .96, .97, .975), (-1.0, .82, .34, .60, .84, .885, .905, .91)]
SPORT = [(1.0, .76, .18, .35, .47, .50, .51, .515), (.95, .90, .13, .41, .56, .60, .59, .585), (.82, .985, .13, .49, .68, .735, .675, .665),
         (.63, 1.0, .13, .55, .78, .835, .75, .735), (.42, .985, .13, .56, .785, .825, .80, .79), (.10, .955, .13, .56, .79, .82, .82, .82),
         (-.25, .97, .13, .60, .82, .855, .85, .85), (-.57, 1.0, .14, .66, .875, .91, .90, .90), (-.83, .985, .18, .66, .87, .90, .895, .895),
         (-.95, .94, .27, .65, .85, .875, .88, .885), (-1.0, .87, .35, .63, .81, .84, .85, .855)]
MID = [(1.0, .74, .17, .33, .43, .45, .455, .46), (.94, .89, .125, .39, .52, .555, .525, .52), (.82, .98, .12, .48, .65, .70, .59, .575),
       (.62, 1.0, .12, .56, .77, .83, .69, .665), (.44, .985, .12, .56, .765, .81, .74, .72), (.15, .95, .12, .56, .745, .79, .78, .77),
       (-.13, .955, .12, .60, .785, .82, .81, .80), (-.36, .985, .125, .66, .86, .885, .85, .84), (-.55, 1.0, .14, .70, .895, .92, .87, .86),
       (-.78, .98, .20, .70, .87, .89, .86, .85), (-.93, .93, .30, .68, .82, .845, .84, .835), (-1.0, .87, .38, .66, .78, .80, .805, .805)]
def lift(t, k, d): return [r[:2] + (r[2] + d,) + tuple(round(z * k + d, 3) for z in r[3:]) for r in t]

# cabin: x fraction, half width at the base, base z, half width at the roof, roof z (widths as a fraction of the half width)
def cabin(*rows): return rows
M = dict(
  sedan=dict(L=4.64, W=1.80, H=1.44, body=SEDAN, wx=(.61, -.59), R=.33, ww=.215, wheel='ten', paint='8f979f', doors=4,
    cab=cabin((.47, .80, .88, .70, .90), (.33, .84, .90, .675, 1.135), (.13, .86, .91, .655, 1.375), (-.10, .86, .92, .645, 1.44), (-.36, .85, .93, .625, 1.415), (-.63, .80, .95, .585, 1.235), (-.87, .72, .95, .53, .99)),
    ws=(.43, .155), rw=(-.43, -.80), side=(.33, -.03, -.40, -.60), grille='wide', lamp='slim', tail='wrap', trunk=True, chrome=True),
  ev=dict(L=4.68, W=1.85, H=1.43, body=SEDAN, wx=(.62, -.60), R=.34, ww=.225, wheel='aero', paint='e9eaec', doors=4,
    cab=cabin((.52, .80, .87, .70, .89), (.36, .84, .89, .675, 1.13), (.14, .86, .90, .65, 1.365), (-.10, .86, .92, .635, 1.43), (-.40, .85, .93, .61, 1.395), (-.70, .79, .95, .56, 1.20), (-.94, .70, .95, .50, .985)),
    ws=(.47, .165), rw=(-.42, -.86), side=(.36, -.03, -.40, -.62), grille='none', lamp='blade', tail='bar', trunk=True, flush=True),
  cross=dict(L=4.42, W=1.81, H=1.56, body=lift(SEDAN, 1.05, .05), wx=(.61, -.60), R=.35, ww=.22, wheel='five', paint='3f6478', doors=4, clad=True, rails=True, spoiler=True,
    cab=cabin((.47, .80, .97, .71, .99), (.33, .84, .99, .69, 1.24), (.12, .86, 1.0, .67, 1.485), (-.12, .86, 1.02, .66, 1.56), (-.45, .86, 1.03, .645, 1.535), (-.75, .83, 1.04, .61, 1.42), (-.95, .76, 1.03, .57, 1.08)),
    ws=(.43, .15), rw=(-.79, -.92), side=(.33, -.04, -.44, -.73), grille='hex', lamp='split', tail='bar'),
  suv=dict(L=4.58, W=1.85, H=1.66, body=lift(SEDAN, 1.10, .07), wx=(.60, -.60), R=.365, ww=.235, wheel='five', paint='5c6858', doors=4, clad=True, rails=True, spoiler=True,
    cab=cabin((.46, .81, 1.03, .73, 1.05), (.33, .85, 1.05, .71, 1.31), (.14, .87, 1.06, .69, 1.585), (-.10, .87, 1.08, .685, 1.66), (-.50, .87, 1.09, .675, 1.645), (-.82, .85, 1.10, .65, 1.56), (-.965, .80, 1.09, .62, 1.17)),
    ws=(.42, .165), rw=(-.855, -.945), side=(.33, -.04, -.44, -.79), grille='bars', lamp='slim', tail='wrap'),
  gt=dict(L=4.52, W=1.90, H=1.27, body=SPORT, wx=(.63, -.57), R=.345, ww=.265, wheel='twin', paint='b3121c', doors=2, sport=True,
    cab=cabin((.30, .77, .78, .65, .80), (.17, .80, .80, .62, 1.02), (.0, .81, .81, .595, 1.20), (-.20, .81, .83, .58, 1.27), (-.42, .80, .85, .55, 1.215), (-.66, .74, .87, .50, 1.05), (-.88, .64, .87, .45, .90)),
    ws=(.265, .015), rw=(-.38, -.78), side=(.17, -.36, None, -.55), grille='wide', lamp='blade', tail='slim', duck=True, trunk=True),
  coupe=dict(L=4.58, W=1.93, H=1.29, body=SPORT, wx=(.63, -.57), R=.35, ww=.285, wheel='five', paint='2f62a8', doors=2, sport=True,
    cab=cabin((.33, .77, .78, .65, .80), (.19, .80, .80, .62, 1.03), (.02, .81, .81, .60, 1.215), (-.18, .81, .83, .585, 1.29), (-.42, .80, .85, .56, 1.24), (-.68, .73, .87, .51, 1.05), (-.90, .62, .87, .45, .895)),
    ws=(.29, .035), rw=(-.38, -.80), side=(.19, -.34, None, -.54), grille='twin', lamp='split', tail='bar', wing=True, scoop=True, trunk=True),
  super=dict(L=4.56, W=1.98, H=1.16, body=MID, wx=(.62, -.55), R=.35, ww=.29, wheel='twin', paint='7f9a3a', doors=2, sport=True, mid=True,
    cab=cabin((.47, .70, .70, .60, .72), (.28, .78, .73, .60, .97), (.08, .80, .75, .57, 1.125), (-.12, .80, .78, .54, 1.16), (-.36, .75, .82, .48, 1.09), (-.60, .64, .82, .42, .97), (-.82, .54, .80, .36, .85)),
    ws=(.42, .075), rw=None, side=(.33, -.20, None, None), grille='super', lamp='blade', tail='slim', wing=True, scoop=True, louvre=True),
)[ID]
# Cabin colours match the first-person cabins (vehicles/cabin/everyday-cabin.js CABIN_THEMES):
# dash top, lower dash and doors, seat centre, bolsters, trim insert, roof lining.
M['inside'] = dict(
  sedan=('4a4541', 'c9bca6', 'cdc1ad', 'b9ab95', '7d5a41', 'd3ccbf'), ev=('59646a', 'cfd1cc', 'd9d8d2', 'b7bdbb', '94a3a3', 'dadad5'),
  cross=('3f4546', '94786a', '9b7f71', '4a4e4f', 'a9acaa', 'c8c3ba'), suv=('4b4e4a', '8f927f', 'b7a88d', '6f7365', 'a48f74', 'cbc6b8'),
  gt=('35332f', '8d6a53', '94765f', '7a5d4a', '8b8c8b', '4a443e'), coupe=('2e3338', '53667a', '5c7086', '30363c', '1b1d20', '3c4248'),
  super=('2b2a2c', '6d4245', '754a4c', '2c2b2d', '1b1d20', '38363a'))[ID]
build(ID, M, OUT, SHOTS, SAMPLES)
