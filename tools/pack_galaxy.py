"""Offline separation of the NASA SVS 64K galactic map into light and point sources."""
from pathlib import Path
import sys
import numpy as np
from scipy.ndimage import uniform_filter
from PIL import Image

cache = Path("local-data/galaxy")
media = Path("public/media")
width, height = 65536, 32768
shape = (height//4, width//4, 3)
density = cache / "diffuse.f16"


def extract():
    import OpenEXR, Imath
    source = OpenEXR.InputFile(str(cache / "milkyway_2020_64k_gal.exr"))
    window = source.header()["dataWindow"]
    assert (window.max.x+1, window.max.y+1) == (width, height)
    half = Imath.PixelType(Imath.PixelType.HALF)
    field = np.memmap(density, mode="w+", dtype="<f2", shape=shape)
    peaks = []
    # Only materialize a strip at a time. One row of overlap tests both neighbours
    # at strip boundaries, including longitude wrap at the antimeridian.
    for y in range(0, height, 128):
        lo, hi = max(0, y-1), min(height, y+129)
        planes = source.channels("RGB", half, lo, hi-1)
        r, g, b = [np.frombuffer(c, "<f2").reshape(-1, width).astype("f") for c in planes]
        light = (r+2*g+b)*.25
        block = slice(y-lo, y-lo+128)
        j, i = np.nonzero(light[block] > .083)
        j += y-lo
        v = light[j, i]
        keep = np.ones(len(i), bool)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if not (dy or dx):
                    continue
                other = light[(j+dy).clip(0, hi-lo-1), (i+dx) % width]
                keep &= v > other if (dy,dx)<(0,0) else v >= other
        # Store source pixel centres, intensity rank and warmth as 6 bytes per peak.
        j, i, v = j[keep], i[keep], v[keep]
        level = np.clip((v-.083)*3500, 0, 255)
        colour = np.clip(128+145*(r[j,i]-b[j,i])/v, 0, 255)
        packed = np.column_stack((i, j+lo, level.astype(int)+256*colour.astype(int)))
        peaks.append(packed.astype("<u2"))
        # Compress BEFORE pooling, so a bright pixel does not become a broad halo.
        gain = .012 / (.012+light[block])
        for k, plane in enumerate((r,g,b)):
            samples = (plane[block]*gain).reshape(32,4,width//4,4)
            field[y//4:y//4+32,:,k] = samples.mean((1,3))
        if y % 2048 == 0:
            print("row", y, flush=True)
    field.flush()
    stars = np.concatenate(peaks)
    stars = stars[np.argsort(255-(stars[:,2] & 255), kind="stable")]
    stars.tofile(media / "galaxy-64k.bin")
    print(len(stars), "faint peaks", flush=True)


if __name__ == "__main__" and "--extract" in sys.argv:
    extract()


def develop(rgb):
    # Average light at a few angular scales. Only keep small-scale variation
    # where its local contrast is above the catalogue's shot noise.
    def smooth(a, w):
        return uniform_filter(uniform_filter(a, w), w)
    r, g, b = rgb.transpose(2, 0, 1)
    l = (r+2*g+b)*.25
    v = np.sqrt(l/(.0044+l))
    value = 86*v+151*v*v
    fine = smooth(value, 3)
    mid = smooth(fine, 7)
    soft = smooth(mid, 15)
    broad = smooth(soft, 33)
    var = smooth((mid-soft)**2, 19)
    cloud = np.clip((var-3.8)/(var+6), 0, 1)
    dense = np.clip((soft-52)/57, 0, 1)
    detail = np.maximum(dense*.58, cloud)
    # Let dust edges through, suppress the flat field and avoid chroma mottling.
    # Keep broad nebular shape while avoiding contrast amplification of the
    # catalogue's grain-like high-frequency field. Faint stars are rendered
    # separately from the native 64K peak list.
    f = broad + (soft-broad)*(.32+.42*np.maximum(detail, np.clip((soft-28)/40,0,1)))
    f += (mid-soft)*(.035+.28*detail) + (fine-mid)*(.025*detail)
    f += (broad-smooth(broad, 55))*.22
    colour = (r-b)/(.0005+r+b)
    tint = smooth(colour, 19)
    tint += (smooth(colour, 7)-tint)*detail
    warm = np.clip(.20+1.7*tint, 0, 1)
    pixels = np.stack((f*(.76+.58*warm), f*(.91-.21*warm)+28*(f/237)**2,
                       f*(1.34-.47*warm)), axis=-1)
    return np.clip(pixels+.5,0,255).astype("u1")


def encode():
    from concurrent.futures import ThreadPoolExecutor
    source = np.memmap(density, mode="r", dtype="<f2", shape=shape)
    full = np.empty(shape, dtype="u1")
    size, guard = 1024, 128

    def tile(pair):
        y, x = pair
        rows = np.arange(y-guard, y+size+guard).clip(0, shape[0]-1)
        cols = np.arange(x-guard, x+size+guard) % shape[1]
        block = source[rows[:,None],cols].astype("f")
        full[y:y+size,x:x+size] = develop(block)[guard:-guard,guard:-guard]

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(tile, ((y,x) for y in range(0,shape[0],size)
                             for x in range(0,shape[1],size))))
    # Both textures use the same exposure and cover the entire longitude range.
    # Resize the belt to fit WebP's edge limit, never crop its longitude.
    for name, array, dims in (("sky", full, (8192,4096)),
                               ("band", full[3072:5120], (16380,2048))):
        image = Image.fromarray(array).resize(dims, Image.Resampling.LANCZOS)
        image.save(media / f"galaxy-{name}.webp", lossless=True, method=4)
        print(name, dims, flush=True)


if __name__ == "__main__" and "--encode" in sys.argv:
    encode()


def centre():
    """Encode local contrast around the galactic centre on its native 64K grid."""
    import gzip
    import OpenEXR, Imath
    source = OpenEXR.InputFile(str(cache / "milkyway_2020_64k_gal.exr"))
    half = Imath.PixelType(Imath.PixelType.HALF)
    out = np.zeros((4096, 16384), dtype="i1")
    # The residual is confined to the brightest sky. Surrounding guard pixels
    # keep the filter continuous across the streamed strips.
    for y in range(0, 4096, 256):
        top = 14336+y-80
        planes = source.channels("RGB", half, top, top+415)
        r,g,b = [np.frombuffer(c,"<f2").reshape(-1,width)[:,24576:40960].astype("f")
                 for c in planes]
        l = (r+2*g+b)*.25
        signal = l/(.003+l)
        def blur(a,w):
            return uniform_filter(uniform_filter(a,w),w)
        fine = blur(signal, 5)
        medium = blur(fine, 9)
        large = blur(medium, 17)
        base = blur(large, 33)
        # Coherent dust lanes have structure at neighbouring angular scales.
        # Suppress isolated pixels and leave quiet sky at exactly zero.
        variance = blur((medium-large)**2, 23)
        strength = np.clip((variance-.00015)/(variance+.00023), 0, 1)
        dense = np.clip((large-.27)/.42, 0, 1)
        detail = (large-base)*260 + (medium-large)*185 + (fine-medium)*80*strength
        detail *= np.maximum(strength, .4*dense)
        out[y:y+256] = np.clip(np.rint(detail[80:-80]),-48,48)
    with gzip.open(media / "galaxy-core.bin", "wb", compresslevel=5) as file:
        file.write((out.view("u1") ^ 128).tobytes())
    print("core", out.shape, np.percentile(out,[.1,1,50,99,99.9]))


if __name__ == "__main__" and "--centre" in sys.argv:
    centre()

