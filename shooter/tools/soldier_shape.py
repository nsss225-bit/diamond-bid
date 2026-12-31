import numpy as np, math
A=math.radians(42); SX=.18
def L(*a): return np.sqrt(sum(q*q for q in a))
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def U(k,*d):
    r=d[0]
    for q in d[1:]: r=smin(r,q,k)
    return r
def ell(p,c,r):
    a=[(p[i]-c[i])/r[i] for i in range(3)]; k0=L(*a); k1=L(*[a[i]/r[i] for i in range(3)]); return k0*(k0-1)/np.maximum(k1,1e-6)
def cone(p,a,b,ra,rb,fz=1.):
    a=np.array(a,float); b=np.array(b,float); d=b-a; q=[p[0]-a[0],p[1]-a[1],(p[2]-a[2])/fz]; d2=d.copy(); d2[2]/=fz; t=np.clip((q[0]*d2[0]+q[1]*d2[1]+q[2]*d2[2])/(d2@d2),0,1)
    return (L(q[0]-d2[0]*t,q[1]-d2[1]*t,q[2]-d2[2]*t)-(ra+(rb-ra)*t))*min(1,fz)
def rot(p,c,ax=0,ay=0,az=0):
    x,y,z=p[0]-c[0],p[1]-c[1],p[2]-c[2]
    if ay: s,k=math.sin(-ay),math.cos(ay); x,z=k*x+s*z,-s*x+k*z
    if ax: s,k=math.sin(-ax),math.cos(ax); y,z=k*y-s*z,s*y+k*z
    if az: s,k=math.sin(-az),math.cos(az); x,y=k*x-s*y,s*x+k*y
    return x,y,z
def box(p,c,h,r=.01,**k):
    q=rot(p,c,**k); d=[abs(q[i])-(h[i]-r) for i in range(3)]; return L(*[np.maximum(e,0) for e in d])+np.minimum(np.maximum(d[0],np.maximum(d[1],d[2])),0)-r
def tor(p,c,rx,rz,t,ax=0,az=0,fy=1.):
    x,y,z=rot(p,c,ax=ax,az=az); m=(rx+rz)/2; a=np.arctan2(z/rz,x/rx); R=1/np.sqrt((np.cos(a)/rx)**2+(np.sin(a)/rz)**2); return (L(L(x,z)-R,y/fy)-t)*min(1,fy)
_r=np.random.RandomState(7).rand(32,32,32)
def noise(x,y,z):
    i=[np.floor(v).astype(int) for v in(x,y,z)]; f=[v-np.floor(v) for v in(x,y,z)]; f=[v*v*(3-2*v) for v in f]; o=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): o=o+_r[(i[0]+a)%32,(i[1]+b)%32,(i[2]+c)%32]*(f[0] if a else 1-f[0])*(f[1] if b else 1-f[1])*(f[2] if c else 1-f[2])
    return o*2-1
def G(v,s): return np.exp(-(v/s)**2)
def ridge(v): return 1-2*np.abs(np.sin(v))
def armq(p,s):
    x,y=p[0]-s*SX,p[1]-1.43; a=s*A; c,k=math.cos(a),math.sin(a); return (c*x+k*y, -k*x+c*y+1.43, p[2])
def torso(p): return U(.05,ell(p,(0,1.31,.0),(.160,.17,.112)),ell(p,(0,1.10,.004),(.146,.19,.106)),cone(p,(-.05,1.475,.012),(-.155,1.435,.008),.042,.050),cone(p,(.05,1.475,.012),(.155,1.435,.008),.042,.050),ell(p,(0,.975,.0),(.158,.10,.12)))
def shirt(p):
    x,y,z=p; n=noise(x*9+3,y*9,z*9); d=torso(p); d=smin(d,np.maximum(L(x/.172,z/.134)-1,0)*.15+np.maximum(np.abs(y-.935)-.05,0)-.004,.03) if False else d
    hem=np.maximum((L(x/.166,z/.130)-1)*.14,np.abs(y-.945)-.045); d=smin(d,hem,.03)
    d=d-.0045*ridge(y*42+x*14*np.sign(x)+n*2.6)*G(y-1.03,.07)-.004*ridge(np.arctan2(z,x)*7+n*2)*G(y-.92,.05)
    for s in(-1,1):
        q=armq(p,s); X,Y,Z=q; an=np.arctan2(Z,X); m=noise(X*13+s*5,Y*11,Z*13)
        a=U(.03,cone(q,(0,1.415,0),(0,1.15,.004),.064,.053),cone(q,(0,1.15,.004),(0,.955,-.004),.054,.041),ell(q,(s*.004,1.395,0),(.066,.075,.068)))
        a=np.maximum(a,.93-Y); a=smin(a,tor(q,(0,.94,-.004),.036,.038,.009),.01)
        w=G(Y-1.15,.10)+.7*G(Y-1.31,.06)+.45*G(Y-.99,.045)
        a=a-.0062*w*ridge(Y*46+np.sin(an+.6*s)*1.25+m*2.1)-.0022*m
        a=smin(a,box(q,(s*.056,1.325,0),(.012,.045,.04),.01),.008)
        d=smin(d,a,.045)
    return d-.0015*n
