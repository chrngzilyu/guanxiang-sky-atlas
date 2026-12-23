from pathlib import Path
import bpy
root=Path.cwd()
base=root/'local-recordings/t36/models'
base.mkdir(exist_ok=True,parents=True)
for stem in ('mercury','mars','saturn','ascent'):
    src=(root/'tools/blender' if stem!='ascent' else root/'local-recordings/t32-opening/observatory/ascent')/(stem+'.blend')
    dst=base/src.name
    bpy.ops.wm.open_mainfile(filepath=str(src), load_ui=False)
    b=bpy.data
    assert not b.libraries
    for i in b.images:
        if i.source!='FILE':continue
        if not i.packed_file and i.users: i.pack()
        i.filepath_raw='//textures/'+Path(i.filepath).name
        for pf in i.packed_files:pf.filepath=i.filepath_raw
    for t in b.texts:
        print('text',t.name,t.filepath)
        t.filepath=''
    for s in b.scenes:
        s.render.filepath='//renders/'+stem+'-'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(dst),compress=False,relative_remap=False)
    # Blender keeps bytes after the terminating NUL of a shortened path.
    import re
    raw=bytearray(dst.read_bytes())
    for hit in re.finditer(b'Codex-Starter',raw):
        start=raw.rfind(bytes(1),0,hit.start())+1
        end=raw.index(bytes(1),hit.end())
        assert end-start<512
        raw[start:end]=bytes(end-start)
    raw=raw.replace(rb'C:\Users\z1337\Documents',b'//'.ljust(len(rb'C:\Users\z1337\Documents'),b'\0'))
    dst.write_bytes(raw)
    del raw
    bpy.ops.wm.open_mainfile(filepath=str(dst),load_ui=False)
    s=bpy.context.scene
    print(stem,len(s.objects),len([i for i in b.images if i.packed_file]),s.frame_end,s.camera)
    assert all(i.packed_file for i in b.images if i.source=='FILE' and i.users)
    if stem=='ascent':assert s.camera and s.frame_end==360
    import re
    data=dst.read_bytes()
    assert not any(tag in data for tag in (b'Codex',b'z1337',b'fronted-'))
    del data
