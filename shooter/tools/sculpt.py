import bpy, time
from skimage.measure import marching_cubes
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def field(f,b,h):
    n=[int((b[i+3]-b[i])/h)+2 for i in range(3)]; g=np.meshgrid(*[b[i]+h*np.arange(n[i]) for i in range(3)],indexing='ij'); return np.broadcast_to(f(g),n).astype(np.float32).copy()
def grad(f,P,e=.0022):
    o=np.empty_like(P)
    for i in range(3):
        a=[P[:,k].copy() for k in range(3)]; c=[v.copy() for v in a]; a[i]=a[i]+e; c[i]=c[i]-e; o[:,i]=f(a)-f(c)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
def mesh(f,b,h):
    a=field(f,b,h); P,T,_,_=marching_cubes(a,1.3e-5,spacing=(h,h,h),allow_degenerate=False); P=P.astype(float)+np.array(b[:3]); T=T.astype(int)
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N=grad(f,P)
    if (fn*N[T[:,0]]).sum()<0: T=T[:,::-1]
    return P,T
toB=lambda P: np.stack([P[:,0],-P[:,2],P[:,1]],1); toG=lambda P: np.stack([P[:,0],P[:,2],-P[:,1]],1)
def obj(name,P,T):
    m=bpy.data.meshes.new(name); m.from_pydata(toB(P).tolist(),[],T.tolist()); o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o); return o
def dec(o,want):
    n=len(o.data.polygons); md=o.modifiers.new('d','DECIMATE'); md.ratio=min(1,want/n); md.use_collapse_triangulate=True; dg=bpy.context.evaluated_depsgraph_get(); m=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); P=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',P); m.calc_loop_triangles(); T=np.empty(len(m.loop_triangles)*3,int); m.loop_triangles.foreach_get('vertices',T); bpy.data.meshes.remove(m); return toG(P.reshape(-1,3)),T.reshape(-1,3)
_d=np.random.RandomState(3).normal(size=(40,3)); _d/=np.linalg.norm(_d,axis=1,keepdims=True)
def ao(tree,P,N,R=.28):
    o=np.empty(len(P)); D=[Vector(v) for v in _d]
    for i in range(len(P)):
        n=Vector(N[i]); p=Vector(P[i])+n*.006; t=w=0.
        for d in D:
            c=d.dot(n)
            if c<0: d=-d; c=-c
            if c<.05: continue
            h=tree.ray_cast(p,d,R); w+=c; t+=c*(1. if h[0] is None else (h[3]/R)**.7*.8)
        o[i]=t/w
    return o
def build(PARTS,lod,pre='',hide=()):
    hi={}; t0=time.time()
    for k,(f,b,h,n) in PARTS.items(): hi[k]=mesh(f,b,h)
    V=[];F=[];o=0
    for k,(P,T) in hi.items():
        if k in hide: continue
        V+=P.tolist(); F+=(T+o).tolist(); o+=len(P)
    tree=BVHTree.FromPolygons(V,F); out={}
    for k,(f,b,h,n) in PARTS.items():
        ob=obj(pre+k+'_hi',*hi[k]); out[k]=[]
        for r in lod:
            P,T=dec(ob,max(24,n*r)); N=grad(f,P); out[k].append((P,T,N,ao(tree,P,N)))
        bpy.data.objects.remove(ob)
    return out,time.time()-t0
def put(name,P,T,N,A,mat,loc=(0,0,0)):
    o=obj(name,P,T); m=o.data; m.shade_smooth(); m.normals_split_custom_set_from_vertices(toB(N).tolist()); uv=m.uv_layers.new(name='UVMap'); vi=np.empty(len(m.loops),int); m.loops.foreach_get('vertex_index',vi); uv.data.foreach_set('uv',np.stack([A[vi],A[vi]*0+.5],1).ravel()); c=m.color_attributes.new(name='ao',type='FLOAT_COLOR',domain='POINT'); c.data.foreach_set('color',np.stack([A,A,A,A*0+1],1).ravel()); m.materials.append(mat); o.location=loc; return o
def mat(name,col,metal=0,rough=.85):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); b=t.nodes.new('ShaderNodeBsdfPrincipled'); u=t.nodes.new('ShaderNodeOutputMaterial'); a=t.nodes.new('ShaderNodeVertexColor'); a.layer_name='ao'; x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=tuple(((col>>s&255)/255)**2.2 for s in(16,8,0))+(1,); t.links.new(a.outputs[0],x.inputs[6]); t.links.new(x.outputs[2],b.inputs['Base Color']); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough; t.links.new(b.outputs[0],u.inputs[0]); return m
def shot(name,loc,look,w=640,h=800,lens=50):
    s=bpy.context.scene; c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(c); c.data.lens=lens; c.location=loc; c.rotation_euler=(Vector(look)-c.location).to_track_quat('-Z','Y').to_euler(); s.camera=c; s.render.engine='CYCLES'; s.cycles.samples=12; s.cycles.use_denoising=False; s.render.resolution_x=w; s.render.resolution_y=h; s.render.image_settings.media_type='IMAGE'; s.render.image_settings.file_format='PNG'; s.render.filepath='./'+name; bpy.ops.render.render(write_still=True)
def lights():
    for e,r in((4,(.9,.2,2.6)),(1.2,(1.1,0,-2.0)),(1.0,(.9,0,.6))):
        l=bpy.data.objects.new('L',bpy.data.lights.new('L','SUN')); l.data.energy=e; l.rotation_euler=r; bpy.context.scene.collection.objects.link(l)
    w=bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.38,.42,1)
