"""Prepara la foto de la raqueta: quita logos, recorta el fondo blanco y la deja lista para la página."""
import sys
import numpy as np
from PIL import Image, ImageFilter

src = sys.argv[1]
out = sys.argv[2]
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(np.float32)
H, W, _ = a.shape
R, G, B = a[..., 0], a[..., 1], a[..., 2]
lum = 0.299 * R + 0.587 * G + 0.114 * B

# 1) Logo rojo de las cuerdas -> cuerda blanca (se conserva la luz y el tejido)
logo = np.zeros(R.shape, bool); logo[225:360, 150:650] = True
red = logo & (R > G + 22) & (B > G - 8) & (R > 80)      # carmesí del logo; el cuero del mango (verde > azul) no entra
red = (np.asarray(Image.fromarray((red * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0) & (np.minimum(np.minimum(R, G), B) < 236)   # solo la tinta, sin cerrar los huecos entre cuerdas
grey = np.clip(176 + (lum - 100) * 0.95, 150, 232)
for c in range(3):
    a[..., c] = np.where(red, grey + (c - 1) * -1.5, a[..., c])


# 2) Marcas pequeñas del marco: se rellenan con el color de alrededor (difusión)
def inpaint(arr, mask, iters=60):
    m = mask.astype(np.float32)
    known = 1 - m
    cur = arr * known[..., None]
    w = known.copy()
    img = arr.copy()
    for _ in range(iters):
        k = np.ones((5, 5), np.float32) / 25
        from numpy.lib.stride_tricks import sliding_window_view
        pad = 2
        cp = np.pad(cur * 1.0, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
        wp = np.pad(w, ((pad, pad), (pad, pad)), mode="edge")
        sw = sliding_window_view(wp, (5, 5)).sum(axis=(-1, -2))
        sc = np.stack([sliding_window_view(cp[..., c], (5, 5)).sum(axis=(-1, -2)) for c in range(3)], axis=-1)
        fill = sc / np.maximum(sw[..., None], 1e-6)
        newknown = (sw > 0.5) & (w < 0.5)
        cur = np.where(newknown[..., None], fill, cur)
        w = np.where(newknown, 1.0, w)
        if (w[mask] > 0.5).all():
            break
    img[mask] = cur[mask]
    return img


regions = [(236, 418, 300, 492), (538, 415, 566, 486), (398, 520, 425, 545)]
mask = np.zeros((H, W), bool)
for x0, y0, x1, y1 in regions:
    sub = lum[y0:y1, x0:x1]
    base = np.median(sub)
    mk = (np.abs(sub - base) > 14) & (sub < 175)          # marcas más claras o más oscuras que el marco; nunca el fondo blanco
    mask[y0:y1, x0:x1] |= mk
mask = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
a = inpaint(a, mask)
a = np.where(mask[..., None], np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32), a)

# 3) Recorte del fondo blanco (también el que se ve entre las cuerdas)
mn = a.min(axis=2)
t = np.clip((mn - 240.0) / 12.0, 0, 1)
alpha = 1 - t * t * (3 - 2 * t)
# 4) Color sin halo blanco en los bordes: se extiende el color de lo opaco hacia afuera
opaque = (alpha > 0.97).astype(np.float32)
rgb = a.copy()
from numpy.lib.stride_tricks import sliding_window_view
def boxblur(x, r):
    p = np.pad(x, ((r, r), (r, r)) + ((0, 0),) * (x.ndim - 2), mode="edge")
    k = 2 * r + 1
    out = np.zeros_like(x, dtype=np.float32)
    for dy in range(k):
        for dx in range(k):
            out += p[dy:dy + x.shape[0], dx:dx + x.shape[1]]
    return out / (k * k)
num = boxblur(rgb * opaque[..., None], 3)
den = boxblur(opaque, 3)
fill = num / np.maximum(den[..., None], 1e-4)
edge = (alpha < 0.97) & (den > 0.02)
rgb = np.where(edge[..., None], fill, rgb)
alpha = np.where(edge, np.clip(alpha, 0, 1), alpha)

rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
img = Image.fromarray(rgba, "RGBA")
# 5) Ampliación suave y un poco de nitidez
size = 2000
img = img.resize((size, size), Image.LANCZOS)
r, g, b, al = img.split()
rgb_img = Image.merge("RGB", (r, g, b)).filter(ImageFilter.UnsharpMask(radius=2.2, percent=90, threshold=2))
img = Image.merge("RGBA", (*rgb_img.split(), al))
img.save(out, "WEBP", quality=90, method=6)
print("ok", out, img.size)
prev = Image.new("RGB", img.size, (15, 59, 44))
prev.paste(img, (0, 0), img)
prev.resize((800, 800), Image.LANCZOS).save("/tmp/raq/prev_green.png")