def pants(p):
    x,y,z=p; n=noise(x*10,y*8+4,z*10); d=U(.04,ell(p,(0,.95,.004),(.158,.095,.118)),ell(p,(0,.90,.03),(.14,.085,.10)))
    for s in(-1,1):
        an=np.arctan2(z,x-s*.1); t=U(.03,cone(p,(s*.092,.89,.006),(s*.1,.50,-.004),.088,.065,1.08),cone(p,(s*.1,.50,-.004),(s*.1,.24,.01),.063,.055),ell(p,(s*.1,.36,.026),(.056,.13,.055)),tor(p,(s*.1,.245,.006),.044,.046,.024))
        w=G(y-.50,.10)+.8*G(y-.83,.06)+.9*G(y-.26,.06)+.25
        t=t-.0068*w*ridge(y*40+np.sin(an+1.2*s)*1.4+n*2.4)-.002*n
        t=U(.012,t,box(p,(s*.182,.70,.012),(.017,.085,.058),.012),box(p,(s*.188,.768,.012),(.016,.022,.062),.008)); d=smin(d,t,.03)
    return np.maximum(d,.195-y)
def boots(p):
    x,y,z=p; o=9.
    for s in(-1,1):
        c=s*.1; d=U(.03,cone(p,(c,.25,.008),(c,.10,.012),.052,.047),ell(p,(c,.055,.035),(.043,.055,.05)),ell(p,(c+s*.004,.050,-.075),(.047,.050,.085)),ell(p,(c+s*.006,.042,-.135),(.046,.040,.055)))
        d=d-.0022*np.sin(y*170)*G(z+.045,.035)*(y>.07); d=np.maximum(d,.016-y); o=np.minimum(o,d)
    return o
def sole(p):
    x,y,z=p; o=9.
    for s in(-1,1):
        c=s*.104; e=np.minimum(L((x-c)/.053,(z+.085)/.112)-1,L((x-s*.1)/.047,(z-.035)/.062)-1)*.05; b=np.maximum(np.abs(x-s*.101)-.040,np.maximum(z-.05,-.10-z)); e=smin(e,b,.02); o=np.minimum(o,smax(e,np.abs(y-.013)-.013,.006))
    return o
def head(p):
    x,y,z=p; ax=np.abs(x); q=(ax,y,z)
    return U(.02,ell(p,(0,1.695,.014),(.073,.092,.094)),ell(p,(0,1.628,-.030),(.053,.060,.058)),ell(p,(0,1.582,-.066),(.026,.018,.018)),ell(p,(0,1.683,-.070),(.052,.013,.018)),cone(p,(0,1.672,-.082),(0,1.636,-.108),.008,.013),ell(q,(.046,1.640,-.058),(.022,.02,.022)),ell(q,(.076,1.655,.016),(.010,.031,.019)),cone(p,(0,1.48,.022),(0,1.62,.018),.057,.052))
def scarf(p):
    x,y,z=p; an=np.arctan2(x,-z); n=noise(x*14,y*14,z*14)
    m=np.maximum(np.maximum(head(p)-.013,y-1.648-.012*np.cos(an*1.)),z-.10); m=np.maximum(m,1.54-y)
    d=U(.018,m,tor(p,(0,1.502,.0),.086,.088,.032,ax=.12),tor(p,(0,1.542,-.008),.068,.080,.027,ax=-.16,az=.08),ell(p,(0,1.455,-.092),(.088,.062,.034)),ell(p,(0,1.40,-.128),(.05,.055,.018)))
    return d-.0055*ridge(y*52+np.cos(an)*1.7+n*1.9)*(.5+.5*G(y-1.5,.06))
def helm(p):
    x,y,z=p; ax=np.abs(x); q=(ax,y,z); o=ell(p,(0,1.700,.014),(.111,.116,.134)); i=ell(p,(0,1.700,.014),(.100,.106,.122))
    e=np.where(z<-.03,1.690,np.where(z<.05,1.690+.022*np.sin((z+.03)/.08*3.1416),1.690-.05*np.clip((z-.05)/.06,0,1)))
    d=smax(smax(o,-i,.006),e-y,.008); d=smin(d,smax(np.abs(o+.002)-.005,np.abs(y-e-.004)-.005,.003),.004)
    r=np.maximum(np.maximum(o-.010,-o-.004),np.maximum(np.abs(y-1.722)-.012,np.abs(z-.02)-.055)); d=U(.004,d,r+.002,box(p,(0,1.755,-.118),(.022,.022,.012),.005,ax=.35),box(p,(0,1.735,.142),(.035,.028,.012),.008,ax=-.2))
    return d-.0012*noise(x*24,y*24,z*24)
