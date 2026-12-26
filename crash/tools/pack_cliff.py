"""Packs the scanned cliff (namaqualand_cliff_01_2k.blend) into js/cliff-model.js. Usage: pack_cliff.py <file.blend> <out.js>. Needs bpy (Blender as a Python module)."""
import bpy,sys,base64,numpy as np
f,out=sys.argv[-2:]; bpy.ops.wm.open_mainfile(filepath=f,load_ui=False,use_scripts=False); b=lambda a:base64.b64encode(a.tobytes()).decode(); L=[]
def pack(o,ratio):
    o=bpy.data.objects.new('t',o.data); bpy.context.scene.collection.objects.link(o)
    if ratio<1: m=o.modifiers.new('d','DECIMATE'); m.ratio=ratio
    bpy.context.view_layer.update(); me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); n=len(me.loops); T=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',T)
    V=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); li=np.empty(n,np.int32); me.loops.foreach_get('vertex_index',li); N=np.empty(n*3,np.float32); me.corner_normals.foreach_get('vector',N); U=np.empty(n*2,np.float32); me.uv_layers.active.data.foreach_get('uv',U)
    vn=np.zeros_like(V); np.add.at(vn,li,N.reshape(-1,3)); vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-9
    p=np.round(V/5*32767).astype(np.int16)[li]; nn=np.round(vn*127).astype(np.int8)[li]; u=np.clip(np.round(U.reshape(-1,2)*65535),0,65535).astype(np.uint16); K=np.concatenate([li[:,None],u],1); _,first,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
    idx=inv[T].astype(np.uint16); print(o.name,ratio,'tris',len(idx)//3,'verts',len(first)); assert len(first)<65536
    L.append('{"p":"%s","n":"%s","u":"%s","i":"%s"}'%(b(p[first]),b(nn[first]),b(u[first]),b(idx)))
O=bpy.data.objects; n='namaqualand_cliff_01_LOD'; pack(O[n+'3'],1); pack(O[n+'2'],.21); pack(O[n+'1'],.035)
open(out,'w').write("'use strict';\n/* Made by tools/pack_cliff.py from \"Namaqualand Cliff 01\", Poly Haven, CC0. Blender axes: x along the cliff, y into it, z up; 32767 = 5 m. */\nconst CLIFF = ["+',\n'.join(L)+'];\n')
