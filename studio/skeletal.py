"""Converts the separated GLB toy into a rigid skin with one root and two baked takes."""
import bpy
from pathlib import Path
import re
from mathutils import Matrix, Vector
d = Path('artifacts/sculpt/UE/SourceArt').resolve()
src = d/'WrappedMage.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30
scene.unit_settings.system='METRIC'
bpy.ops.import_scene.gltf(filepath=str(src))
scene.unit_settings.scale_length=.01
bones=['Wrapped','Body','Head','Arm_L','Arm_R','Foot_L','Foot_R','Back','Wing_L','Wing_R']
nodes={n:bpy.data.objects[n] for n in bones}
for o in nodes.values():
    if o.animation_data:
        o.animation_data.action=None
        for track in o.animation_data.nla_tracks:track.mute=True
        if o.name in ('Head','Body','Arm_L','Arm_R','Foot_L','Foot_R','Wing_L','Wing_R'):
            o.rotation_mode='QUATERNION'
            o.rotation_quaternion=(1,0,0,0)
nodes['Wrapped'].location=(0,0,0)
nodes['Body'].location=(0,0,220)
for side in ['L','R']:nodes['Foot_'+side].location.z=0
bpy.context.view_layer.update()
def world(o):
    m=o.matrix_world.copy();m.translation*=100
    return m.normalized()
bind={k:world(o) for k,o in nodes.items()}
meshes=[o for o in scene.objects if o.type=='MESH']
assignments={}
for o in meshes:
    p=o.parent
    while p and p.name not in nodes:p=p.parent
    assert p, o.name
    assignments[o.name]=p.name
    mat=Matrix.Scale(100,4)@o.matrix_world
    o.parent=None
    o.matrix_world=Matrix.Identity(4)
    o.data.transform(mat)
    o.data.update()
    vg=o.vertex_groups.new(name=p.name)
    vg.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
# Evaluate both GLB actions as transform samples before replacing the rig.
takes={}
original={k:o.matrix_basis.copy() for k,o in nodes.items()}
for clip,n in [('Idle',120),('Victory',72)]:
    scene.frame_set(0)
    for o in nodes.values():
        if not o.animation_data:continue
        for t in o.animation_data.nla_tracks:
            t.mute=True
            if t.name==clip:
                s=t.strips[0];o.animation_data.action=s.action;o.animation_data.action_slot=s.action_slot
    samples=[]
    for frame in range(n+1):
        scene.frame_set(frame);bpy.context.view_layer.update()
        samples.append({k:world(o) for k,o in nodes.items()})
    takes[clip]=samples
    for o in nodes.values():
        if o.animation_data:o.animation_data.action=None
        o.matrix_basis=original[o.name]
    bpy.context.view_layer.update()
