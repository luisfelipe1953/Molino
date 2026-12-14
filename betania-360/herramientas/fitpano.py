import json, math, numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.optimize import minimize
im=Image.open('/mnt/user-data/uploads/DJI_20260626094707_0031_D.JPG').convert('RGB').resize((6000,3000),Image.BILINEAR)
a=np.asarray(im).astype(np.float32)/255
mx=a.max(-1); mn=a.min(-1); sat=(mx-mn)/(mx+1e-6)
gray=((sat<0.18)&(mx>0.42)&(mx<0.9)).astype(np.float32)
gray=ndi.gaussian_filter(gray,3)
np.save('gray.npy',gray)
W,H=6000,3000
M=np.array(json.load(open('/home/claude/geo/georef.json'))['M'])
def ll(x,y):
    g=np.array([x,y,1.0])@M; n=2**18*256
    return g[0]/n*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*g[1]/n))))
segs=[((900,1220.5),(1420,1220.5)),((620,1363.5),(1420,1363.5)),((620,1506.5),(1420,1506.5)),((600,1649.5),(1420,1649.5)),((560,1809),(1420,1809)),((948,1230),(948,1800)),((1423.75,1230),(1423.75,1800))]
P=[]
for (x0,y0),(x1,y1) in segs:
    for t in np.linspace(0,1,80): P.append(ll(x0+(x1-x0)*t,y0+(y1-y0)*t))
P=np.array(P)
lat0,lon0=3.224588798,-76.558197361
kx=111320*math.cos(math.radians(lat0)); ky=110574
E=(P[:,0]-lon0)*kx; N=(P[:,1]-lat0)*ky
np.save('pts_en.npy',np.stack([E,N],1))
def project(params,E,N,W=W,H=H):
    yaw,h,tn,te,de,dn=params
    e=E-de; n=N-dn; z=-h*np.ones_like(e)
    a_=math.radians(tn); b_=math.radians(te)
    n,z=n*math.cos(a_)-z*math.sin(a_), n*math.sin(a_)+z*math.cos(a_)
    e,z=e*math.cos(b_)-z*math.sin(b_), e*math.sin(b_)+z*math.cos(b_)
    az=np.degrees(np.arctan2(e,n)); el=np.degrees(np.arctan2(z,np.hypot(e,n)))
    u=((az-yaw)/360+0.5)%1*W; v=(90-el)/180*H
    return u,v
def cost(p):
    u,v=project(p,E,N)
    return -ndi.map_coordinates(gray,[v,u],order=1,mode='nearest').mean()
best=None
for yaw in np.arange(-6,8,1.0):
  for h in (235,245,252,260,270):
    c=cost([yaw,h,0,0,0,0])
    if best is None or c<best[0]: best=(c,[yaw,h,0,0,0,0])
print('grid',best)
r=minimize(cost,best[1],method='Nelder-Mead',options=dict(maxiter=3000,xatol=0.01,fatol=1e-5,initial_simplex=None))
print(r.x, r.fun, 'start', cost([1.2,252.4,0,0,0,0]))
json.dump(list(map(float,r.x)),open('pano_params.json','w'))
