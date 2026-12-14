import json, math, sys, numpy as np
from PIL import Image, ImageDraw
src=open('fitpano.py').read()
exec(src[src.index('M=np.array'):src.index('segs=')])
lat0,lon0=3.224588798,-76.558197361
kx=111320*math.cos(math.radians(lat0)); ky=110574
p=json.load(open(sys.argv[1]))
# render a rectilinear (gnomonic) downward view of the pano centered at nadir, using pano sampling
pano=np.asarray(Image.open('/mnt/user-data/uploads/DJI_20260626094707_0031_D.JPG').convert('RGB').resize((8000,4000)))
H,W=pano.shape[:2]
S=1400; half=420.0  # meters half-extent on ground plane
h=p[1]
ys,xs=np.mgrid[0:S,0:S]
E=(xs/S*2-1)*half; N=-(ys/S*2-1)*half
exec(src[src.index('def project'):src.index('def cost')])
u,v=project(p,E.ravel()+p[4],N.ravel()+p[5],W,H)  # world E,N such that drone-relative = E,N
img=pano[np.clip(v.astype(int),0,H-1),np.clip(u.astype(int),0,W-1)].reshape(S,S,3)
im=Image.fromarray(img); d=ImageDraw.Draw(im)
def toimg(lon,lat):
    e=(lon-lon0)*kx-p[4]; n=(lat-lat0)*ky-p[5]
    return ((e/half+1)/2*S, (1-n/half)/2*S)
streets=[('D',1809,560,1880),('E',1649.5,600,1930),('F',1506.5,620,1950),('G',1363.5,620,1960),('H',1220.5,900,2000),('I',1077.5,1424,2070),('J',933.5,1424,2120),('K',791,960,2160),('L',650,1424,2200)]
for name,y,xa,xb in streets: d.line([toimg(*ll(xa,y)),toimg(*ll(xb,y))],fill=(255,0,255),width=2)
for x,ya,yb in [(948,1230,1809),(1423.75,640,1820),(1896,640,1240)]:
    d.line([toimg(*ll(x,ya)),toimg(*ll(x,yb))],fill=(0,255,255),width=2)
im.save(sys.argv[2])
