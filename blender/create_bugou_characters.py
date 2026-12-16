"""BUGOU?! Character Studio
Run this file from Blender's Scripting workspace (Blender 4.1+).
It creates one editable .blend scene with eight separated character collections,
rigs, five NLA animation clips per character, and exports eight GLB files.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

OUT = Path.home() / "BUGOU_Blender_Character_Pack"
ASSET_OUT = OUT / "assets" / "avatars"
OUT.mkdir(parents=True, exist_ok=True)
ASSET_OUT.mkdir(parents=True, exist_ok=True)

PALETTES = {
    "bot":   ("Bot",       (0.12,0.78,0.70,1), (1.0,0.77,0.29,1), (0.06,0.10,0.18,1), (0.90,0.98,1,1)),
    "slime": ("Geleca",    (0.38,0.82,0.27,1), (0.78,1.0,0.42,1), (0.06,0.20,0.13,1), (0.92,1.0,0.84,1)),
    "cat":   ("Gato",      (0.96,0.48,0.22,1), (1.0,0.78,0.56,1), (0.20,0.10,0.18,1), (1.0,0.92,0.82,1)),
    "ghost": ("Fantasma", (0.62,0.72,0.98,1), (0.94,0.97,1,1), (0.16,0.19,0.32,1), (0.97,0.99,1,1)),
    "alien": ("Alien",     (0.55,0.40,0.92,1), (0.30,0.92,0.85,1), (0.12,0.08,0.27,1), (0.95,0.91,1,1)),
    "cube":  ("Cubo",      (0.30,0.61,0.92,1), (1.0,0.82,0.36,1), (0.08,0.16,0.29,1), (0.88,0.95,1,1)),
    "fox":   ("Raposa",    (0.91,0.32,0.16,1), (1.0,0.88,0.72,1), (0.20,0.09,0.17,1), (1.0,0.96,0.88,1)),
    "orb":   ("Orbe",      (0.75,0.39,0.93,1), (1.0,0.82,0.32,1), (0.18,0.09,0.27,1), (0.98,0.91,1,1)),
}

# Ensure Blender's built-in glTF exporter is available when the installation includes it.
try:
    bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
except Exception:
    pass

# Start clean.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = 1500
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.world.color = (0.025, 0.035, 0.075)


def make_material(name, color, metallic=0.18, roughness=0.3, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = color
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = color
        bsdf.inputs['Emission Strength'].default_value = emission
    return mat


def move_to_collection(obj, collection):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)


def build_rig(name, collection):
    arm_data = bpy.data.armatures.new(name + '_RigData')
    rig = bpy.data.objects.new(name + '_Rig', arm_data)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bones = arm_data.edit_bones
    for bone in list(bones):
        bones.remove(bone)
    root = bones.new('Root')
    root.head = (0,0,0.08); root.tail = (0,0,0.98)
    head = bones.new('Head')
    head.head = (0,0,1.35); head.tail = (0,0,2.28); head.parent = root
    arm_l = bones.new('Arm_L')
    arm_l.head = (-0.48,0,1.28); arm_l.tail = (-0.62,0,0.72); arm_l.parent = root
    arm_r = bones.new('Arm_R')
    arm_r.head = (0.48,0,1.28); arm_r.tail = (0.62,0,0.72); arm_r.parent = root
    leg_l = bones.new('Leg_L')
    leg_l.head = (-0.22,0,0.55); leg_l.tail = (-0.22,0,0.08); leg_l.parent = root
    leg_r = bones.new('Leg_R')
    leg_r.head = (0.22,0,0.55); leg_r.tail = (0.22,0,0.08); leg_r.parent = root
    tail = bones.new('Tail')
    tail.head = (0,0.34,0.72); tail.tail = (0,0.88,0.94); tail.parent = root
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.show_in_front = True
    rig.display_type = 'WIRE'
    rig.animation_data_create()
    return rig


def parent_to_bone(obj, rig, bone_name):
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = 'BONE'
    obj.parent_bone = bone_name
    obj.matrix_world = world


def add_part(name, primitive, loc, scale, material, collection, rig, bone='Root', bevel=0.0, rotation=None):
    if primitive == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=loc)
    elif primitive == 'cube':
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    elif primitive == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=1, radius2=0, depth=1, location=loc)
    elif primitive == 'cylinder':
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1, depth=1, location=loc)
    elif primitive == 'torus':
        bpy.ops.mesh.primitive_torus_add(major_segments=40, minor_segments=10, location=loc)
    else:
        raise ValueError('Primitive desconhecido: ' + primitive)
    obj = bpy.context.object
    obj.name = name
    move_to_collection(obj, collection)
    obj.scale = scale
    if rotation:
        obj.rotation_euler = rotation
    obj.data.materials.append(material)
    if primitive == 'sphere':
        for poly in obj.data.polygons: poly.use_smooth = True
    if primitive == 'cube' and bevel > 0:
        mod = obj.modifiers.new('Soft_Edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod2 = obj.modifiers.new('Weighted_Corners', 'WEIGHTED_NORMAL')
    parent_to_bone(obj, rig, bone)
    return obj


def make_animation(rig, action_name, duration, pose_fn):
    action = bpy.data.actions.new(name=action_name)
    rig.animation_data.action = action
    frames = [1, max(2, duration//2), duration]
    for frame in frames:
        scene.frame_set(frame)
        for pb in rig.pose.bones:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = (0,0,0)
        pose_fn(rig, frame, duration)
        for pb in rig.pose.bones:
            pb.keyframe_insert(data_path='rotation_euler', frame=frame, group=pb.name)
    track = rig.animation_data.nla_tracks.get('BUGOU_Animations')
    if track is None:
        track = rig.animation_data.nla_tracks.new()
        track.name = 'BUGOU_Animations'
    cursor = int(rig.get('bugou_nla_cursor', 1))
    strip = track.strips.new(action_name, cursor, action)
    strip.name = action_name
    strip.blend_type = 'REPLACE'
    rig['bugou_nla_cursor'] = cursor + duration + 3
    rig.animation_data.action = None
    return action


def animate_character(rig, avatar_id):
    def idle(r, f, d):
        t=(f-1)/(d-1)*math.tau
        r.pose.bones['Head'].rotation_euler[0]=math.sin(t)*0.025
        r.pose.bones['Arm_L'].rotation_euler[0]=math.sin(t)*0.025
        r.pose.bones['Arm_R'].rotation_euler[0]=-math.sin(t)*0.025
        r.pose.bones['Tail'].rotation_euler[0]=math.sin(t)*0.08
    def walk(r, f, d):
        t=(f-1)/(d-1)*math.tau
        swing=math.sin(t)*0.52
        r.pose.bones['Arm_L'].rotation_euler[0]=swing
        r.pose.bones['Arm_R'].rotation_euler[0]=-swing
        r.pose.bones['Leg_L'].rotation_euler[0]=-swing*.9
        r.pose.bones['Leg_R'].rotation_euler[0]=swing*.9
        r.pose.bones['Head'].rotation_euler[0]=math.sin(t*2)*.035
        r.pose.bones['Tail'].rotation_euler[0]=math.sin(t*1.5)*.2
    def run(r, f, d):
        t=(f-1)/(d-1)*math.tau
        swing=math.sin(t)*.82
        r.pose.bones['Arm_L'].rotation_euler[0]=swing
        r.pose.bones['Arm_R'].rotation_euler[0]=-swing
        r.pose.bones['Leg_L'].rotation_euler[0]=-swing*1.1
        r.pose.bones['Leg_R'].rotation_euler[0]=swing*1.1
        r.pose.bones['Head'].rotation_euler[0]=-.08
        r.pose.bones['Tail'].rotation_euler[0]=math.sin(t*1.7)*.3
    def jump(r, f, d):
        t=(f-1)/(d-1)
        r.pose.bones['Arm_L'].rotation_euler[0]=-.25-math.sin(t*math.pi)*.8
        r.pose.bones['Arm_R'].rotation_euler[0]=-.25-math.sin(t*math.pi)*.8
        r.pose.bones['Leg_L'].rotation_euler[0]=math.sin(t*math.pi)*.48
        r.pose.bones['Leg_R'].rotation_euler[0]=math.sin(t*math.pi)*.48
        r.pose.bones['Head'].rotation_euler[0]=-.1*math.sin(t*math.pi)
    def skill(r, f, d):
        t=(f-1)/(d-1)
        pulse=math.sin(t*math.pi)
        r.pose.bones['Arm_L'].rotation_euler[0]=-.65*pulse
        r.pose.bones['Arm_R'].rotation_euler[0]=-.65*pulse
        r.pose.bones['Head'].rotation_euler[1]=.18*pulse
        r.pose.bones['Tail'].rotation_euler[0]=.38*pulse
    make_animation(rig, 'Idle', 24, idle)
    make_animation(rig, 'Walk', 24, walk)
    make_animation(rig, 'Run', 16, run)
    make_animation(rig, 'Jump', 20, jump)
    make_animation(rig, 'Skill', 18, skill)
    scene.frame_set(1)


def build_character(avatar_id, index):
    label, main_col, accent_col, dark_col, light_col = PALETTES[avatar_id]
    collection = bpy.data.collections.new('AVATAR_' + avatar_id.upper())
    scene.collection.children.link(collection)
    mats = {
        'main': make_material(avatar_id+'_Enamel', main_col, .32,.26,.08),
        'accent': make_material(avatar_id+'_Accent', accent_col,.42,.22,.2),
        'dark': make_material(avatar_id+'_Graphite',dark_col,.28,.3,.02),
        'light': make_material(avatar_id+'_Porcelain',light_col,.08,.22,.03),
        'black': make_material(avatar_id+'_Face','#',.0,.22) if False else make_material(avatar_id+'_Face',(0.025,.035,.07,1),.05,.2,.01),
        'glow': make_material(avatar_id+'_Glow',accent_col,.55,.18,.65),
    }
    rig = build_rig(avatar_id.upper(), collection)
    # Shared toy-like torso, arms, hands, boots and shoulder joints.
    add_part(avatar_id+'_Torso_Core','sphere',(0,0,.98),(.48,.39,.56),mats['main'],collection,rig,'Root')
    add_part(avatar_id+'_Chest_Plate','cube',(0,-.365,1.02),(.46,.09,.2),mats['accent'],collection,rig,'Root',.06)
    for side, suffix in [(-1,'L'),(1,'R')]:
        add_part(avatar_id+'_Arm_'+suffix,'sphere',(side*.53,0,1.0),(.17,.18,.38),mats['main'],collection,rig,'Arm_'+suffix)
        add_part(avatar_id+'_Wrist_'+suffix,'sphere',(side*.57,-.015,.69),(.17,.17,.16),mats['accent'],collection,rig,'Arm_'+suffix)
        add_part(avatar_id+'_Hand_'+suffix,'sphere',(side*.58,-.02,.57),(.15,.15,.14),mats['light'],collection,rig,'Arm_'+suffix)
        add_part(avatar_id+'_Leg_'+suffix,'sphere',(side*.22,0,.31),(.17,.18,.3),mats['dark'],collection,rig,'Leg_'+suffix)
        add_part(avatar_id+'_Boot_'+suffix,'cube',(side*.22,-.06,.11),(.34,.48,.17),mats['dark'],collection,rig,'Leg_'+suffix,.07)
        add_part(avatar_id+'_BootStripe_'+suffix,'cube',(side*.22,-.305,.15),(.28,.035,.055),mats['accent'],collection,rig,'Leg_'+suffix,.015)
        add_part(avatar_id+'_ShoulderPin_'+suffix,'sphere',(side*.43,-.20,1.27),(.09,.07,.09),mats['glow'],collection,rig,'Root')
    # Distinctive face and silhouette per character; Blender Z-up, face toward -Y.
    if avatar_id == 'bot':
        add_part('Head','cube',(0,0,1.76),(.94,.78,.76),mats['main'],collection,rig,'Head',.16)
        add_part('Bot_Visor','cube',(0,-.405,1.78),(.75,.08,.27),mats['dark'],collection,rig,'Head',.05)
        for x in (-.2,.2):
            add_part('Bot_Eye_'+str(x),'sphere',(x,-.46,1.79),(.09,.055,.09),mats['glow'],collection,rig,'Head')
        add_part('Bot_Antenna','cylinder',(0,0,2.25),(.045,.045,.22),mats['accent'],collection,rig,'Head')
        add_part('Bot_AntennaOrb','sphere',(0,0,2.4),(.13,.13,.13),mats['glow'],collection,rig,'Head')
        add_part('Bot_Pack','cube',(0,.37,.99),(.5,.28,.48),mats['dark'],collection,rig,'Root',.09)
    elif avatar_id == 'slime':
        add_part('Slime_Blob','sphere',(0,0,.79),(.72,.62,.76),mats['main'],collection,rig,'Root')
        add_part('Head','sphere',(0,0,1.23),(.45,.40,.26),mats['main'],collection,rig,'Head')
        add_part('Slime_Bubble','sphere',(.25,0,1.64),(.19,.19,.19),mats['glow'],collection,rig,'Head')
        for x in (-.2,.2): add_part('Slime_Eye_'+str(x),'sphere',(x,-.36,1.29),(.065,.045,.075),mats['dark'],collection,rig,'Head')
    elif avatar_id == 'cat':
        add_part('Head','sphere',(0,0,1.7),(.53,.46,.48),mats['main'],collection,rig,'Head')
        for x, rot in [(-.33,-.15),(.33,.15)]:
            add_part('Cat_Ear_'+str(x),'cone',(x,0,2.08),(.23,.23,.36),mats['main'],collection,rig,'Head',rotation=(0,rot,0))
            add_part('Cat_EarInner_'+str(x),'sphere',(x,-.17,2.09),(.11,.045,.19),mats['accent'],collection,rig,'Head')
        add_part('Cat_Muzzle','sphere',(0,-.43,1.49),(.22,.13,.15),mats['light'],collection,rig,'Head')
        add_part('Cat_Nose','sphere',(0,-.55,1.55),(.06,.04,.05),mats['accent'],collection,rig,'Head')
        add_part('Tail','sphere',(0,.5,.83),(.16,.18,.18),mats['main'],collection,rig,'Tail')
        add_part('Cat_TailFluff','sphere',(0,.78,1.05),(.19,.2,.34),mats['main'],collection,rig,'Tail')
    elif avatar_id == 'ghost':
        add_part('Head','sphere',(0,0,1.36),(.59,.52,.68),mats['main'],collection,rig,'Head')
        add_part('Ghost_Skirt','cylinder',(0,0,.69),(.58,.58,.38),mats['main'],collection,rig,'Root')
        add_part('Ghost_Halo','torus',(0,0,2.14),(.43,.43,.035),mats['glow'],collection,rig,'Head',rotation=(math.pi/2,0,0))
        for x in (-.2,.2): add_part('Ghost_Eye_'+str(x),'sphere',(x,-.49,1.45),(.07,.04,.09),mats['dark'],collection,rig,'Head')
    elif avatar_id == 'alien':
        add_part('Head','sphere',(0,0,1.66),(.56,.46,.72),mats['main'],collection,rig,'Head')
        for x in (-.23,.23):
            add_part('Alien_Eye_'+str(x),'sphere',(x,-.42,1.7),(.16,.08,.27),mats['dark'],collection,rig,'Head')
            add_part('Alien_Glint_'+str(x),'sphere',(x-.04,-.49,1.81),(.045,.025,.07),mats['light'],collection,rig,'Head')
        add_part('Alien_Antenna','cylinder',(0,0,2.31),(.035,.035,.2),mats['accent'],collection,rig,'Head')
        add_part('Alien_AntennaOrb','sphere',(0,0,2.46),(.13,.13,.13),mats['glow'],collection,rig,'Head')
        add_part('Alien_Core','sphere',(0,-.4,1.0),(.18,.06,.18),mats['glow'],collection,rig,'Root')
    elif avatar_id == 'cube':
        add_part('Head','cube',(0,0,1.74),(.95,.85,.82),mats['main'],collection,rig,'Head',.15)
        add_part('Cube_FacePlate','cube',(0,-.445,1.74),(.72,.06,.32),mats['accent'],collection,rig,'Head',.05)
        for x in (-.2,.2): add_part('Cube_Eye_'+str(x),'sphere',(x,-.49,1.78),(.075,.04,.09),mats['dark'],collection,rig,'Head')
        add_part('Cube_BackCore','cube',(0,.35,.99),(.42,.22,.42),mats['dark'],collection,rig,'Root',.07)
    elif avatar_id == 'fox':
        add_part('Head','sphere',(0,0,1.68),(.51,.46,.48),mats['main'],collection,rig,'Head')
        for x,rot in [(-.31,-.12),(.31,.12)]: add_part('Fox_Ear_'+str(x),'cone',(x,0,2.05),(.2,.2,.36),mats['main'],collection,rig,'Head',rotation=(0,rot,0))
        add_part('Fox_Muzzle','sphere',(0,-.43,1.49),(.26,.15,.17),mats['light'],collection,rig,'Head')
        add_part('Fox_Nose','sphere',(0,-.57,1.53),(.07,.04,.05),mats['dark'],collection,rig,'Head')
        add_part('Tail','sphere',(0,.51,.82),(.21,.22,.21),mats['main'],collection,rig,'Tail')
        add_part('Fox_TailFluff','cone',(0,.82,1.03),(.28,.28,.56),mats['main'],collection,rig,'Tail')
        add_part('Fox_TailTip','sphere',(0,.83,1.47),(.19,.19,.19),mats['light'],collection,rig,'Tail')
        add_part('Fox_Belly','sphere',(0,-.37,.94),(.31,.08,.38),mats['light'],collection,rig,'Root')
    else:  # orb
        add_part('Head','sphere',(0,0,1.15),(.65,.65,.65),mats['main'],collection,rig,'Head')
        add_part('Orb_Ring_Outer','torus',(0,0,1.15),(.88,.88,.06),mats['glow'],collection,rig,'Head',rotation=(math.pi/2,.25,.25))
        add_part('Orb_Ring_Inner','torus',(0,0,1.15),(.69,.69,.035),mats['accent'],collection,rig,'Head',rotation=(math.pi/2,-.3,0))
        add_part('Orb_Core','sphere',(0,-.57,1.15),(.2,.12,.2),mats['glow'],collection,rig,'Head')
    # Small studio base disc, parented to root.
    add_part('Ground_Ring','torus',(0,0,.045),(.61,.61,.025),mats['glow'],collection,rig,'Root',rotation=(math.pi/2,0,0))
    # Place the avatar on a display lineup in the master file. The exporter recentres it for GLB.
    rig.location.x = (index - 3.5) * 3.1
    animate_character(rig, avatar_id)
    return collection, rig


CHARACTERS=[]
for i, avatar_id in enumerate(PALETTES):
    collection, rig = build_character(avatar_id, i)
    CHARACTERS.append((avatar_id, collection, rig))

# Add a simple studio floor and lighting to the editable master project.
studio = bpy.data.collections.new('STUDIO_PREVIEW')
scene.collection.children.link(studio)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0,0,-.09))
floor = bpy.context.object; floor.name='Studio_Floor'; move_to_collection(floor,studio)
floor_mat = make_material('Studio_Midnight',(0.025,0.04,0.085,1),.25,.5)
floor.data.materials.append(floor_mat)
for name, loc, power, color, size in [
    ('Key',(0,-8,12),1800,(0.38,0.78,1.0),9),
    ('Rim',(0,7,9),2200,(1.0,0.25,0.56),8),
    ('Fill',(-10,-1,6),1000,(0.55,0.48,1.0),7),
]:
    data=bpy.data.lights.new(name,'AREA'); data.energy=power; data.color=color; data.shape='DISK'; data.size=size
    obj=bpy.data.objects.new(name,data); studio.objects.link(obj); obj.location=loc
    obj.rotation_euler=(Vector((0,0,1))-obj.location).to_track_quat('-Z','Y').to_euler()

# Camera aimed at the full cast lineup.
cam_data=bpy.data.cameras.new('BUGOU_Studio_Camera')
cam=bpy.data.objects.new('BUGOU_Studio_Camera',cam_data); studio.objects.link(cam)
cam.location=(0,-20,9); cam.rotation_euler=(Vector((0,0,1.1))-cam.location).to_track_quat('-Z','Y').to_euler(); cam_data.lens=48
scene.camera=cam
scene.render.filepath=str(OUT/'BUGOU_Characters_Preview.png')
scene.frame_set(1)

# Export each avatar separately to GLB, with its rig and NLA clips.
for avatar_id, collection, rig in CHARACTERS:
    original_x = rig.location.x
    rig.location.x = 0
    bpy.ops.object.select_all(action='DESELECT')
    for obj in collection.objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    scene.frame_set(1)
    target = str(ASSET_OUT / (avatar_id + '.glb'))
    try:
        bpy.ops.export_scene.gltf(
            filepath=target,
            export_format='GLB',
            use_selection=True,
            export_animations=True,
            export_nla_strips=True,
            export_skins=True,
            export_materials='EXPORT',
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
        )
        print('Exportado:', target)
    except Exception as exc:
        print('Falha ao exportar', avatar_id, ':', exc)
    rig.location.x = original_x

# Select the full cast for a useful opening state, save master .blend.
bpy.ops.object.select_all(action='DESELECT')
for avatar_id, collection, rig in CHARACTERS:
    for obj in collection.objects: obj.select_set(True)
bpy.context.view_layer.objects.active = CHARACTERS[0][2]
blend_path = OUT / 'BUGOU_8_Characters.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
print('\nPRONTO!')
print('Arquivo Blender:', blend_path)
print('GLBs:', ASSET_OUT)
print('A coleção contém oito personagens separados e cada rig tem Idle, Walk, Run, Jump e Skill.')
