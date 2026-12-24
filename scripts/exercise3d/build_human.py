import bpy,sys,os
out=sys.argv[-1]
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete()
import addon_utils
addon_utils.enable("bl_ext.blender_org.mpfb", default_set=True)
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
m=TargetService.get_default_macro_info_dict()
m.update(gender=1.0,age=0.5,muscle=1.0,weight=0.42,proportions=0.85,height=0.5)
h=HumanService.create_human(mask_helpers=False,macro_detail_dict=m)
rig=HumanService.add_builtin_rig(h,"default")
print("HUMAN",h.name,len(h.data.vertices),h.dimensions[:],[x.type for x in h.modifiers],rig.name)
bpy.ops.wm.save_as_mainfile(filepath=out)
