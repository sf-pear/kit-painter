# Third step: a clean eyeball, and plainer names. Makes 3.json from 2.json.
import os
from art import *
src=open(os.path.join(os.path.dirname(__file__),'build.py')).read(); s=src.index('def png('); exec(src[s:src.index('def resize(')])
text=open(WORK+'2.json').read(); k=json.loads(text); d=k['doc']; K='whites-veined:whites-white'
g,a=dec(base64.b64decode(k['pictures'][K].split(',')[1])); yy,xx=np.mgrid[:768,:768]
# The flat disc where the iris was: filled from the painted shading around it.
for cx in (322,446):
    m=np.hypot(yy-344,xx-cx)<20; g[m]=g[np.hypot(yy-344,xx-cx).round()==21].mean()
    for _ in range(4000):
        n=(np.roll(g,1,0)+np.roll(g,-1,0)+np.roll(g,1,1)+np.roll(g,-1,1))/4; g[m]=n[m]
k['pictures'][K]=png(g,a)
for p in d['parts']:
    if p['id']=='whites': p['name']='Eyeball'; p['options'][0]['name']='Natural'
    if p['id']=='pupils': p['name']='Pupil'
open(WORK+'3.json','w').write(json.dumps(k,separators=(',',':'),ensure_ascii=False)+('\n' if text.endswith('\n') else ''))
