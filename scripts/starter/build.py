# Second step: the eyes taken apart, ears, beards, face lines and freckles added to 1.json. Makes 2.json.
import copy
from art import *
def png(g,a):
    a8=np.clip(np.round(a*255),0,255).astype(np.uint8); g8=np.clip(np.round(g),0,255).astype(np.uint8); g8[a8==0]=0
    raw=np.dstack([g8,a8]).tobytes(); h,w=g8.shape
    out=subprocess.run(['magick','-size',f'{w}x{h}','-depth','8','graya:-','-strip','-define','png:compression-level=9','png:-'],input=raw,capture_output=True,check=True).stdout
    return 'data:image/png;base64,'+base64.b64encode(out).decode()
def resize(g,a,w,h):
    raw=np.dstack([g,g,g,a*255]).round().clip(0,255).astype(np.uint8).tobytes()
    r=subprocess.run(['magick','-size',f'{g.shape[1]}x{g.shape[0]}','-depth','8','rgba:-','-resize',f'{w}x{h}!','-depth','8','rgba:-'],input=raw,capture_output=True,check=True).stdout
    r=np.frombuffer(r,np.uint8).reshape(h,w,4).astype(float); return r[...,0],r[...,3]/255
def place(cg,ca,g,a,x,y):
    h,w=g.shape; s=(slice(y,y+h),slice(x,x+w)); b=ca[s]; o=a+b*(1-a)
    cg[s]=np.where(o>0,(g*a+cg[s]*b*(1-a))/np.maximum(o,1e-6),0); ca[s]=o
def blur(m,n):
    k=np.ones(2*n+1)/(2*n+1)
    return np.apply_along_axis(np.convolve,1,np.apply_along_axis(np.convolve,0,m.astype(float),k,'same'),k,'same')
