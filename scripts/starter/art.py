# Reading the pictures of the starter kit. Used by build.py and globe.py; make-starter.mjs runs them.
import json,base64,subprocess,sys,numpy as np
# The folder with the painted layers, and the folder the kit is made in.
L,WORK=[p.rstrip('/')+'/' for p in sys.argv[1:3]]
kit=json.load(open(WORK+'1.json'))
def dec(data,size=None):
    cmd=['magick','png:-','-alpha','on','-colorspace','sRGB']
    w,h=map(int,subprocess.run(['magick','identify','-format','%w %h','png:-'],input=data,capture_output=True,check=True).stdout.split())
    raw=subprocess.run(['magick','png:-','-alpha','on','-depth','8','rgba:-'],input=data,capture_output=True,check=True).stdout
    a=np.frombuffer(raw,np.uint8).reshape(h,w,4).astype(np.float64); return a[...,0].copy(),a[...,3].copy()/255
def old(k): return dec(base64.b64decode(kit['pictures'][k].split(',')[1]))
def new(n): return dec(open(L+n+'.png','rb').read())
def flood(free):
    ext=np.zeros_like(free); ext[0,:]=free[0,:]; ext[-1,:]=free[-1,:]; ext[:,0]=free[:,0]; ext[:,-1]=free[:,-1]
    while True:
        n=ext.copy(); n[1:]|=ext[:-1]; n[:-1]|=ext[1:]; n[:,1:]|=ext[:,:-1]; n[:,:-1]|=ext[:,1:]; n&=free
        if (n==ext).all(): return ext
        ext=n
def biggest(m):
    m=m.copy(); best=np.zeros_like(m)
    while m.any():
        y,x=np.argwhere(m)[0]; seed=np.zeros_like(m); seed[y,x]=True
        while True:
            n=seed.copy(); n[1:]|=seed[:-1]; n[:-1]|=seed[1:]; n[:,1:]|=seed[:,:-1]; n[:,:-1]|=seed[:,1:]; n&=m
            if (n==seed).all(): break
            seed=n
        m&=~seed
        if seed.sum()>best.sum(): best=seed
    return best
def inside(a,t=.25):
    free=a<t; i=free&~flood(free); return np.hstack([biggest(i[:,:384]),biggest(i[:,384:])])
