"""Optional Zenith controls for Blender 4.3. Run in the Text Editor to show the Wardrobe sidebar."""
bl_info = {"name": "Zenith Wardrobe", "author": "Zenith", "version": (1, 0, 0), "blender": (4, 3, 0),
           "location": "3D View > Sidebar > Wardrobe", "category": "3D View"}

import bpy
import json

DYES = ("Shirt", "Coat", "Sleeve", "Pants", "Shoe", "Accent", "Bag", "Tie")
LOOKS = {
    "Varsity": ("1131000", "ECE8DA 193D35 E5D6B8 393C41 E3DDD0 D29B49 312321 802C3A"),
    "Gallery": ("3522300", "251F25 893537 DAA76B E4D3B7 261E26 E8BF82 312321 802C3A"),
    "Evening suit": ("2322100", "F4F1EB 25354B E0CCAF 25354B 372521 B48A58 312321 792337"),
    "Rain check": ("3413220", "303137 B88A60 63534C 293747 422D25 CAAA73 614531 672639"),
    "Moto": ("3273300", "E4D9C2 2E2026 DAA76B 664136 241C1C E5AF59 312321 792337"),
    "Boardwalk": ("4051010", "397085 374245 F4E3B3 E6CDA6 F1E7D3 D2855C 523D30 C2DADC"),
    "Transit": ("6634011", "E2D4B5 293343 31363E 746F62 B64B27 E5AF74 3F332F DFC3A3"),
    "After hours": ("5063300", "5C2D43 242732 221C24 282433 2B2023 DAB370 442E32 9B2235"),
    "Trackside": ("1044010", "F3E8D7 5E2331 452B2F 20314B DADAD8 EC7441 71402C 5E2331"),
    "Office": ("2022000", "B6C7D9 364252 EBE9DF 3D434A 482F27 C5995C 2D2129 784044"),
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
    def draw(self, context):
        ctrl, rig = objects(context)
        for key, names in json.loads(ctrl.users_collection[0]['Menu']).items():
            if not ctrl['01  Top'] and key != '01  Top':
                break
            col = self.layout.column(align=True)
            col.label(text=key.split('  ')[-1])
            buttons(col, ctrl, key, names)

def fields(layout, ob, keys):
    for key in keys:
        if key in ob:
            layout.prop(ob, '["' + key + '"]', text=key, slider=isinstance(ob[key], float))

class ZENITH_PT_palette(ZenithPanel, bpy.types.Panel):
    bl_label = "Colors"
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        ctrl, rig = objects(context)
        if ctrl['01  Top']:
            fields(self.layout, ctrl, DYES + ('Chalk stripe',))
        else:
            fields(self.layout, rig, ('Suit','Panels','Leather','Alloy','Core','Cape','Wear cape','Wear crest','Wind'))

class ZENITH_PT_body(ZenithPanel, bpy.types.Panel):
    bl_label = 'Body and hair'
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        ctrl, rig = objects(context)
        fields(self.layout,rig,('Muscle', 'Mass', 'V taper', 'Waist', 'Hips', 'Skin','Hair','Show hair'))
        buttons(self.layout, rig, 'Haircut', ('Quiff','Crop','Bob','Ponytail'))

class ZENITH_PT_face(ZenithPanel, bpy.types.Panel):
    bl_label = 'Features and expression'
    bl_options = {'DEFAULT_CLOSED'}
    def draw(self, context):
        fields(self.layout,objects(context)[1],('Jaw','Chin','Cheekbones','Face shape','Brow slope','Brow height',
            'Eye size','Eye spacing','Nose width','Nose bridge','Lip volume','Mouth width','Smile','Blink'))

classes = (ZENITH_OT_choose, ZENITH_PT_outfits, ZENITH_PT_items, ZENITH_PT_palette, ZENITH_PT_body, ZENITH_PT_face)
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
