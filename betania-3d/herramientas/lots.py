from PIL import Image; import numpy as np, json
from scipy import ndimage as ndi
im=Image.open('PLANTA_GENERAL_BETANIA.jpg').convert('RGB')
A=np.asarray(im).astype(int)
mn=A.min(-1); mx=A.max(-1)
af=A/255.; d=(af.max(-1)-af.min(-1))+1e-6
r,g,b=af[...,0],af[...,1],af[...,2]
h=np.where(af.max(-1)==r,((g-b)/d)%6,np.where(af.max(-1)==g,(b-r)/d+2,(r-g)/d+4))*60
s=(af.max(-1)-af.min(-1))/(af.max(-1)+1e-6)
colored=(s>0.6)&(af.max(-1)>0.55)
Z=dict(np.load('zones.npz'))
doubles=[(387,479),(530,622),(673,766),(817,909),(960,1052),(1103,1195),(1246,1338),(1389,1481),(1532,1624),(1675,1767)]
singles=[(281,336),(1831,1879)]
rows=[]
for y0,y1 in doubles:
    m=(y0+y1)//2; rows.append((y0,m,'N')); rows.append((m,y1,'S'))
for y0,y1 in singles: rows.append((y0,y1,'X'))
lots=[]
for (y0,y1,side) in rows:
    band=mn[y0+3:y1-2,400:2400]
    cov=(band<205).mean(0)
    xs=np.where(cov>0.85)[0]+400
    divs=[]
    for x in xs:
        if divs and x-divs[-1][-1]<=2: divs[-1].append(x)
        else: divs.append([x])
    dv=[(min(g),max(g)) for g in divs]
    for (a0,a1),(b0,b1) in zip(dv,dv[1:]):
        w=b0-a1
        if 14<=w<=42:
            inner=mn[y0+3:y1-2,a1+1:b0]
            wf=(inner>215).mean()
            if wf>0.28:
                cx=(a1+b0)/2; cy=(y0+y1)/2
                zone=None
                for k,mask in Z.items():
                    if mask[int(cy),int(cx)]: zone=k
                if zone is None: continue
                cc=colored[y0+3:y1-2,a1+3:b0-2].sum()
                lots.append(dict(x0=int(a1),x1=int(b0),y0=int(y0),y1=int(y1),side=side,zone=zone,col=int(cc),wf=round(float(wf),2)))
print(len(lots))
import collections
print(collections.Counter(l['zone'] for l in lots))
json.dump(lots,open('lots_raw.json','w'))
