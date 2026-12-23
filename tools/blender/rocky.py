"""Build UV planets in isolated Blender. Inputs are documented in public/CREDITS.txt."""
from pathlib import Path
import sys
import bpy
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
from saturn import export, DATA

def build(name):
    assert bpy.app.background
    scene = bpy.data.scenes.new(name)
    bpy.context.window.scene = scene
    bpy.ops.mesh.primitive_uv_sphere_add(segments=512, ring_count=256, radius=1, calc_uvs=True)
    obj = bpy.context.object
    obj.name = name + '_Globe'
    mesh = obj.data
    xyz = np.empty((len(mesh.vertices),3), dtype='f')
    mesh.vertices.foreach_get('co', xyz.ravel())
    xyz /= np.linalg.norm(xyz,axis=1)[:,None]
    # Match Three.js' seam at -X. glTF maps Blender Z to Y and Y to -Z.
    lon = np.arctan2(-xyz[:,1],-xyz[:,0])/(2*np.pi) % 1.
    lat = np.arccos(np.clip(xyz[:,2],-1,1))/np.pi
    # Both DEMs start at longitude 0 east, the color maps at -180 degrees.
    if name == 'Mars':
        elev = np.fromfile(DATA/'megt4',dtype='>i2').reshape(720,1440)
        radius = 3389500.
    else:
        elev = np.load(DATA/'mercury-meters.npy')
        radius = 2439400.
    rows,cols = elev.shape
    y = np.clip(lat*rows-.5,0,rows-1)
    x = ((lon+.5)*cols-.5)%cols
    i,j = np.minimum(y.astype(int),rows-2), x.astype(int)%cols
    def row(k):
        return elev[k,j]*(1-(x-j)) + elev[k,(j+1)%cols]*(x-j)
    h = row(i)*(1-(y-i)) + row(i+1)*(y-i)
    # A pole has one position, independent of the arbitrary longitude of the vertex.
    h[lat<.0001] = elev[0].mean()
    h[lat>.9999] = elev[-1].mean()
    print(name, 'height (m)', h.min(), h.max())
    xyz *= 1+h[:,None]/radius
    mesh.vertices.foreach_set('co',xyz.ravel())
    mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    # Split only UVs at the longitude seam. Average neighboring longitudes at poles.
    uv = np.empty((len(mesh.loops),2),dtype='f')
    for poly in mesh.polygons:
        ids = list(poly.vertices)
        u = lon[ids]
        pole = np.abs(xyz[ids,0])+np.abs(xyz[ids,1]) < .00001
        regular = u[~pole]
        if np.ptp(regular)>.5:
            u[u<.5]+=1
        if pole.any():u[pole]=u[~pole].mean()
        uv[poly.loop_indices,:]=np.column_stack([u,1-lat[ids]])
    mesh.uv_layers.active.uv.foreach_set('vector',uv.ravel())
    mesh.update()
    mat=bpy.data.materials.new(name+'_albedo')
    mat.use_nodes=True
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(DATA/(name.lower()+'.jpg')))
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.93
    mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    mesh.materials.append(mat)
    bpy.context.view_layer.update()
    export(name.lower(),'Guanxiang / Solar System Scope, CC BY 4.0'+(' / NASA MOLA MEGDR' if name=='Mars' else ' / USGS MESSENGER DEM v2'))

if __name__=='__main__':
    for target in ['Mercury','Mars']:
        build(target)
