"""Optional Zenith controls for Blender 4.3. Run in the Text Editor to show the Wardrobe sidebar."""
bl_info = {"name": "Zenith Wardrobe", "author": "Zenith", "version": (1, 0, 0), "blender": (4, 3, 0),
           "location": "3D View > Sidebar > Wardrobe", "category": "3D View"}

import bpy
import json

DYES = ("Shirt", "Coat", "Sleeve", "Pants", "Shoe", "Accent", "Bag", "Tie")
LOOKS = {
    "Varsity": ("113100000", "ECE8DA 193D35 E5D6B8 393C41 E3DDD0 D29B49 312321 802C3A"),
    "Gallery": ("352230000", "251F25 893537 DAA76B E4D3B7 261E26 E8BF82 312321 802C3A"),
    "Evening suit": ("232210000", "F4F1EB 25354B E0CCAF 25354B 372521 B48A58 312321 792337"),
    "Rain check": ("341322000", "303137 B88A60 63534C 293747 422D25 CAAA73 614531 672639"),
    "Moto": ("327330000", "E4D9C2 2E2026 DAA76B 664136 241C1C E5AF59 312321 792337"),
    "Boardwalk": ("405101000", "397085 374245 F4E3B3 E6CDA6 F1E7D3 D2855C 523D30 C2DADC"),
    "Transit": ("663401100", "E2D4B5 293343 31363E 746F62 B64B27 E5AF74 3F332F DFC3A3"),
    "After hours": ("506330000", "5C2D43 242732 221C24 282433 2B2023 DAB370 442E32 9B2235"),
    "Trackside": ("104401000", "F3E8D7 5E2331 452B2F 20314B DADAD8 EC7441 71402C 5E2331"),
    "Office": ("202200000", "B6C7D9 364252 EBE9DF 3D434A 482F27 C5995C 2D2129 784044"),
    "Black tie": ("232540011", "F6F3EE 191C25 191B22 191C25 1B1615 CFAD70 312321 191B20"),
    "Harbour": ("808500021", "222F4C B8B1AA B1AFA7 B89975 633F28 E8BE71 302927 944837"),
    "Outrider": ("783650012", "F3E0C2 465348 A2A087 302E2A 422B21 C59958 422E21 795B42"),
    "Sunday": ("771100023", "E3DDD4 852E36 493235 364356 EFE4D2 ECD4A1 4F2E22 9C6248"),
    "Studio": ("909650030", "863044 4D3941 E6D2B6 263D57 4A291D E6BB7F 53352B 5B2D36"),
    "Metro": ("874431101", "F3EEE4 223F46 719399 313339 D0C3A1 E8B14F 693D28 953A21"),
    "Lounge": ("297530021", "E5D8BD 56384A 765863 23212A 1F1820 D9B575 49332A 97465C"),
    "City break": ("708130212", "475766 9D8A72 C5A585 D0BD9F F2EDE8 DFA657 693E29 3A3B45"),
    "Downtown": ("899630030", "1D2533 A16D48 A18F7D 26374D 271F23 F0BF77 513A34 833F46"),
    "Matinee": ("956530023", "F1D7B3 823F4D 3E2529 3C2529 261B1B E3B973 3C2421 844C29"),
    "Gi": ((10,0,10,7,0,0,0,0,0), "EEECE4 1A202C 1A202C EEECE4 15181F D0A459 342924 191B22"),
}
def objects(context):
    ctrl = context.scene.objects.get("WARDROBE")
    rig = next((o for o in context.scene.objects if o.type == "ARMATURE" and 'Wear crest' in o), None)
    return ctrl, rig

def apply(ctrl, name):
    if name == 'Hero suit':
        ctrl['01  Top'] = 0
    else:
        code, palette = LOOKS[name]
        for key, value in zip(json.loads(ctrl.users_collection[0]["Menu"]), code):
            ctrl[key] = int(value)
        for key, rgb in zip(DYES, palette.split()):
            ctrl[key][:] = [((int(rgb[j:j+2], 16)/255 + .055)/1.055)**2.4 for j in (0, 2, 4)]
    ctrl.update_tag()

class ZENITH_OT_choose(bpy.types.Operator):
    bl_idname = "zenith.choose"
    bl_label = "Choose style"
    bl_description = "Choose this garment or apply a coordinated outfit and palette"
    bl_options = {'UNDO', 'REGISTER'}
    slot: bpy.props.StringProperty()
    number: bpy.props.IntProperty()
    look: bpy.props.StringProperty()
    def execute(self, context):
        ctrl, rig = objects(context)
        if not ctrl or not rig:
            return {'CANCELLED'}
        if self.look:
            apply(ctrl, self.look)
        elif self.slot == 'Haircut':
            rig['Haircut'] = self.number
            rig['Show hair'] = True
            rig.update_tag()
        else:
            ctrl[self.slot] = self.number
            ctrl.update_tag()
        context.view_layer.update()
        return {'FINISHED'}

class ZenithPanel:
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Wardrobe'
    @classmethod
    def poll(cls, context):
        ctrl, rig = objects(context)
        return ctrl and "Menu" in ctrl.users_collection[0] and rig is not None

def buttons(layout, owner, key, names):
    grid = layout.grid_flow(columns=2, align=True, even_columns=True)
    for i, label in enumerate(names):
        if label:
            b = grid.operator('zenith.choose', text=label, depress=owner[key] == i)
            b.slot = key
            b.number = i

