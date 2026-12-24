# raw.blend -> npz
import bpy,sys,numpy as np
h=bpy.data.objects['Human'];r=bpy.data.objects['Human.rig']
if h.data.shape_keys:
    h.shape_key_add(name='mix',from_mix=True); co=np.array([k.co[:] for k in h.data.shape_keys.key_blocks['mix'].data])
else: co=np.array([v.co[:] for v in h.data.vertices])
names=[g.name for g in h.vertex_groups]
W=np.zeros((len(co),len(names)),np.float32)
for v in h.data.vertices:
    for g in v.groups: W[v.index,g.group]=g.weight
faces=np.array([list(p.vertices)+([-1] if len(p.vertices)==3 else []) for p in h.data.polygons])
bn=[b.name for b in r.data.bones]
np.savez(sys.argv[-1],co=co,W=W,names=names,faces=faces,bn=bn,head=np.array([b.head_local[:] for b in r.data.bones]),tail=np.array([b.tail_local[:] for b in r.data.bones]),par=[b.parent.name if b.parent else '' for b in r.data.bones])
print("DUMP",co.shape,faces.shape,co.min(0),co.max(0))
