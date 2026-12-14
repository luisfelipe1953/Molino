import json, math, numpy as np
from PIL import Image
yaw,h,tn,te,de,dn=json.load(open('pano_params.json'))
lat0,lon0=3.224588798,-76.558197361
kx=111320*math.cos(math.radians(lat0)); ky=110574
def to3(lon,lat):
    e=(lon-lon0)*kx-de; n=(lat-lat0)*ky-dn; z=-h
    a=math.radians(tn); b=math.radians(te)
    n,z=n*math.cos(a)-z*math.sin(a), n*math.sin(a)+z*math.cos(a)
    e,z=e*math.cos(b)-z*math.sin(b), e*math.sin(b)+z*math.cos(b)
    Y=math.radians(yaw)
    return [round(n*math.cos(Y)+e*math.sin(Y),2), round(z,2), round(e*math.cos(Y)-n*math.sin(Y),2)]
g=json.load(open('/home/claude/betania-3d/lotes_betania.geojson'))
NB={387,530,673,817,960,1103,1246,1389,1532,1675}
out=[]
for f in g['features']:
    p=f['properties']; x0,y0,x1,y1=p['px']
    c=f['geometry']['coordinates'][0][:4]  # NW, NE, SE, SW (px order x0y0,x1y0,x1y1,x0y1)
    if y0 in NB: frente='N'
    elif y0==281: frente='S'
    elif y0==1831: frente='N'
    else: frente='S'
    out.append(dict(id=p['id'],m=p['manzana'],l=p['lote'],z=p['zona'],e=p['estado'],t=p['tipo'],f=p['frente_m'],fr=frente,
                    c=[to3(*q) for q in c]))
js='window.BETANIA_360='+json.dumps(dict(lotes=out,yaw=round(yaw,3),sol=[0.345,0.785,0.515],fecha='2026-06-26'),separators=(',',':'))+';\n'
open('/home/claude/betania-360/data360.js','w').write(js)
print(len(out), out[0])
# sun direction from pano (approx)
sol_az, sol_el = 54.7, 51.7
a=math.radians(sol_az-yaw); el=math.radians(sol_el)
print('sun', [round(math.cos(el)*math.cos(a),3), round(math.sin(el),3), round(math.cos(el)*math.sin(a),3)])
import sys
if 0: im=Image.open('/mnt/user-data/uploads/DJI_20260626094707_0031_D.JPG').convert('RGB')
if 0: im.resize((8192,4096),Image.LANCZOS).save('/home/claude/betania-360/img/pano_8k.jpg',quality=84,optimize=True,progressive=True)
if 0: im.resize((4096,2048),Image.LANCZOS).save('/home/claude/betania-360/img/pano_4k.jpg',quality=84,optimize=True,progressive=True)