class ZENITH_PT_outfits(ZenithPanel, bpy.types.Panel):
    bl_label = 'Looks'
    def draw(self, context):
        layout = self.layout
        ctrl, rig = objects(context)
        layout.label(text=rig.name.split()[0], icon='ARMATURE_DATA')
        grid = layout.grid_flow(columns=2, align=True, even_columns=True)
        for name in LOOKS:
            op = grid.operator('zenith.choose', text=name)
            op.look = name
        layout.operator('zenith.choose', text='Hero suit', depress=ctrl['01  Top'] == 0).look = 'Hero suit'

class ZENITH_PT_items(ZenithPanel, bpy.types.Panel):
    bl_label = "Garments"
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        ctrl, rig = objects(context)
        for key, names in json.loads(ctrl.users_collection[0]['Menu']).items():
            if not ctrl['01  Top'] and key != '01  Top':
                break
            col = self.layout.column(align=True)
            col.label(text=key.split('  ')[-1])
            buttons(col, ctrl, key, names)

def fields(layout, ob, keys, labels=None):
    for key in keys:
        if key in ob:
            layout.prop(ob, '["' + key + '"]', text=(labels or {}).get(key,key), slider=isinstance(ob[key], float))

class ZENITH_PT_palette(ZenithPanel, bpy.types.Panel):
    bl_label = "Colors"
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        ctrl, rig = objects(context)
        if ctrl['01  Top']:
            labels = {'Shirt':'Gi jacket', 'Tie':'Belt', 'Accent':'Belt stripes'} if ctrl['01  Top'] == 10 else None
            fields(self.layout, ctrl, DYES + ('Chalk stripe',), labels)
        else:
            fields(self.layout, rig, ('Suit','Panels','Leather','Alloy','Core','Cape','Wear cape','Wear crest','Wind'))

class ZENITH_PT_body(ZenithPanel, bpy.types.Panel):
    bl_label = 'Body and hair'
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        ctrl, rig = objects(context)
        fields(self.layout,rig,('Muscle', 'Mass', 'V taper', 'Waist', 'Hips', 'Skin','Hair','Show hair'))
        buttons(self.layout, rig, 'Haircut', ('Quiff','Crop','Bob','Ponytail','Fade','Coils','Sweep','Knot','Waves'))

class ZENITH_PT_face(ZenithPanel, bpy.types.Panel):
    bl_label = 'Features and expression'
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        fields(self.layout,objects(context)[1],('Jaw','Chin','Cheekbones','Face shape','Brow slope','Brow height',
            'Eye size','Eye spacing','Nose width','Nose bridge','Lip volume','Mouth width','Smile','Blink',
            'Cheek plane','Nose tip','Chin dimple','Half smile','Freckles','Stubble','Lid depth',
            'Skin grain','Eye gleam','Iris pigment','Lip stain','Lip pigment'))

class ZENITH_OT_take(bpy.types.Operator):
    bl_idname = 'zenith.take'
    bl_label = 'Load action and grip'
    bl_options = {'REGISTER', 'UNDO'}
    take: bpy.props.StringProperty()
    def execute(self, context):
        ctrl, rig = objects(context)
        action = bpy.data.actions.get(self.take)
        if not (action and rig and ctrl):
            return {'CANCELLED'}
        rig.animation_data_create().action = action
        gear = action.get('gear', 0)
        ctrl['Right hand'] = action.get('prop', 1) if gear in (1, 2, 3) else 0
        ctrl['Left hand'] = action.get('prop', 1) if gear in (3, 4) else 0
        ctrl.update_tag()
        scene = context.scene
        scene.frame_start = 1
        scene.frame_end = int(action.frame_range[1])
        for marker in list(scene.timeline_markers):
            if marker.name in {m.name for a in bpy.data.actions for m in a.pose_markers}:
                scene.timeline_markers.remove(marker)
        for marker in action.pose_markers:
            scene.timeline_markers.new(marker.name, frame=marker.frame)
        scene.frame_set(1)
        return {'FINISHED'}

class ZENITH_PT_motion(ZenithPanel, bpy.types.Panel):
    bl_label = 'Motion and equipment'
    def draw(self, context):
        ctrl, rig = objects(context)
        layout = self.layout
        current = rig.animation_data.action if rig.animation_data else None
        layout.label(text=current.name if current else 'Select motion', icon='ACTION')
        layout.operator('screen.animation_play', text='Play / pause', icon='PLAY')
        for key in ['Right hand','Left hand']:
            layout.label(text=key)
            buttons(layout, ctrl, key, ('Empty','Sword','Baton','Staff','Bat'))
        groups = {}
        for action in bpy.data.actions:
            fields = [x.strip() for x in action.name.split('/')]
            if fields[0] not in ('Live','ME','00','01','02'):
                continue
            group = fields[1] if len(fields) == 3 else ('Original moves' if fields[0]=='ME' else 'Reel and rest')
            groups.setdefault(group, []).append((action,fields[-1]))
        for g in ['Reel and rest','Original moves','Weapon','Paired','Left','Armed','Strike','Stance','Dance','Bow','Gesture']:
            if g not in groups:
                continue
            head, body = layout.panel('zenith_' + g.replace(' ', '_'), default_closed=True)
            head.label(text=g + '  (' + str(len(groups[g])) + ')')
            if body:
                grid = body.grid_flow(columns=2, align=True, even_columns=True)
                for action, label in groups[g]:
                    grid.operator('zenith.take', text=label.replace('-', ' ').title(), depress=action == current).take = action.name

classes = (ZENITH_OT_choose, ZENITH_OT_take, ZENITH_PT_motion, ZENITH_PT_outfits, ZENITH_PT_items, ZENITH_PT_palette, ZENITH_PT_body, ZENITH_PT_face)
def register():
    for cls in classes:
        previous = getattr(bpy.types, cls.__name__, None)
        if previous:
            bpy.utils.unregister_class(previous)
        bpy.utils.register_class(cls)

def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)

if __name__ == "__main__":
    register()
