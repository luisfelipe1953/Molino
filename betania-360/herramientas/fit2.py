import json, math, numpy as np
from scipy import ndimage as ndi
from scipy.optimize import minimize
exec(open('fitpano.py').read().split("def cost")[0].split("im=Image.open")[0])
gray=np.load('gray.npy'); W,H=6000,3000
EN=np.load('pts_en.npy'); E,N=EN[:,0],EN[:,1]
src=open('fitpano.py').read()
exec(src[src.index('def project'):src.index('best=None')])
x0=np.array(json.load(open('pano_params.json')))
steps=np.array([0.7,6,0.8,0.8,6,6])
best=None
for k in range(3):
    sim=[x0]+[x0+np.eye(6)[i]*steps[i]*(1 if k%2==0 else -1) for i in range(6)]
    r=minimize(cost,x0,method='Nelder-Mead',options=dict(maxiter=4000,initial_simplex=np.array(sim),xatol=0.005,fatol=1e-6))
    x0=r.x; print(k,np.round(r.x,3),r.fun)
json.dump(list(map(float,x0)),open('pano_params.json','w'))
