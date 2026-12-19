# Genera los humanos realistas del juego con MPFB (MakeHuman para Blender, recursos CC0).
# Uso: blender -b --factory-startup --python tools/gen_humans.py -- <salida_dir> [ids...]
import bpy, sys, os, json

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/assets/humans')
ONLY = set(argv[1:])
os.makedirs(OUT, exist_ok=True)

import addon_utils
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.exportservice import ExportService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

DATA = LocationService.get_user_data()

# Cada personaje: medidas MakeHuman (0..1), piel, pelo, cejas, ojos.
HUMANS = json.load(open(os.path.join(os.path.dirname(__file__), 'humans.json')))

def asset(*p):
    return os.path.join(DATA, *p)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)

def build(h):
    clear()
    macro = {k: h.get(k, 0.5) for k in ['gender', 'age', 'muscle', 'weight', 'proportions', 'height', 'cupsize', 'firmness']}
    macro['race'] = h.get('race', {'asian': 0.0, 'caucasian': 0.8, 'african': 0.2})
    base = HumanService.create_human(macro_detail_dict=macro, detailed_helpers=True)
    HumanService.add_builtin_rig(base, 'game_engine')
    HumanService.set_character_skin(asset('skins', h['skin'], h['skin'] + '.mhmat'), base, skin_type='GAMEENGINE')
    for kind, name in [('eyes', 'low-poly'), ('eyebrows', h.get('eyebrows', 'eyebrow001')), ('eyelashes', 'eyelashes01')] + ([('hair', h['hair'])] if h.get('hair') else []):
        folder = asset(kind, name) if kind != 'eyes' else asset('eyes', 'low-poly')
        HumanService.add_mhclo_asset(os.path.join(folder, name + '.mhclo'), base, asset_type=kind.capitalize() if kind != 'eyes' else 'Eyes',
                                     subdiv_levels=0, material_type='GAMEENGINE')
    rig = base.parent
    # Las medidas (targets) son shape keys: se hornean en la malla antes de nada.
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.data.shape_keys]:
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    # Modificadores horneados (máscara de ayudantes, etc.) y ayudantes fuera.
    ExportService.bake_modifiers_remove_helpers(base, bake_masks=True, bake_subdiv=False, remove_helpers=True, also_proxy=True)
    # Texturas: 2K la piel, 1K el resto (equilibrio para la Iris Xe).
    for img in bpy.data.images:
        if img.size[0] == 0:
            continue
        lim = 2048 if 'diffuse' in img.name and ('male' in img.name or 'female' in img.name) else 1024
        k = min(1.0, lim / img.size[0])
        img.scale(int(img.size[0] * k), int(img.size[1] * k))  # también marca la imagen para recodificarla
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for c in rig.children_recursive:
        c.select_set(True)
    bpy.context.view_layer.objects.active = rig
    path = os.path.join(OUT, h['id'] + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_animations=False,
                              export_image_format='WEBP', export_image_quality=82, export_apply=True,
                              export_morph=False, export_skins=True, export_yup=True)
    print('EXPORTED', path, os.path.getsize(path))

for h in HUMANS:
    if ONLY and h['id'] not in ONLY:
        continue
    build(h)
