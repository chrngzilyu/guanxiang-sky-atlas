"""Convert the unmodified USGS MESSENGER v2 global GeoTIFF to a grid in meters."""
from pathlib import Path
import hashlib
import numpy as np

DATA = Path(__file__).resolve().parents[2] / 'local-data/maps'
tif = DATA / 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif'
if not tif.exists():
    parts = [DATA/'mercury-elevation'/str(i) for i in range(64)]
    assert all(p.exists() for p in parts)
    with tif.open('wb') as dst:
        for part in parts:
            dst.write(part.read_bytes())
assert tif.stat().st_size == 530934581
with tif.open('rb') as src:
    # Compare the source object's multipart S3 ETag before relying on fixed strip offsets.
    hashes = [hashlib.md5(src.read(8388608)).digest() for _ in range(64)]
    assert hashlib.md5(b''.join(hashes)).hexdigest() == '310bf08bf1388369d2e31b1379739bf4'
    src.seek(0)
    assert b'role="scale">0.5<' in src.read(92981)
raw = np.memmap(tif, dtype='<i2', mode='r', offset=92981, shape=(11520,23040))
# Low-pass before sampling the mesh. Ignore invalid pixels, never treat them as deep craters.
grid = np.empty((1440,2880), np.float32)
for start in range(0,len(grid),48):
    block = raw[start*8:(start+48)*8].astype(np.float32)
    block[block == -32768] = np.nan
    grid[start:start+48] = np.nanmean(block.reshape(48,8,2880,8),axis=(1,3))*.5
assert np.isfinite(grid).all() and grid.min() > -8000 and grid.max() < 8000
print('USGS MESSENGER v2',grid.shape, grid.min(), grid.max())
np.save(DATA/'mercury-meters.npy',grid)
