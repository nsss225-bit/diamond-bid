"""Turns the downloaded scans and sky photographs into the game's models/*.jpg.
Sources (all CC0, Poly Haven): sandstone_cracks, rock_05, sand_01, grass_path_3, abandoned_tank_farm_02, the_sky_is_on_fire,
taken from the npm packages aframe-enviropacks 0.10.0 (unpacked in env/) and @nice2dev/assets-2d 1.1.0 (unpacked in n2/).
Run it in the folder that holds env/ and n2/. Needs opencv-python-headless and numpy. Usage: prepare_scans.py <path to crash/models/>"""
import sys
import cv2,numpy as np,os
A='env/package/asset/';P='n2/package/files/textures/polyhaven/';O=sys.argv[1].rstrip('/')+'/'
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
def save(n,im,q): cv2.imwrite(O+n,im,[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,0x111111]); print(n,im.shape,os.path.getsize(O+n)//1024,'KB')
def flat(c,s=90): # even out large light and dark patches so repeats don't show
    f=c.astype(np.float32); k=np.pad(f,((s*3,)*2,(s*3,)*2,(0,0)),mode='wrap'); b=cv2.GaussianBlur(k,(0,0),s)[s*3:-s*3,s*3:-s*3]; m=f.mean((0,1)); return np.clip(f*(1+.75*(m/b-1)),0,255).astype(np.uint8)
def nrm(h,k): dx=np.roll(h,-1,1)-np.roll(h,1,1); dy=np.roll(h,-1,0)-np.roll(h,1,0); n=np.dstack([-dx*k,-dy*k,np.ones_like(h)]); return n/np.linalg.norm(n,axis=2,keepdims=True)
def pack(n,rough): return np.dstack([np.clip(rough,0,255),n[...,1]*127.5+127.5,n[...,0]*127.5+127.5]).astype(np.uint8) # b,g,r = rough, ny, nx
for name,d,sfx in [('sandstone','sandstone_cracks','AO'),('rock','rock_05','ao')]:
    D=A+d+'_2k_jpg/'+d; c=flat(cv2.imread(D+'_diff_2k.jpg')); ao=cv2.imread(D+f'_{sfx}_2k.jpg',0).astype(np.float32)/255
    c=(c*(.35+.65*ao[...,None])).astype(np.uint8); n=cv2.imread(D+'_nor_2k.jpg').astype(np.float32)/127.5-1; r=cv2.imread(D+'_rough_2k.jpg',0)
    # GL normals: +y up in the image = -v on canvas; three flips images, so green stays as it is
    save(name+'-a.jpg',c,82); save(name+'-b.jpg',np.dstack([r,((n[...,1]+1)*127.5),((n[...,2]+1)*127.5)]).astype(np.uint8),80)
for name,d,k in [('dirt','sand_01',5.5),('gravel','grass_path_3',4)]:
    c=flat(cv2.imread(P+d+'_diff_1k.jpg'),60); h=cv2.cvtColor(c,cv2.COLOR_BGR2GRAY).astype(np.float32)/255; pad=np.pad(h,16,mode='wrap'); h=(cv2.GaussianBlur(pad,(0,0),.8)*.6+cv2.GaussianBlur(pad,(0,0),3)*1.6)[16:-16,16:-16]
    n=nrm(h,k); n[...,1]*=-1; save(name+'-a.jpg',c,84); save(name+'-b.jpg',pack(n,225-h*30),82)
def sky(src,out,hor,mask_fn,W=4096):
    im=cv2.imread(A+'backstops/'+src+'.jpg'); print(src,im.shape); im=cv2.resize(im,(W,W//2),interpolation=cv2.INTER_AREA)[:W//4]; m=mask_fn(im); 
    s=cv2.resize(im,(W//4,W//16),interpolation=cv2.INTER_AREA); ms=cv2.resize(m,(W//4,W//16),interpolation=cv2.INTER_AREA); ms=(ms>20).astype(np.uint8)*255
    # wrap sideways so the seam stays closed
    p=128; sw=np.concatenate([s[:,-p:],s,s[:,:p]],1); mw=np.concatenate([ms[:,-p:],ms,ms[:,:p]],1); f=cv2.inpaint(sw,cv2.dilate(mw,np.ones((7,7))),9,cv2.INPAINT_TELEA)[:,p:-p]; f=cv2.GaussianBlur(f,(0,0),2.5); f=cv2.resize(f,(W,W//4),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(cv2.dilate(m,np.ones((21,21))),(0,0),7).astype(np.float32)[...,None]/255; r=(im*(1-a)+f*a).clip(0,255).astype(np.uint8)
    H=r.shape[0]; P=700; b=cv2.GaussianBlur(np.concatenate([r[:,-P:],r,r[:,:P]],1),(0,0),sigmaX=170,sigmaY=14)[:,P:-P].astype(np.float32); y=np.linspace(0,1,H)[:,None,None]; w=np.clip((y-.70)/.2,0,1); w=w*w*(3-2*w); r=(r*(1-w)+b*w).clip(0,255).astype(np.uint8); return r,m
def dark(im,lo,thr):
    # anything clearly darker than the clear sky above it, near the horizon
    g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32); H=g.shape[0]; bg=cv2.GaussianBlur(cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((9,9))),(0,0),25); m=((bg-g)>thr).astype(np.uint8)*255; m[:int(H*lo)]=0; return m
def day(im):
    H=im.shape[0]; b,g,r=[im[...,i].astype(np.float32) for i in range(3)]; notsky=((b<r*1.06)&(g<175)|(b<120)).astype(np.uint8)*255; notsky[:int(H*.5)]=0; notsky=cv2.morphologyEx(notsky,cv2.MORPH_CLOSE,np.ones((25,25))); notsky[int(H*.90):]=255
    wires=dark(im,.18,3.5); wires[:, int(im.shape[1]*.46):int(im.shape[1]*.90)]=0; return np.maximum(cv2.dilate(notsky,np.ones((75,75))),cv2.dilate(wires,np.ones((13,13))))
def eve(im):
    H=im.shape[0]; g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); m=np.zeros_like(g); m[int(H*.86):]=255; x=int(im.shape[1]*.23); m[int(H*.6):,x-90:x+70]=255; m[int(H*.7):int(H*.8),int(im.shape[1]*.24):int(im.shape[1]*.275)]=255; m[int(H*.8):,:int(im.shape[1]*.40)]=255; return m
d,m1=sky('abandoned_tank_farm_02','',0,day); e,m2=sky('the_sky_is_on_fire','',0,eve)
g=cv2.cvtColor(d,cv2.COLOR_BGR2GRAY); g2=cv2.GaussianBlur(g,(0,0),30); y,x=np.unravel_index(np.argmax(g2),g2.shape); print('sun u',x/d.shape[1],'elev',90-90*y/d.shape[0])
# storm: keep the cloud shapes, drop the sunset
eg=cv2.cvtColor(e,cv2.COLOR_BGR2GRAY).astype(np.float32); big=cv2.GaussianBlur(np.concatenate([eg[:,-600:],eg,eg[:,:600]],1),(0,0),150)[:,600:-600]; det=eg-big; s=np.clip(118+det*1.5+(big-big.mean())*.18,30,225); s=cv2.GaussianBlur(s,(0,0),1); st=np.dstack([s*1.05,s*1.0,s*.955]).clip(0,255).astype(np.uint8)
save('sky-day.jpg',d,86); save('sky-storm.jpg',st,84)

for n in ['sandstone','rock','dirt','gravel']:
    c=lin(cv2.imread(O+n+'-a.jpg').astype(np.float32)[...,::-1]/255).mean((0,1)); print(n,'mean linear',c.round(3))
