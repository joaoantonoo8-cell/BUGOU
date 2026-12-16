from pathlib import Path
import math
import trimesh
import numpy as np
from trimesh.visual.material import PBRMaterial

OUT = Path(__file__).resolve().parent / 'bugou-v23' / 'assets' / 'avatars'
OUT.mkdir(parents=True, exist_ok=True)

AVATARS = {
    'bot':   {'main':'#56DCCA','accent':'#F7C85C','dark':'#16243A','light':'#EAFBFF','style':'bot'},
    'slime': {'main':'#84E66B','accent':'#D7FF8A','dark':'#18392B','light':'#F4FFE9','style':'slime'},
    'cat':   {'main':'#FFA568','accent':'#FFE0BD','dark':'#342238','light':'#FFF3E8','style':'cat'},
    'ghost': {'main':'#B9CCFF','accent':'#FFFFFF','dark':'#39426B','light':'#F5F8FF','style':'ghost'},
    'alien': {'main':'#A78BFA','accent':'#7AF3E8','dark':'#211A49','light':'#F4F0FF','style':'alien'},
    'cube':  {'main':'#72B9F6','accent':'#FFE17B','dark':'#1D3152','light':'#F0F8FF','style':'cube'},
    'fox':   {'main':'#F47B50','accent':'#FFF0DC','dark':'#42253B','light':'#FFF8EC','style':'fox'},
    'orb':   {'main':'#D88BFA','accent':'#FFE47A','dark':'#35224D','light':'#FAF1FF','style':'orb'},
}

def rgb(hexv):
    h=hexv.lstrip('#')
    return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))

def material(name, color, metallic=0.12, roughness=0.38, emissive=0.0, alpha=1.0):
    c=rgb(color)
    return PBRMaterial(name=name, baseColorFactor=(*c,alpha), metallicFactor=metallic,
                       roughnessFactor=roughness, emissiveFactor=tuple(v*emissive for v in c), alphaMode='BLEND' if alpha<1 else 'OPAQUE')

def sphere(scale=(1,1,1), subdivisions=2):
    m=trimesh.creation.icosphere(subdivisions=subdivisions, radius=1)
    m.apply_scale(scale)
    return m

def box(scale=(1,1,1), bevel_hint=False):
    m=trimesh.creation.box(extents=scale)
    return m

def cyl(radius=.1, height=.4, sections=16):
    m=trimesh.creation.cylinder(radius=radius, height=height, sections=sections)
    # local cylinder is Z-up; avatar uses Y-up
    m.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2, [1,0,0]))
    return m

def cone(radius=.2, height=.5, sections=12):
    m=trimesh.creation.cone(radius=radius, height=height, sections=sections)
    m.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2, [1,0,0]))
    return m

def torus(major=.5, minor=.045, sections=32):
    m=trimesh.creation.torus(major_radius=major, minor_radius=minor, major_sections=sections, minor_sections=8)
    # Blender / glTF asset torus ring should lie in XZ (normal Y)
    m.apply_transform(trimesh.transformations.rotation_matrix(math.pi/2, [1,0,0]))
    return m

def T(pos=(0,0,0), rot=(0,0,0)):
    mat=trimesh.transformations.euler_matrix(*rot, axes='sxyz')
    mat[:3,3]=pos
    return mat

