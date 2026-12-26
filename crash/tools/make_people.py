"""Builds the spectators (js/people-model.js, models/p0..5.webp) from MakeHuman's data folder (body, skins, clothes, hair, skeleton).
Usage: make_people.py <makehuman/data> <crash/>   Needs bpy, numpy, Pillow."""
import sys,json,base64,re,io,os,numpy as np,bpy
from PIL import Image,ImageFilter
from mathutils import kdtree
D,O=sys.argv[-2:]; D+='/'; b64=lambda a:base64.b64encode(a.tobytes()).decode()
B=np.load(D+'3dobjs/base.npz'); T=np.load(D+'targets.npz'); base=B['coord'].astype(np.float64)
names=re.split(rb'(?=joint-|helper-|body)',B['fgstr'].tobytes()) # group names run together; the index array cuts them
gi=list(B['fgidx'])+[len(B['fgstr'])]; gn=[B['fgstr'].tobytes()[gi[i]:gi[i+1]].decode() for i in range(len(gi)-1)]
SK=json.load(open(D+'rigs/default.mhskel')); W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
BN=['pelvis','spine','chest','neck','head']+[b+s for s in 'LR' for b in ['clav','uarm','farm','hand','thigh','shin','foot']]
def red(b): # which of the 19 bones a full-rig bone belongs to
    p=SK['bones'][b]['parent']; s=b[-1] if b[-2:] in('.L','.R') else ''; n=b.split('.')[0]
    if n in('root','pelvis'): return 'pelvis'
    if n in('spine05','spine04','spine03'): return 'spine'
    if n in('spine02','spine01','breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n=='head': return 'head'
    for k,v in [('clavicle','clav'),('shoulder01','clav'),('upperarm','uarm'),('lowerarm','farm'),('wrist','hand'),('upperleg','thigh'),('lowerleg','shin'),('foot','foot')]:
        if n.startswith(k): return v+s
    return red(p)
WM=np.zeros((len(base),19))
for b,l in W.items():
    j=BN.index(red(b))
    for v,w in l: WM[v,j]+=w
WM/=np.maximum(WM.sum(1,keepdims=True),1e-9)
HEAD={'pelvis':'root','spine':'spine04','chest':'spine02','neck':'neck01','head':'head'}
for s in 'LR': HEAD.update({'clav'+s:'clavicle.'+s,'uarm'+s:'upperarm01.'+s,'farm'+s:'lowerarm01.'+s,'hand'+s:'wrist.'+s,'thigh'+s:'upperleg01.'+s,'shin'+s:'lowerleg01.'+s,'foot'+s:'foot.'+s})
def tgt(V,n,k=1):
    n='targets/'+n
    if n+'.index' not in T.files: print('no target',n); return
    V[T[n+'.index']]+=T[n+'.vector'].astype(np.float64)*(1e-3 if T[n+'.vector'].dtype.kind=='i' else 1)*k
def clo(path):
    L=open(path).read().split('\n'); sc=[(0,0,1)]*3; R=[]; dl=[]; m=0; mat=None
    for l in L:
        w=l.split()
        if not w or w[0][0]=='#': continue
        if w[0] in('x_scale','y_scale','z_scale'): sc['xyz'.index(w[0][0])]=(int(w[1]),int(w[2]),float(w[3])); continue
        if w[0]=='material': mat=w[1]
        if w[0]=='verts': m=1; continue
        if w[0]=='delete_verts': m=2; continue
        if m==1 and w[0].lstrip('-').isdigit(): R.append((int(w[0]),0,0,1,0,0,0,0,0) if len(w)==1 else tuple(int(x) for x in w[:3])+tuple(float(x) for x in w[3:9]))
        elif m==2:
            i=0
            while i<len(w):
                if i+2<len(w) and w[i+1]=='-': dl+=range(int(w[i]),int(w[i+2])+1); i+=3
                else: dl.append(int(w[i])); i+=1
    return sc,np.array(R),dl,mat
def fit(V,path):
    sc,R,dl,mat=clo(path); I=R[:,:3].astype(int); w=R[:,3:6]; S=np.array([abs(V[a][k]-V[b][k])/d if a!=b else 1 for k,(a,b,d) in enumerate(sc)])
    P=(V[I]*w[...,None]).sum(1)+R[:,6:9]*S; K=np.maximum((WM[I]*w[...,None]).sum(1),0); K/=np.maximum(K.sum(1,keepdims=True),1e-9); return P,K,dl,mat
def tex(d,mat):
    f=os.path.normpath(d+'/'+mat)
    for l in open(f):
        if l.startswith('diffuseTexture'): return os.path.join(os.path.dirname(f),l.split()[1])
def part(P,F,FU,UV,K,box,ratio):
    """decimate one part; returns position, normal, uv (in the sheet), 4 bones, 4 weights, triangles"""
    me=bpy.data.meshes.new('m'); T_=[]; U_=[]
    for f,u in zip(F,FU):
        for a in ([0,1,2],[0,2,3]):
            if len({f[i] for i in a})==3: T_.append([int(f[i]) for i in a]); U_+= [UV[u[i]] for i in a]
    used=np.unique(np.array(T_)); mp=np.full(len(P),-1); mp[used]=np.arange(len(used)); T_=mp[np.array(T_)]
    me.from_pydata(P[used].tolist(),[],T_.tolist()); uv=me.uv_layers.new(name='u'); uv.data.foreach_set('uv',np.array(U_,np.float32).ravel()); me.update()
    n0=np.empty(len(used)*3,np.float32); me.vertices.foreach_get('normal',n0); n0=n0.reshape(-1,3); kd=kdtree.KDTree(len(used)); [kd.insert(p,i) for i,p in enumerate(P[used])]; kd.balance()
    o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o)
    if ratio<1: m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio
    bpy.context.view_layer.update(); e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); nl=len(e.loops)
    v=np.empty(len(e.vertices)*3,np.float32); e.vertices.foreach_get('co',v); v=v.reshape(-1,3); li=np.empty(nl,np.int32); e.loops.foreach_get('vertex_index',li); u=np.empty(nl*2,np.float32); e.uv_layers.active.data.foreach_get('uv',u); u=u.reshape(-1,2); t=np.empty(len(e.loop_triangles)*3,np.int32); e.loop_triangles.foreach_get('loops',t)
    near=np.array([kd.find(p)[1] for p in v]); uu=np.clip(u,.004,.996); uu=np.c_[box[0]+uu[:,0]*box[2],box[1]+(1-uu[:,1])*box[2]]
    key=np.c_[li,np.round(uu*4096).astype(int)]; _,f,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); q=near[li[f]]; k=K[used][q]; o4=np.argsort(-k,1)[:,:4]; w4=np.take_along_axis(k,o4,1); w4/=w4.sum(1,keepdims=True)
    out=(v[li[f]],n0[q],uu[f],o4,w4,inv[t]); bpy.data.objects.remove(o); return out
