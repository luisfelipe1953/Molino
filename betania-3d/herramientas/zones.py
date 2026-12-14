from PIL import Image; import numpy as np, colorsys
from scipy import ndimage as ndi
a=np.asarray(Image.open('PLANTA_GENERAL_BETANIA.jpg').convert('RGB')).astype(float)/255
r,g,b=a[...,0],a[...,1],a[...,2]
mx=a.max(-1); mn=a.min(-1); s=(mx-mn)/(mx+1e-6); v=mx
# hue
d=mx-mn+1e-6
h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
strong=(s>0.75)&(v>0.75)
def hm(lo,hi): return strong&(h>=lo)&(h<hi)
masks={'roja':hm(0,8)|hm(352,361),'naranja':hm(25,40),'amarilla':hm(52,64),'azul':hm(195,215),'morada':hm(262,280),'reservada':hm(295,318)}
out={}
for k,m in masks.items():
    m2=ndi.binary_dilation(m,iterations=2)
    f=ndi.binary_fill_holes(m2)
    region=f&~ndi.binary_dilation(m2,iterations=0) | f
    region=ndi.binary_opening(f,structure=np.ones((25,25)))
    out[k]=region
    print(k,m.sum(),region.sum())
np.savez_compressed('zones.npz',**out)
vis=np.zeros(a.shape[:2]+(3,),np.uint8)
cols={'roja':(220,0,0),'naranja':(240,140,0),'amarilla':(250,240,0),'azul':(0,140,250),'morada':(140,0,250),'reservada':(240,60,220)}
for k,m in out.items(): vis[m]=cols[k]
Image.fromarray(vis).resize((644,602)).save('zones_vis.png')