def wrap(p):
    x,y,z=p; an=np.arctan2(x,-z); n=noise(x*12,y*12,z*12); d=smax(ell(p,(0,1.708,.014),(.088,.098,.108)),1.668-y,.01)
    d=U(.010,d,tor(p,(0,1.695,.012),.082,.102,.022,ax=.16,az=.10),tor(p,(0,1.722,.012),.083,.102,.022,ax=-.10,az=-.16),tor(p,(0,1.750,.014),.074,.092,.022,ax=.12,az=.16),tor(p,(0,1.776,.016),.050,.066,.020,ax=-.10,az=-.10))
    t=cone(p,(.02,1.70,.108),(.045,1.43,.150),.034,.062,.38); t2=cone(p,(-.03,1.69,.108),(-.055,1.50,.145),.028,.045,.38); d=U(.014,d,t,t2)
    return d-.0042*ridge(y*70+np.sin(an*2+1)*1.3+n*1.8)*(y>1.66)-.005*ridge(x*75+n*2.2)*(y<=1.66)
def vest(p):
    x,y,z=p; ax=np.abs(x); q=(ax,y,z); t=torso(p)
    sh=smax(smax(t-.017,np.abs(ax-.098)-.030,.012),1.33-y,.02); cu=smax(t-.015,np.abs(y-1.165)-.062,.012)
    cz=x*x*1.6; fr=box((x,y,z-cz),(0,1.265,-.132),(.130,.150,.024),.022); bk=box((x,y,z+cz),(0,1.275,.128),(.130,.155,.024),.022)
    d=U(.010,fr,bk,sh,cu); d=np.where(np.sin(y*165)>.5,d-.0018,d)
    for c in(-.083,0,.083): d=U(.005,d,box((x,y,z-cz),(c,1.150,-.178),(.036,.066,.022),.010,ax=.05),box((x,y,z-cz),(c,1.205,-.182),(.038,.020,.025),.008,ax=.12))
    d=U(.005,d,box(p,(.045,1.325,-.164),(.062,.036,.014),.010),box(q,(.168,1.145,-.055),(.030,.060,.034),.012,ay=-1.0),box(q,(.172,1.15,.05),(.028,.055,.036),.012))
    return d
def pack(p):
    x,y,z=p; ax=np.abs(x); q=(ax,y,z); n=noise(x*11,y*11,z*11)
    d=U(.014,box(p,(0,1.285,.222),(.135,.165,.066),.045),ell(p,(0,1.435,.215),(.125,.045,.070)),box(p,(0,1.215,.300),(.095,.080,.030),.025),box(p,(0,1.365,.295),(.085,.040,.022),.018),box(q,(.150,1.19,.215),(.026,.085,.045),.022))
    return d-.005*ridge(y*34+x*9+n*2.6)*.6-.003*n
def roll(p):
    x,y,z=p; n=noise(x*14,y*10,z*10); r=np.clip((np.abs(x)-.13)/.05,0,1); d=cone(p,(-.165,1.075,.235),(.165,1.075,.235),.055,.055); d=np.maximum(d,np.abs(x)-.185); return d-.003*ridge(np.arctan2(y-1.075,z-.235)*3+x*20+n*2)+.006*(G(np.abs(x)-.09,.014))
def strap(p):
    x,y,z=p; ax=np.abs(x); q=(ax,y,z); b=smax((L(x/.170,z/.134)-1)*.15,np.abs(y-1.005)-.022,.006)
    b=U(.004,b,box(p,(0,1.005,-.136),(.028,.024,.008),.006),box(q,(.125,1.0,.09),(.036,.038,.022),.012,ay=.8),box(p,(-.12,.985,-.10),(.030,.045,.020),.012,ay=.7))
    k=ell(q,(.1,.505,-.052),(.062,.074,.044)); k=smin(k,ell(q,(.1,.505,-.082),(.036,.046,.022)),.01); k=np.minimum(k,smax(cone(q,(.1,.60,-.002),(.1,.40,.014),.086,.080),np.abs(np.abs(y-.50)-.045)-.009,.004))
    h=U(.012,box(p,(.192,.80,-.012),(.020,.070,.040),.012),box(p,(.196,.885,.012),(.016,.040,.022),.010,ax=-.25)); h=np.minimum(h,smax(cone(p,(.095,.89,.006),(.1,.50,-.004),.102,.080,1.08),np.abs(y-.80)-.012,.004))
    r=smax(cone(p,(-.18,1.075,.235),(.18,1.075,.235),.0585,.0585),np.abs(ax-.09)-.011,.004)
    pk=smax(box(p,(0,1.285,.222),(.1385,.170,.0715),.047),np.abs(ax-.062)-.010,.004)
    return np.minimum(np.minimum(np.minimum(b,k),h),np.minimum(r,pk))
