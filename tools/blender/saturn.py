"""Blender 5.3, background only. Rebuild from NASA Saturn_1_120536.glb.
Keep the original cube atlas UVs, smooth the limb and rebuild a two-sided annulus.
"""
from math import cos, sin, tau
from pathlib import Path
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'local-data/maps'

def export(name, credit):
    dest = ROOT / 'public/models' / (name + '.glb')
    result = bpy.ops.export_scene.gltf(
        filepath=str(dest), export_format='GLB', use_selection=True, use_active_scene=True,
        export_texcoords=True, export_normals=True, export_animations=False,
        export_materials='EXPORT', export_image_format='AUTO',
        export_copyright=credit, export_yup=True)
    assert 'FINISHED' in result
    # Write just the exported scene, excluding the factory cube, cameras and NASA's old rings.
    scene = bpy.context.scene
    for obj in list(scene.objects):
        if not obj.select_get():
            bpy.data.objects.remove(obj, do_unlink=True)
    for obj in scene.objects:
        for node in obj.active_material.node_tree.nodes:
            if node.type == 'TEX_IMAGE' and node.image and not node.image.packed_file:
                node.image.pack()
    out = ROOT / 'tools/blender' / (name + '.blend')
    for other in list(bpy.data.scenes):
        if other != scene:
            bpy.data.scenes.remove(other)
    bpy.data.orphans_purge(do_recursive=True)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = 'MATERIAL'
            space.region_3d.view_distance = 6.5 if name == 'saturn' else 3.8
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True, copy=True)

def build():
    assert bpy.app.background
    scene = bpy.data.scenes.new('Saturn')
    bpy.context.window.scene = scene
    bpy.ops.import_scene.gltf(filepath=str(DATA / 'nasa-saturn.glb'))
    globe = next(o for o in scene.objects if o.name.startswith('Saturn'))
    disk = next(o for o in scene.objects if o.name.startswith('RingsTop'))
    assert globe.data.uv_layers and disk.active_material
    bpy.ops.object.select_all(action='DESELECT')
    globe.select_set(True)
    bpy.context.view_layer.objects.active = globe
    globe.name = 'Globe'
    # Preserve UV islands while projecting the subdivided surface back onto the spheroid.
    mod = globe.modifiers.new('Subdivision', 'SUBSURF')
    mod.subdivision_type = 'SIMPLE'
    mod.levels = 3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh = globe.data
    p = np.empty((len(mesh.vertices),3),np.float32)
    mesh.vertices.foreach_get('co',p.ravel())
    p[:,2] /= .902038
    p /= np.linalg.norm(p,axis=1)[:,None]
    p[:,2] *= .902038
    mesh.vertices.foreach_set('co',p.ravel())
    mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    mesh.update()
    radii = [v.co.length/500 for v in disk.data.vertices]
    lo, hi = min(radii), max(radii)
    print('NASA ring interval',lo,hi)
    points, faces, uvs = [], [], []
    for i in range(1536):
        angle = i*tau/1536
        points.extend((r*cos(angle), r*sin(angle), 0) for r in (lo,hi))
        j,k = 2*i, 2*((i+1)%1536)
        faces.append((j,j+1,k+1,k))
        uvs.extend([0,.5,1,.5,1,.5,0,.5])
    ring = bpy.data.meshes.new('Ring')
    ring.from_pydata(points, [], faces)
    ring.uv_layers.new(name='UVMap').uv.foreach_set('vector',uvs)
    ring.materials.append(disk.active_material)
    ring.materials[0].use_backface_culling = False
    obj = bpy.data.objects.new('Ring',ring)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.update()
    export('saturn','NASA Science / Saturn 3D Model, mesh adaptation by Guanxiang')

if __name__ == '__main__':
    build()