class Avatar:
    def __init__(self, avatar_id, palette):
        self.id=avatar_id; self.p=palette; self.scene=trimesh.Scene()
        self.scene.graph.update(frame_to='BUGOU_ROOT', frame_from='world', matrix=np.eye(4))
        self.mats={
            'main':material('Enamel_'+avatar_id,palette['main'],.32,.27,.08),
            'accent':material('Accent_'+avatar_id,palette['accent'],.42,.24,.12),
            'dark':material('Graphite_'+avatar_id,palette['dark'],.22,.31,.015),
            'light':material('Porcelain_'+avatar_id,palette['light'],.08,.23,.02),
            'black':material('Face_'+avatar_id,'#101522',.05,.22),
            'glow':material('Glow_'+avatar_id,palette['accent'],.55,.19,.48),
            'pink':material('Blush_'+avatar_id,'#FF83A7',.08,.3,.05),
        }
        self.node('Torso', 'BUGOU_ROOT', T())
        self.node('Head', 'BUGOU_ROOT', T((0,1.55,0)))
        self.node('Arm_L', 'BUGOU_ROOT', T((-.48,1.27,0)))
        self.node('Arm_R', 'BUGOU_ROOT', T((.48,1.27,0)))
        self.node('Leg_L', 'BUGOU_ROOT', T((-.22,.53,0)))
        self.node('Leg_R', 'BUGOU_ROOT', T((.22,.53,0)))
        self.node('Tail', 'BUGOU_ROOT', T((0,.65,.46)))
        self.node('Accessory', 'BUGOU_ROOT', T())
        self.part('Torso_Main', sphere((.48,.55,.38),3), 'main', 'Torso', (0,.95,0))
        self.part('Chest_Plate', box((.48,.2,.045)), 'accent', 'Torso', (0,1.05,-.365))
        # Shared jointed arms and legs. Limb pivots are named for browser animation.
        for side, label in [(-1,'L'),(1,'R')]:
            self.part(f'Arm_{label}_Upper', sphere((.16,.29,.16),2), 'main', f'Arm_{label}', (0,-.18,0))
            self.part(f'Arm_{label}_Cuff', sphere((.17,.105,.17),2), 'accent', f'Arm_{label}', (0,-.39,0))
            self.part(f'Arm_{label}_Hand', sphere((.145,.145,.145),2), 'light', f'Arm_{label}', (0,-.52,-.01))
            self.part(f'Leg_{label}_Upper', sphere((.16,.29,.17),2), 'dark', f'Leg_{label}', (0,-.16,0))
            self.part(f'Leg_{label}_Boot', box((.34,.17,.43)), 'dark', f'Leg_{label}', (0,-.38,-.075))
            self.part(f'Leg_{label}_Sole', box((.32,.045,.41)), 'accent', f'Leg_{label}', (0,-.47,-.08))
        # Floating low-profile ground ring
        self.part('Ground_Ring', torus(.59,.025,40), 'glow', 'BUGOU_ROOT', (0,.055,0))
        self.build_face()
        self.build_species()

    def node(self, name, parent, matrix):
        self.scene.graph.update(frame_to=name, frame_from=parent, matrix=matrix)

    def part(self, name, geom, mat_key, parent='BUGOU_ROOT', pos=(0,0,0), rot=(0,0,0)):
        pos = list(pos)
        if parent == 'Head': pos[1] -= 1.55
        if parent == 'Tail': pos[1] -= .65; pos[2] -= .46
        geom.visual=trimesh.visual.TextureVisuals(material=self.mats[mat_key])
        self.scene.add_geometry(geom, geom_name=name+'_Geometry', node_name=name,
                                parent_node_name=parent, transform=T(pos,rot))

    def build_face(self):
        # Eye plates face toward -Z.
        self.part('Eye_L_Socket', sphere((.095,.13,.045),2), 'light', 'Head', (-.19,1.72,-.35))
        self.part('Eye_R_Socket', sphere((.095,.13,.045),2), 'light', 'Head', (.19,1.72,-.35))
        self.part('Eye_L', sphere((.052,.083,.035),2), 'black', 'Head', (-.19,1.72,-.389))
        self.part('Eye_R', sphere((.052,.083,.035),2), 'black', 'Head', (.19,1.72,-.389))
        self.part('Eye_L_Glint', sphere((.018,.025,.012),2), 'light', 'Head', (-.205,1.755,-.421))
        self.part('Eye_R_Glint', sphere((.018,.025,.012),2), 'light', 'Head', (.175,1.755,-.421))
        self.part('Mouth', box((.14,.035,.035)), 'dark', 'Head', (0,1.42,-.37))

    def build_species(self):
        sid=self.id; p=self.p
        if sid=='bot':
            self.part('Bot_Head', box((.9,.72,.72)), 'main','Head',(0,1.75,0))
            self.part('Bot_Visor', box((.7,.25,.05)), 'dark','Head',(0,1.78,-.376))
            for x in [-.19,.19]:
                self.part('Bot_Lens_'+str(x), sphere((.085,.085,.035),2),'glow','Head',(x,1.79,-.414))
            self.part('Bot_Antenna',cyl(.045,.26,12),'accent','Accessory',(0,2.24,0))
            self.part('Bot_Antenna_Light',sphere((.12,.12,.12),2),'glow','Accessory',(0,2.4,0))
            self.part('Bot_Backpack',box((.5,.48,.2)),'dark','Torso',(0,1.0,.32))
            self.part('Bot_Badge',box((.24,.13,.045)),'glow','Torso',(0,.82,-.405))
        elif sid=='slime':
            self.part('Slime_Blob',sphere((.7,.75,.62),3),'main','Torso',(0,.72,0))
            self.part('Slime_CrownBubble',sphere((.2,.2,.2),2),'glow','Head',(.23,1.53,-.08))
            self.part('Slime_Splash_L',sphere((.2,.1,.2),2),'accent','Torso',(-.53,.29,0))
            self.part('Slime_Splash_R',sphere((.2,.1,.2),2),'accent','Torso',(.53,.29,0))
            self.part('Slime_FaceBase',sphere((.38,.23,.04),2),'accent','Head',(0,1.0,-.565))
        elif sid=='cat':
            self.part('Cat_Head',sphere((.54,.48,.48),3),'main','Head',(0,1.68,-.02))
            self.part('Cat_Ear_L',cone(.24,.58,5),'main','Head',(-.34,2.07,0),(0,0,-.12))
            self.part('Cat_Ear_R',cone(.24,.58,5),'main','Head',(.34,2.07,0),(0,0,.12))
            self.part('Cat_EarInner_L',sphere((.11,.19,.04),2),'pink','Head',(-.34,2.08,-.18))
            self.part('Cat_EarInner_R',sphere((.11,.19,.04),2),'pink','Head',(.34,2.08,-.18))
            self.part('Cat_Muzzle',sphere((.2,.14,.12),2),'light','Head',(0,1.48,-.44))
            self.part('Cat_Nose',sphere((.06,.045,.04),2),'pink','Head',(0,1.53,-.55))
            self.part('Tail_Pivot', sphere((.11,.11,.11),2),'main','Tail',(0,.65,.46))
            self.part('Tail_Fluff',cone(.24,.95,10),'main','Tail',(0,.45,.98),(math.pi/2,0,0))
            self.part('Tail_Tip',sphere((.18,.18,.18),2),'light','Tail',(0,.45,1.38))
        elif sid=='ghost':
            self.part('Ghost_Dome',sphere((.58,.66,.52),3),'main','Head',(0,1.35,0))
            self.part('Ghost_Skirt',cyl(.55,.55,32),'main','Torso',(0,.48,0))
            self.part('Ghost_Halo',torus(.42,.035,32),'light','Accessory',(0,2.12,0))
            for x in [-.42,.42]:
                self.part('Ghost_Float_'+str(x),sphere((.15,.2,.15),2),'light','Torso',(x,.42,0))
        elif sid=='alien':
            self.part('Alien_Head',sphere((.55,.72,.49),3),'main','Head',(0,1.62,-.02))
            for x in [-.23,.23]:
                self.part('Alien_Eye_'+str(x),sphere((.17,.28,.075),3),'dark','Head',(x,1.68,-.44))
                self.part('Alien_Glint_'+str(x),sphere((.05,.075,.025),2),'light','Head',(x-.035,1.77,-.51))
            self.part('Alien_Antenna',cyl(.035,.3,12),'accent','Accessory',(0,2.34,0))
            self.part('Alien_AntennaOrb',sphere((.14,.14,.14),2),'glow','Accessory',(0,2.53,0))
            self.part('Alien_ChestCore',sphere((.19,.19,.08),2),'glow','Torso',(0,1.0,-.38))
        elif sid=='cube':
            self.part('Cube_Head',box((.94,.76,.86)),'main','Head',(0,1.75,0))
            self.part('Cube_HeadTrim',box((1.0,.07,.9)),'accent','Head',(0,1.39,0))
            self.part('Cube_Eye_L',sphere((.08,.1,.04),2),'dark','Head',(-.2,1.81,-.45))
            self.part('Cube_Eye_R',sphere((.08,.1,.04),2),'dark','Head',(.2,1.81,-.45))
            self.part('Cube_Visor',box((.35,.07,.045)),'accent','Head',(0,1.58,-.455))
            self.part('Cube_BackCore',box((.38,.4,.18)),'dark','Torso',(0,1.0,.3))
        elif sid=='fox':
            self.part('Fox_Head',sphere((.52,.48,.48),3),'main','Head',(0,1.67,-.02))
            self.part('Fox_Ear_L',cone(.2,.58,6),'main','Head',(-.32,2.05,0),(0,0,-.15))
            self.part('Fox_Ear_R',cone(.2,.58,6),'main','Head',(.32,2.05,0),(0,0,.15))
            self.part('Fox_Muzzle',sphere((.25,.18,.18),2),'light','Head',(0,1.48,-.44))
            self.part('Fox_Nose',sphere((.07,.06,.05),2),'dark','Head',(0,1.52,-.59))
            self.part('Fox_TailBase',sphere((.2,.22,.2),2),'main','Tail',(0,.75,.48))
            self.part('Fox_Tail',cone(.31,1.0,12),'main','Tail',(0,.55,1.02),(math.pi/2,0,0))
            self.part('Fox_TailTip',sphere((.22,.22,.22),2),'light','Tail',(0,.55,1.38))
            self.part('Fox_Belly',sphere((.32,.38,.12),2),'light','Torso',(0,.86,-.34))
        elif sid=='orb':
            self.part('Orb_Body',sphere((.68,.68,.68),3),'main','Torso',(0,1.15,0))
            self.part('Orb_Ring_Outer',torus(.88,.055,48),'glow','Accessory',(0,1.15,0),(.5,0,.25))
            self.part('Orb_Ring_Inner',torus(.68,.026,40),'accent','Accessory',(0,1.15,0),(-.35,.15,0))
            self.part('Orb_Core',sphere((.24,.24,.24),2),'glow','Torso',(0,1.15,-.57))
        # Add a little shoulder insignia to every character.
        self.part('Shoulder_Pin_L',sphere((.09,.09,.09),2),'accent','Torso',(-.42,1.28,-.05))
        self.part('Shoulder_Pin_R',sphere((.09,.09,.09),2),'accent','Torso',(.42,1.28,-.05))

    def build(self):
        path=OUT/f'{self.id}.glb'
        data=self.scene.export(file_type='glb')
        path.write_bytes(data)
        loaded=trimesh.load(path, force='scene')
        if not isinstance(loaded,trimesh.Scene): raise RuntimeError(f'{path} did not reload as scene')
        if len(loaded.geometry)<20: raise RuntimeError(f'{self.id}: too few mesh parts: {len(loaded.geometry)}')
        bounds=loaded.to_geometry().bounds
        print(f'{self.id:6s} | {len(loaded.geometry):3d} meshes | {len(data):7d} bytes | bounds {bounds.tolist()}')
        return path

for avatar_id,palette in AVATARS.items():
    Avatar(avatar_id,palette).build()