def glove(p):
    o=9.
    for s in(-1,1):
        q=armq(p,s); X,Y,Z=q
        d=U(.012,cone(q,(0,.965,-.004),(0,.925,-.004),.036,.032),box(q,(0,.880,-.004),(.018,.042,.043),.016),)
        for i in range(4):
            z0=-.036+i*.0215; l=[.9,1.05,1,.82][i]; a=(0,.850,z0); b=(-s*.012,.850-.034*l,z0); c=(-s*.040,.850-.036*l,z0); e=(-s*.044,.850-.012*l,z0)
            d=U(.005,d,cone(q,a,b,.0125,.0112),cone(q,b,c,.0112,.0105),cone(q,c,e,.0105,.0095),ell(q,(s*.014,.852,z0),(.010,.012,.010)))
        d=U(.007,d,cone(q,(-s*.008,.905,-.040),(-s*.028,.868,-.056),.015,.0125),cone(q,(-s*.028,.868,-.056),(-s*.046,.846,-.040),.0125,.0105))
        o=np.minimum(o,d)
    return o
def goggle(p):
    x,y,z=p; h=head(p); f=smax(smax(h-.024,-(h-.002),.004),np.maximum(np.abs(y-1.672)-.031,z+.052),.010); i=smax(np.maximum(np.abs(y-1.672)-.0215,-np.inf),np.abs(x)-.058,.012); f=smax(f,-np.maximum(i,z+.075),.004)
    b=smax(np.abs(ell(p,(0,1.700,.014),(.0835,.105,.1045)))-.0035,np.abs(y-1.678)-.012,.003); return np.minimum(f,np.maximum(b,-.055-z))
def lens(p):
    x,y,z=p; h=head(p); return smax(smax(h-.017,-(h-.006),.003),np.maximum(np.maximum(np.abs(y-1.672)-.024,np.abs(x)-.062),z+.060),.005)
def dark(p):
    x,y,z=p; q=(np.abs(x),y,z); d=U(.006,ell(q,(.090,1.652,.018),(.019,.040,.031)),box(q,(.097,1.652,.018),(.012,.026,.019),.008)); d=np.minimum(d,cone(p,(-.095,1.635,-.005),(-.062,1.600,-.095),.005,.004)); d=np.minimum(d,ell(p,(-.056,1.598,-.100),(.013,.008,.008)))
    return np.minimum(d,np.minimum(U(.004,box(p,(-.105,1.335,-.158),(.024,.052,.017),.007),cone(p,(-.118,1.38,-.155),(-.123,1.52,-.120),.0048,.004)),9))
def bottle(p): return U(.006,cone(p,(-.150,1.13,.215),(-.150,1.29,.215),.030,.030),cone(p,(-.150,1.30,.215),(-.150,1.335,.215),.014,.014))
B=(-.60,.84,-.26,.60,1.56,.24)
PARTS={'sh':(shirt,B,.0068,2300),'pt':(pants,(-.24,.17,-.16,.24,1.08,.17),.0062,1900),'bt':(boots,(-.18,-.01,-.22,.18,.32,.10),.005,760),'so':(sole,(-.18,-.01,-.22,.18,.04,.12),.0045,300),'sk':(head,(-.11,1.45,-.15,.11,1.82,.14),.0045,520),'sc':(scarf,(-.16,1.33,-.17,.16,1.69,.15),.0052,1000),'hm':(helm,(-.14,1.61,-.16,.14,1.84,.18),.0042,900),'wr':(wrap,(-.15,1.33,-.13,.15,1.84,.21),.005,1100),'vs':(vest,(-.24,1.05,-.24,.24,1.55,.19),.0052,1900),'bp':(pack,(-.20,1.08,.12,.20,1.51,.36),.006,800),'ro':(roll,(-.21,.99,.15,.21,1.16,.32),.006,260),'st':(strap,(-.24,.36,-.18,.24,1.47,.33),.0048,1500),'gl':(glove,(-.68,.72,-.09,.68,1.19,.07),.0042,1500),'go':(goggle,(-.11,1.62,-.15,.11,1.73,.15),.0035,420),'ln':(lens,(-.09,1.63,-.15,.09,1.71,-.03),.004,90),'dk':(dark,(-.15,1.25,-.20,.13,1.71,.07),.0045,420),'bo':(bottle,(-.20,1.08,.17,-.10,1.36,.26),.005,130)}