HATS=(2,3); SHIRT=(.195,.195,.5,.202,.211,.206) # how far down the sheet the part that takes each person's own colour goes
CH=[ # sex, age, build, race, skin picture, clothes, shoes, hair, hair colour
 ('male','young','averagemuscle-averageweight','caucasian','young_lightskinned_male_diffuse','male_casualsuit04','shoes02','short02',(1,1,1)),
 ('male','young','averagemuscle-averageweight','african','young_darkskinned_male_diffuse','male_casualsuit02','shoes06','short03',(.42,.38,.36)),
 ('male','old','averagemuscle-maxweight','caucasian','old_lightskinned_male_diffuse','male_worksuit01','shoes04','short04',(1.5,1.5,1.55)),
 ('male','young','minmuscle-averageweight','asian','young_lightskinned_male_diffuse2','male_casualsuit06','shoes05','short01',(.6,.6,.6)),
 ('female','young','averagemuscle-averageweight','caucasian','young_lightskinned_female_diffuse','female_casualsuit01','shoes03','ponytail01',(1,1,1)),
 ('female','young','averagemuscle-averageweight','african','middleage_darkskinned_female_diffuse','female_casualsuit02','shoes01','bob02',(.24,.19,.15))]
out=[]
for ci,(sex,age,bld,race,skin,cl,sh,hr,hc) in enumerate(CH):
    V=base.copy(); tgt(V,f'macrodetails/universal-{sex}-{age}-{bld}'); tgt(V,f'macrodetails/{race}-{sex}-{age}')
    P=[]; dl=set(); ims=[]
    for d,n,box,r in [('clothes',cl,(0,0,.5),1),('clothes',sh,(0,.5,.25),1),*([] if ci in HATS else [('hair',hr,(.5,.5,.5),1)]),('eyes','low-poly',(.25,.5,.25),1)]+([('clothes','fedora01',(0,.75,.25),1)] if ci in HATS else []):
        dd=D+d+'/'+n; c=sorted(f for f in os.listdir(dd) if f.endswith('.mhclo'))[0]; p,k,x,mat=fit(V,dd+'/'+c); dl|=set(x) if d=='clothes' else set(); z=np.load(dd+'/'+sorted(f for f in os.listdir(dd) if f.endswith('.npz'))[0]); P.append((p,z['fvert'],z['fuvs'],z['texco'],k,box,d,n)); ims.append((Image.open(tex(dd,mat)).convert('RGBA'),box,d))
        if len(z['coord'])!=len(p): print('count?',n,len(z['coord']),len(p))
    ims.append((Image.open(D+f'skins/textures/{skin}.png').convert('RGBA'),(.5,0,.5),'skin')); keep=np.ones(len(V),bool); keep[list(dl)]=0; F=B['fvert']; bod=np.array([gn[g]=='body' for g in B['group']]); m=bod&keep[F].all(1); P.append((V,F[m],B['fuvs'][m],B['texco'],WM,(.5,0,.5),'skin','body'))
    A=Image.new('RGBA',(1024,1024),(60,45,38,255))
    for im,b,d in ims:
        s=int(b[2]*1024); im=im.resize((s,s),Image.LANCZOS); a=np.array(im).astype(np.float32)
        if d=='hair': a[...,:3]*=hc; al=a[...,3:]/255; mean=(a[...,:3]*al).sum((0,1))/max(al.sum(),1); a[...,:3]=a[...,:3]*al+mean*(1-al)
        else: a[...,3]=255
        if d=='clothes' and b[0]==0 and b[1]==0: # plain worn cloth in place of printed shirts, dusty trousers
            L=a[...,:3]@np.array([.3,.59,.11]); m=np.array(Image.fromarray(np.clip(L,0,255).astype(np.uint8)).filter(ImageFilter.MedianFilter(41))).astype(np.float32); h=int(SHIRT[ci]*1024); f=np.clip(m[:h]/max(np.median(m[:h][m[:h]>25]),1),.45,1.25)*168+np.clip(L[:h]-m[:h],-14,14)*.8; a[:h,:,:3]=f[...,None]; j=a[h:,:,:3]; j[:]=(j*.45+L[h:,:,None]*.55)*[1.02,.88,.70]
        if d=='skin': a[...,:3]*=[.80,.71,.63] if 'light' in skin else [1.12,1.08,1.05]
        A.paste(Image.fromarray(np.clip(a,0,255).astype(np.uint8)),(int(b[0]*1024),int(b[1]*1024)))
    A.save(O+f'/models/p{ci}.webp',quality=84,method=6,exact=True)
    J=np.array([V[SK['joints'][SK['bones'][HEAD[b]]['head']]].mean(0) for b in BN]); tipL=[V[SK['joints'][SK['bones'][x]['tail']]].mean(0) for x in ('finger3-3.L','finger3-3.R')]; y0=P[1][0][:,1].min(); L=[]
    for tot in (2600,460,190):
        R=[]
        for p,f,fu,uv,k,box,d,n in P:
            nt=len(f)*2; want={'clothes':.44 if n==cl else .10 if n==sh else .05,'hair':.17,'eyes':.0,'skin':.29}[d]*tot
            if d=='eyes' and tot<1000: continue
            R.append(part(p,f,fu,uv,k,box,1 if d=='eyes' else min(1,want/nt)))
        o=0; I=[]
        for r in R: I.append(r[5]+o); o+=len(r[0])
        c=lambda i:np.concatenate([r[i] for r in R]); p=(c(0)-[0,y0,0])*.1; w=np.round(c(4)*255).astype(int); w[:,0]+=255-w.sum(1); I=np.concatenate(I); print(ci,tot,'tris',len(I)//3,'verts',o,'height',p[:,1].max().round(2))
        L.append({'p':b64(np.round(p/2.2*32767).astype(np.int16)),'n':b64(np.round(c(1)*127).astype(np.int8)),'u':b64(np.round(c(2)*65535).astype(np.uint16)),'b':b64(c(3).astype(np.uint8)),'w':b64(w.astype(np.uint8)),'i':b64(I.astype(np.uint16))})
    out.append({'t':SHIRT[ci],'j':[[round(float(x),4) for x in (j-[0,y0,0])*.1] for j in list(J)+tipL],'l':L})
open(O+'/js/people-model.js','w').write("'use strict';\n/* Made by tools/make_people.py from MakeHuman's bodies, clothes, hair and skins. l = near, middle and far mesh, j = joints: "+' '.join(BN)+", finger tips. 32767 = 2.2 m. */\nconst PEOPLE = "+json.dumps(out,separators=(',',':'))+';\n')