assert 10<max(v['Wrapped'].translation.z for v in takes['Victory'])<11
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:o.select_set(True)
bpy.context.view_layer.objects.active=meshes[0]
bpy.ops.object.join()
skin=bpy.context.active_object;skin.name='SK_WrappedMage';skin.data.name='SK_WrappedMage'
bpy.ops.object.material_slot_remove_unused()
print('dimensions',skin.dimensions[:], 'parts',len(assignments),'materials',len(skin.material_slots))
assert 78<skin.dimensions.z<105
arm=bpy.data.armatures.new('WrappedSkeleton')
rig=bpy.data.objects.new('Armature',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name in bones:
    bone=arm.edit_bones.new(name)
    bone.head=bind[name].translation;bone.tail=bone.head+Vector((0,0,4))
    if nodes[name].parent and nodes[name].parent.name in bones:bone.parent=arm.edit_bones[nodes[name].parent.name]
bpy.ops.object.mode_set(mode='OBJECT')
skin.parent=rig
mod=skin.modifiers.new('Rigid weights','ARMATURE');mod.object=rig
for o in list(scene.objects):
    if o.type=='EMPTY':bpy.data.objects.remove(o,do_unlink=True)
for action in list(bpy.data.actions):bpy.data.actions.remove(action)
for mat in bpy.data.materials:
    if mat.node_tree:
        for node in mat.node_tree.nodes:
            if node.type=='TEX_IMAGE' and node.image:
                im=node.image
                im.filepath_raw=str(d/'Face.png');im.file_format='PNG';im.save();im.filepath='//Face.png'

for clip,frames in takes.items():
    rig.animation_data_create()
    action=rig.animation_data.action=bpy.data.actions.new(clip)
    action.use_fake_user=True
    prev={}
    for f,frame in enumerate(frames):
        scene.frame_set(f)
        for k in bones:
            p=rig.pose.bones[k]
            expected=frame[k]@bind[k].inverted_safe()@arm.bones[k].matrix_local
            p.matrix=expected
            if k in prev and p.rotation_quaternion.dot(prev[k])<0:p.rotation_quaternion.negate()
            prev[k]=p.rotation_quaternion.copy()
            p.keyframe_insert(data_path='location',frame=f)
            p.keyframe_insert(data_path='rotation_quaternion',frame=f)
            bpy.context.view_layer.update()
            assert (p.matrix.translation-expected.translation).length<.02,(clip,k,f)
    rig.animation_data.action=None
    for p in rig.pose.bones:p.matrix_basis=Matrix.Identity(4)
scene.frame_start=0;scene.frame_end=120;scene.frame_set(0)
bpy.ops.object.select_all(action='DESELECT');skin.select_set(True);rig.select_set(True)
def fbx(f,anim=False):
    bpy.ops.export_scene.fbx(filepath=str(d/f),use_selection=True,object_types={'ARMATURE','MESH'},add_leaf_bones=False,
        use_mesh_modifiers=True,use_armature_deform_only=True,mesh_smooth_type='FACE',armature_nodetype='NULL',
        axis_forward='-Y',axis_up='Z',use_space_transform=True,apply_unit_scale=True,
        bake_anim=anim,bake_anim_step=1,bake_anim_simplify_factor=0,bake_anim_use_nla_strips=False,
        bake_anim_use_all_actions=False,path_mode='STRIP',embed_textures=False)
fbx('SK_WrappedMage.fbx')
for name in takes:
    rig.animation_data.action=bpy.data.actions[name];scene.frame_end=len(takes[name])-1;scene.frame_set(0)
    fbx('A_'+name+'.fbx',True)
rig.animation_data.action=bpy.data.actions['Idle'];scene.frame_end=120;scene.frame_set(0)
print('rig',len(arm.bones),'verts',len(skin.data.vertices))
assert all(len(v.groups)==1 and abs(v.groups[0].weight-1)<1e-5 for v in skin.data.vertices)
for fb in d.glob('*.fbx'):
    raw=fb.read_bytes()
    raw=re.sub(rb'[A-Za-z]:[\\/][^\x00-\x1f]{0,360}?[\\/]Face[.]png',lambda m: b'./'+b'/'*(len(m[0])-10)+b'Face.png',raw)
    assert b'users' not in raw.lower()
    fb.write_bytes(raw)
for file in ['SK_WrappedMage','A_Idle','A_Victory']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=30
    bpy.context.scene.unit_settings.scale_length=.01
    bpy.ops.import_scene.fbx(filepath=str(d/(file+'.fbx')),ignore_leaf_bones=False,anim_offset=0)
    back=next(x for x in bpy.context.scene.objects if x.type=='ARMATURE')
    model=next(x for x in bpy.context.scene.objects if x.type=='MESH')
    assert any(im.size[0]==512 for im in bpy.data.images), [(im.name,im.size[0]) for im in bpy.data.images]
    assert len(back.data.bones)==10
    assert len([bone for bone in back.data.bones if not bone.parent])==1
    assert 77<model.dimensions.z<106
    assert all(len(v.groups)>0 for v in model.data.vertices)
    print('verified',file,len(back.data.bones),model.dimensions.z,len(bpy.data.actions))
    if file.startswith('A_'):
        assert len(bpy.data.actions)>=1
        f=13 if file=='A_Idle' else 31
        bpy.context.scene.frame_set(f)
        wanted=takes[file[2:]][f]
        for bone in bones:
            p=back.pose.bones[bone]
            delta=((back.matrix_world@p.matrix).translation-wanted[bone].translation).length
            assert delta < .2, (bone, delta)
print('rig and animation checked')
