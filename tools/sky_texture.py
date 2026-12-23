"""Synthesize a seamless artistic dust texture. No stellar positions encoded."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image

rng = np.random.default_rng(1054)
# Keep a true 2:1 equirectangular master. The previous 8K x 2K texture
# stretched the high-latitude cloud structure when the user zoomed in.
h,w = 4096,8192
y,x = np.mgrid[-1:1:complex(h),0:4:complex(w)].astype('f')
def noise(scale):
    return map_coordinates(rng.standard_normal((scale*2,scale*4)).astype('f'),[(1+y)*scale,x*scale],mode='grid-wrap',order=1)
def fbm(start):
    return sum(noise(start*2**i)*.69**i for i in range(7))
a,b,c = fbm(4),fbm(9),fbm(16)
band = np.exp(-abs(y+.022*a+.016*c)*4.4)
# Several displaced lanes create the layered structure of the Milky Way.
lanes = np.exp(-abs(y+.068*b+.022*c)*15)
lanes2 = np.exp(-abs(y-.115*a+.016*b)*28)
lanes3 = np.exp(-abs(y+.22*c-.012*a)*44)
# Broad stellar glow, warm H-alpha emission and cool reflection dust.
dust = np.clip(.56+.13*b+.14*c,.035,1.55)*band
emission = np.clip((dust-.19)*2.15+.09*a,0,.95)*np.exp(-abs(y+.018*a)*4.8)
cloud = np.clip(.46+.115*a+.09*b+.065*c,0,1)*np.exp(-abs(y)*2)
reflection = np.clip(cloud*.78 + .22*(a-b),0,1)*band
mask = np.clip(1-.72*lanes-.46*lanes2-.24*lanes3,0,1)
dust *= mask
warm = np.clip((dust-.22)*1.9+.08*b,0,.9)
red = 7 + 22*cloud + 56*dust + 116*emission + 28*warm
green = 11 + 34*cloud + 68*dust + 46*emission + 24*warm
blue = 24 + 66*cloud + 108*dust + 22*emission + 46*reflection
rgb = np.stack([red,green,blue],axis=-1)

Image.fromarray(rgb.clip(0,255).astype('uint8')).save(Path(__file__).resolve().parents[1]/'public/media/dust.webp',lossless=True)

# Periodic turbulence sampled at several scales by the sky and landscape shaders.
# Red and green are independent, blue carries a stretched band for water ripples.
from scipy.ndimage import gaussian_filter
size = 1024
def cloud_tile(stretch=1):
    tile = np.zeros((size,size),dtype='f')
    for k in range(7):
        radius = 26 / 2**k
        layer = gaussian_filter(rng.standard_normal(tile.shape,dtype=np.float32),
                                (radius, radius*stretch),mode='wrap')
        tile += layer/layer.std()*0.76**k
    return (127 + 41*tile/tile.std()).clip(0,255).astype('uint8')
Image.fromarray(np.stack([cloud_tile(),cloud_tile(),cloud_tile(5)],axis=-1)).save(
    Path(__file__).resolve().parents[1]/'public/media/filaments.png')
