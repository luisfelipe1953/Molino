import json, numpy as np, math, collections
L=json.load(open('lots_raw.json'))
rowsd=collections.defaultdict(list)
for l in L: rowsd[(l['y0'],l['y1'])].append(l)
for r in rowsd.values():
    r.sort(key=lambda c:c['x0'])
    for a,b in zip(r,r[1:]):
        gap=b['x0']-a['x1']
        if 0<gap<=8:
            m=(a['x1']+b['x0'])/2; a['x1']=m; b['x0']=m
M=np.array(json.load(open('georef.json'))['M']); Z=18
def ll(x,y):
    g=np.array([x,y,1.0])@M; n=2**Z*256
    lon=g[0]/n*360-180; lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*g[1]/n)))); return [round(lon,7),round(lat,7)]
S=2576/1988
labels_disp={1:(570,1437),2:(893,1435),3:(1275,1428),4:(571,1328),5:(896,1328),6:(1302,1328),7:(570,1217),8:(895,1217),9:(1302,1217),10:(570,1107),11:(895,1107),12:(1302,1107),13:(570,1003),14:(895,996),15:(1302,996),16:(1515,995),17:(698,887),18:(893,887),19:(1302,885),20:(1545,885),21:(1302,775),22:(1515,775),23:(912,655),24:(1302,665),25:(1515,665),26:(911,563),27:(1302,555),28:(1515,555),29:(1302,445),30:(1515,445),31:(1378,333),32:(1515,333),33:(1463,233)}
labels={k:(x*S,y*S) for k,(x,y) in labels_disp.items()}
doubles=[(387,479),(530,622),(673,766),(817,909),(960,1052),(1103,1195),(1246,1338),(1389,1481),(1532,1624),(1675,1767)]
def band_of(l):
    for b in doubles:
        if b[0]<=l['y0']<b[1]: return b
    return (l['y0'],l['y1'])
# cluster
groups=collections.defaultdict(list)
for l in L: groups[band_of(l)].append(l)
manz=[]
for b,cells in groups.items():
    cells.sort(key=lambda c:c['x0'])
    clusters=[]
    for c in cells:
        for cl in clusters:
            if any(c['x0']<=d['x1']+4 and d['x0']<=c['x1']+4 for d in cl) : cl.append(c); break
        else: clusters.append([c])
    # merge clusters that overlap in x range (N and S rows)
    merged=True
    while merged:
        merged=False
        for i in range(len(clusters)):
            for j in range(i+1,len(clusters)):
                a0=min(c['x0'] for c in clusters[i]);a1=max(c['x1'] for c in clusters[i])
                b0=min(c['x0'] for c in clusters[j]);b1=max(c['x1'] for c in clusters[j])
                if a0<=b1+4 and b0<=a1+4:
                    clusters[i]+=clusters[j]; del clusters[j]; merged=True; break
            if merged: break
    for cl in clusters: manz.append((b,cl))
print('clusters',len(manz))
# assign labels
out=[]; unassigned=[]
byman=collections.defaultdict(list)
for b,cl in manz:
    x0=min(c['x0'] for c in cl);x1=max(c['x1'] for c in cl)
    cand=[k for k,(x,y) in labels.items() if x0-30<=x<=x1+30 and b[0]-40<=y<=b[1]+40]
    if len(cand)!=1:
        # nearest by center
        cx=(x0+x1)/2; cy=(b[0]+b[1])/2
        cand=sorted(cand or labels, key=lambda k:(labels[k][0]-cx)**2+(labels[k][1]-cy)**2)[:1]
        unassigned.append((b,x0,x1,cand))
    byman[cand[0]]+=cl
for m,cl in byman.items():
    S_=sorted([c for c in cl if c['side'] in ('S',)],key=lambda c:c['x0'])
    N_=sorted([c for c in cl if c['side']=='N'],key=lambda c:-c['x0'])
    X_=sorted([c for c in cl if c['side']=='X'],key=lambda c:c['x0'])
    if not S_ and N_: N_=sorted(N_,key=lambda c:c['x0'])  # single row only N: number L->R
    seq=X_+S_+N_
    for i,c in enumerate(seq,1):
        c['manzana']=m; c['lote']=i; out.append(c)
print('unassigned/ambiguous',unassigned)
cnt=collections.Counter(c['manzana'] for c in out)
print(sorted(cnt.items()))
dup=[k for k,v in collections.Counter((c['manzana']) for b,cl in manz for c in cl[:1]).items() if v>1]
print('manzanas with >1 cluster',dup)
zonename={'roja':'Etapa roja','azul':'Etapa azul','amarilla':'Etapa amarilla','morada':'Etapa morada','naranja':'Etapa naranja','reservada':'Zona reservada'}
feats=[]
for c in sorted(out,key=lambda c:(c['manzana'],c['lote'])):
    est='reservado' if c['zone']=='reservada' else ('vendido' if c['col']>30 else 'disponible')
    tipo='local' if c['manzana'] in (1,2) else 'vivienda'
    poly=[ll(c['x0'],c['y0']),ll(c['x1'],c['y0']),ll(c['x1'],c['y1']),ll(c['x0'],c['y1']),ll(c['x0'],c['y0'])]
    frente=round((c['x1']-c['x0'])*0.2797,1); fondo=round((c['y1']-c['y0'])*0.2812,1)
    feats.append(dict(type='Feature',properties=dict(id=f"M{c['manzana']:02d}-L{c['lote']:02d}",manzana=c['manzana'],lote=c['lote'],zona=c['zone'],zona_nombre=zonename[c['zone']],estado=est,tipo=tipo,frente_m=frente,fondo_m=fondo,px=[c['x0'],c['y0'],c['x1'],c['y1']]),geometry=dict(type='Polygon',coordinates=[poly])))
gj=dict(type='FeatureCollection',features=feats)
json.dump(gj,open('lotes_betania.geojson','w'),ensure_ascii=False)
print(len(feats), collections.Counter(f['properties']['estado'] for f in feats), collections.Counter(f['properties']['tipo'] for f in feats))
# plan rectangle
tl=ll(0,0); br=ll(2576,2409); print('plan rect', tl, br)
json.dump(dict(west=tl[0],north=tl[1],east=br[0],south=br[1]),open('plan_rect.json','w'))
