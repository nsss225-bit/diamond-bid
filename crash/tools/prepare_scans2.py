"""Second set of scans, given by the player as Poly Haven .blend zips (unpacked in up/) and one sky picture:
namaqualand_cliff_01, red_sand, red_sandstone_wall, goegap. Usage: prepare_scans2.py <folder up/> <goegap picture> <crash/models/>
Needs numpy, opencv-python-headless, OpenEXR."""
import sys,os,cv2,OpenEXR,numpy as np
I,G,O=sys.argv[1:4]; O=O.rstrip('/')+'/'
def save(n,im,q): cv2.imwrite(O+n,im,[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,0x111111]); print(n,im.shape,os.path.getsize(O+n)//1024,'KB')
def exr(f):
    c=OpenEXR.File(f,separate_channels=True).channels(); k=list(c); return np.dstack([c[x].pixels.astype(np.float32) for x in (['R','G','B'] if 'R' in k else [k[0]])])
def flat(c,s=90,k=.75):
    f=c.astype(np.float32); p=np.pad(f,((s*3,)*2,(s*3,)*2,(0,0)),mode='wrap'); b=cv2.GaussianBlur(p,(0,0),s)[s*3:-s*3,s*3:-s*3]; m=f.mean((0,1)); return np.clip(f*(1+k*(m/b-1)),0,255).astype(np.uint8)
for out,d,sz,dz in [('redsand','red_sand',1024,1),('wall','red_sandstone_wall',2048,1)]:
    T=f'{I}/{"redsand" if out=="redsand" else "redwall"}/textures/{d}'; c=flat(cv2.imread(T+'_diff_2k.jpg'),90,.75 if out=='redsand' else .4).astype(np.float32); h=cv2.imread(T+'_disp_2k.png',-1).astype(np.float32); h=h if h.ndim==2 else h[...,0]
    p=np.pad(h,60,mode='wrap'); cav=(h-cv2.GaussianBlur(p,(0,0),14)[60:-60,60:-60]); cav=cav/(cav.std()+1e-6); c*=np.clip(1+cav*.11,.55,1.2)[...,None]
    n=exr(T+'_nor_gl_2k.exr'); r=exr(T+'_rough_2k.exr'); print(d,n.min(),n.max(),n.mean((0,1)),r.mean())
    b=np.dstack([r[...,0]*255,n[...,1]*255,n[...,0]*255]); z=lambda a:cv2.resize(np.clip(a,0,255),(sz,sz),interpolation=cv2.INTER_AREA).astype(np.uint8)
    save(out+'-a.jpg',z(c),84); save(out+'-b.jpg',z(b),84); l=np.clip(z(c)[...,::-1]/255.,0,1); print(out,'mean linear',np.where(l<=.04045,l/12.92,((l+.055)/1.055)**2.4).mean((0,1)).round(3))
T=f'{I}/cliff/textures/namaqualand_cliff_01'; save('cliff-a.jpg',cv2.imread(T+'_diff_2k.jpg'),86); n=exr(T+'_nor_gl_2k.exr'); save('cliff-b.jpg',np.clip(n[...,::-1]*255,0,255).astype(np.uint8),86)
# sky: upper half of the photograph. The low part is squeezed so its hills read as a far range, and the sun lands at the height the game's sun has (32 degrees)
s=cv2.imread(G); W=4096; H=1024; s=cv2.resize(s,(W,W//2),interpolation=cv2.INTER_LANCZOS4)
g=cv2.GaussianBlur(cv2.cvtColor(s,cv2.COLOR_BGR2GRAY),(0,0),24); y,x=np.unravel_index(np.argmax(g[:H]),g[:H].shape); sun=90-90*y/H; print('sun u',x/W,'elev',sun)
K=np.array([(0,-.4),(8,16.5),(32.13,sun),(90,90)]); d=np.diff(K[:,1])/np.diff(K[:,0]); m=np.r_[d[0],2*d[:-1]*d[1:]/(d[:-1]+d[1:]),d[-1]]; e=90-90*(np.arange(H)+.5)/H; k=np.clip(np.searchsorted(K[:,0],e)-1,0,2); w=np.diff(K[:,0])[k]; t=(e-K[k,0])/w
q=(2*t**3-3*t**2+1)*K[k,1]+(t**3-2*t**2+t)*w*m[k]+(-2*t**3+3*t**2)*K[k+1,1]+(t**3-t**2)*w*m[k+1]
yy=((90-q)/90*H).astype(np.float32); f=cv2.remap(np.concatenate([s,s[:,:8]],1),np.tile(np.arange(W,dtype=np.float32),(H,1)),np.tile(yy[:,None],(1,W)),cv2.INTER_CUBIC).astype(np.float32)/255
# grade: the picture is very dark blue; lift it towards a hot, dusty midday
l=f@np.array([.11,.59,.30],np.float32); sky=np.clip((f[...,0]-f[...,2])*5-.35,0,1); sky=cv2.GaussianBlur(sky,(0,0),3)[...,None]
f=f*(1-sky)+cv2.GaussianBlur(f,(0,0),7)*sky; f=f**.60; L=f.mean(2,keepdims=True); f=f*(1-sky)+sky*(L+(f-L)*.80+np.array([.012,.022,-.018],np.float32)); f+=np.random.default_rng(1).normal(0,.006,f.shape[:2])[...,None].astype(np.float32)
save('sky-day.jpg',np.clip(f*255,0,255).astype(np.uint8),93)