EYES=(322,446); CY=344; SIZE=104
def eyes(g,a,mirror):
    G,A=np.zeros((768,768)),np.zeros((768,768)); s=resize(g,a,SIZE,SIZE)
    for i,cx in enumerate(EYES):
        q=[v[:,::-1] for v in s] if mirror and i else s
        place(G,A,*q,cx-SIZE//2,CY-SIZE//2)
    return G,A
def ball(g,a,scale,dy=0):
    n=round(512*scale); G,A=np.zeros((512,512)),np.zeros((512,512)); o=(512-n)//2; place(G,A,*resize(g,a,n,n),o,o+dy); return G,A
IRIS=.80
yy,xx=np.mgrid[:512,:512].astype(float)
def at(v,y,x): return v[np.clip(np.round(y),0,511).astype(int),np.clip(np.round(x),0,511).astype(int)]
pic={}
g,a=new('eyeball_globe'); pic['w']=eyes(*ball(g,a,.74),False)
g,a=new('iris_color_painted'); dg,da=new('iris_detail_painted')
ys,xs=np.where(a>.5); cy,cx=(ys.min()+ys.max())/2,(xs.min()+xs.max())/2; r=np.hypot(yy-cy,xx-cx); R=(xs.max()-xs.min())/2
# The shine's hole: the painted iris from the other side. The pupil's hole: the painted ring next to it, mirrored inward.
hole=(a<.98)&(r<R-4); mg,ma=at(g,yy,2*cx-xx),at(a,yy,2*cx-xx); use=hole&(ma>.98); g[use]=mg[use]; a[use]=1
solid=np.array([np.mean(a[(r>=q)&(r<q+1)]>.97) for q in range(int(R))]); r0=next(q for q in range(20,int(R)) if solid[q:q+4].min()>.9)+2
inn=r<r0; rr=r0+(r0-r)*.6; k=np.where(r>0,rr/np.maximum(r,1e-6),0)
g=np.where(inn,at(g,cy+(yy-cy)*k,np.where(r>0,cx+(xx-cx)*k,cx+rr)),g); a=np.where(inn,1,a)
print('iris centre',cx,cy,'r',R,'hole r',r0); pic['i']=eyes(*ball(g,a,IRIS),False)
dark=da*(dg<128); dark=np.maximum(dark,at(dark,yy,2*cx-xx)); pic['p']=eyes(*ball(np.full((512,512),76.),dark,IRIS),False)
pic['s']=eyes(*ball(np.full((512,512),252.),da*(dg>=128),IRIS),False)
lids=[('almond2','Soft almond','almond'),('hooded','Hooded','hooded'),('monolid2','Soft monolid','monolid')]
for i,_,n in lids: pic['l'+i]=eyes(*new(f'lid_p_{n}_lids'),True); g,a=new(f'lid_p_{n}_mask'); pic['o'+i]=eyes(np.full((512,512),255.),a,True)
for n in('almond','soft','sharp','monolid'):
    g,a=old(f'eyes-{n}:eyes-lids'); m=np.clip(blur(inside(a),1)*3,0,1); pic['o'+n]=(np.full((768,768),255.),m)
g,a=new('lashes_dramatic'); G,A=np.zeros((560,560)),np.zeros((560,560)); s=resize(g,a,520,520); place(G,A,*s,14,0)  # room on every side, moved up as its maker did
big=(np.zeros((640,640)),np.zeros((640,640))); place(*big,*s,64-10,64-56)
G,A=np.zeros((768,768)),np.zeros((768,768)); s=resize(*big,130,130)
for i,c in enumerate(EYES): place(G,A,*([v[:,::-1] for v in s] if i else s),c-65,CY-65)
pic['lash']=(G,A)
def tidy(g,a):
    core=blur(a>.3,3)>.75; near=blur(core,6)>.02; return g,a*np.clip(blur(near,1),0,1)
pic['beard']=tidy(*new('beard_full_painted')); pic['ep']=tidy(*new('ears_pointed_painted'))
g,a=pic['ep']; a[:255]=0; a[440:]=0
g,a=new('ears_human'); pic['eh']=(g,a)
pic['age']=new('age_weathered_painted')
for n in('light','full'): g,a=new('freckles_'+n); print(n,g.shape,np.percentile(g[a>.1],[5,50,95]),a.max()); pic['f'+n]=(g,a)
for n in('bold_straight','bushy_untamed','strong_angular','full_natural'):
    g,a=new('brows_'+n); w=232; h=round(g.shape[0]*w/g.shape[1]); G,A=np.zeros((768,768)),np.zeros((768,768)); place(G,A,*resize(g,a,w,h),384-w//2,304-h//2); pic['b'+n]=(G,A)
d=copy.deepcopy(kit); doc=d['doc']; P=d['pictures']; parts={p['id']:p for p in doc['parts']}
G='Eyes'; o=lambda i,n:{'id':i,'name':n}
def put(opt,layer,key): P[f'{opt}:{layer}']=png(*pic[key])
for f in('oval','angular','round'): P[f'face-{f}:face-skin']=png(*new(f'face_{f}_noears'))
clip={'clip':'lids-opening'}
new_parts={
 'ears':{'id':'ears','name':'Ears','layers':[{'id':'ears-skin','name':'Skin','material':'skin'}],'options':[o('ears-human','Human'),o('ears-pointed','Pointed')]},
 'whites':{'id':'whites','name':'Eye whites','group':G,'layers':[{'id':'whites-white','name':'White','material':'whites','colour':'#ece6e0',**clip}],'options':[o('whites-veined','Eyeball')]},
 'iris':{'id':'iris','name':'Iris','group':G,'layers':[{'id':'iris-iris','name':'Iris','material':'eyes',**clip}],'options':[o('iris-painted','Iris')]},
 'pupils':{'id':'pupils','name':'Pupils','group':G,'layers':[{'id':'pupils-pupil','name':'Pupil','material':'pupil','colour':'#120e12',**clip}],'options':[o('pupils-round','Round')]},
 'shine':{'id':'shine','name':'Eye shine','group':G,'canBeEmpty':True,'layers':[{'id':'shine-shine','name':'Shine','material':'plain',**clip}],'options':[o('shine-spot','Spot')]},
 'eyes':{'id':'eyes','name':'Eyelids','group':G,'layers':[{'id':'lids-opening','name':'Opening','material':'plain','mask':True},{'id':'eyes-lids','name':'Lids','material':'skin'}],'options':parts['eyes']['options']+[o('eyes-'+i,n) for i,n,_ in lids]},
 'lashes':{'id':'lashes','name':'Eyelashes','group':G,'canBeEmpty':True,'layers':[{'id':'lashes-lashes','name':'Lashes','material':'ink'}],'options':[o('lashes-dramatic','Dramatic')]},
 'age':{'id':'age','name':'Face lines','many':True,'fades':True,'layers':[{'id':'age-skin','name':'Skin','material':'skin'}],'options':[o('age-weathered','Weathered')]},
 'freckles':{'id':'freckles','name':'Freckles','many':True,'fades':True,'layers':[{'id':'freckles-shadow','name':'Shadow','material':'shadow'}],'options':[o('freckles-light','Light'),o('freckles-full','Full')]},
}
put('ears-human','ears-skin','eh'); put('ears-pointed','ears-skin','ep'); put('whites-veined','whites-white','w'); put('iris-painted','iris-iris','i'); put('pupils-round','pupils-pupil','p'); put('shine-spot','shine-shine','s')
for n in('almond','soft','sharp','monolid')+tuple(i for i,_,_ in lids): put('eyes-'+n,'lids-opening','o'+n)
for i,_,_ in lids: put('eyes-'+i,'eyes-lids','l'+i)
put('lashes-dramatic','lashes-lashes','lash'); put('age-weathered','age-skin','age'); put('freckles-light','freckles-shadow','flight'); put('freckles-full','freckles-shadow','ffull')
parts['beard']['layers'][0]['material']='beard'; parts['beard']['options'].append(o('beard-full','Full beard')); put('beard-full','beard-hair','beard')
for n,t in(('full_natural','Full natural'),('strong_angular','Strong angular'),('bushy_untamed','Bushy'),('bold_straight','Bold straight')): parts['brows']['options'].append(o('brows-'+n.split('_')[0],t)); put('brows-'+n.split('_')[0],'brows-hair','b'+n)
for k in('eyeball-painted:eyeball-whites','eyeball-painted:eyeball-iris'): del P[k]
parts.update(new_parts)
doc['parts']=[parts[i] for i in('face','ears','whites','iris','pupils','shine','eyes','lashes','brows','nose','mouth','beard','age','freckles','tattoos','hair','accessories')]
doc['stack']=['hair-back','ears-skin','face-skin','age-skin','freckles-shadow','tattoos-ink','nose-shadow','beard-hair','mouth-lips','accessories-colour','whites-white','iris-iris','pupils-pupil','shine-shine','lids-opening','eyes-lids','lashes-lashes','brows-hair','hair-front']
doc['character']['picks'].update({'lashes':None,'age':[],'freckles':[]})
# The grey the eyebrows are lightened to, with Levels.
TARGET=108
doc['levels']={}
for op in parts['brows']['options']:
    k=op['id']+':brows-hair'; g,a=dec(base64.b64decode(P[k].split(',')[1])); m=np.median(g[a>.6]); gm=round(float(np.log(m/255)/np.log(TARGET/255)),2); doc['levels'][k]={'black':0,'white':255,'gamma':gm}; print(op['name'],m,gm)
json.dump(d,open(WORK+'2.json','w'),separators=(',',':'))
