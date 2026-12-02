"""CORDA · Prepara las 4 fotos de la raqueta para la página: quita logos y textos y las guarda en WebP con transparencia.

Uso:  python3 herramientas/preparar_imagenes_raqueta.py CARPETA_CON_1.png_2.png_3.png_4.png CARPETA_DE_SALIDA

  1.png garganta (los dos brazos)   → rq-garganta.webp
  2.png raqueta completa            → rq-completa.webp
  3.png marco y cuerdas de cerca    → rq-marco.webp
  4.png garganta y mango            → rq-mango.webp

Qué quita: la «W» roja de las cuerdas, los logos «RF» y «Wilson», los textos del marco, las etiquetas con código de barras
y la firma del mango. Todo lo demás (marco, cuerdas, ojales, líneas, cuero) se conserva.
La textura del marco se repone copiando grano real de una zona vecina, para que no se note el parche.
Las coordenadas son de las fotos de 1920×1080 que se usaron; si cambias de foto hay que ajustarlas.
"""
import sys
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(7)
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def boxblur(x, r):
    p = np.pad(x, ((r, r), (r, r)) + ((0, 0),) * (x.ndim - 2), mode="edge")
    k = 2 * r + 1
    acc = np.zeros_like(x, dtype=np.float32)
    for dy in range(k):
        for dx in range(k):
            acc += p[dy:dy + x.shape[0], dx:dx + x.shape[1]]
    return acc / (k * k)


def gauss(x, r=3):
    for _ in range(3):
        x = boxblur(x, r)
    return x


def morph(mask, n, grow=True):
    f = ImageFilter.MaxFilter(2 * n + 1) if grow else ImageFilter.MinFilter(2 * n + 1)
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(f)) > 0


def diffuse(rgb, mask, max_iter=600):
    """Rellena la zona marcada con el color de alrededor, desde los bordes hacia adentro."""
    known = (~mask).astype(np.float32)
    cur = rgb * known[..., None]
    for _ in range(max_iter):
        if known[mask].min() > 0.5:
            break
        cp = np.pad(cur, ((2, 2), (2, 2), (0, 0)), mode="edge")
        wp = np.pad(known, ((2, 2), (2, 2)), mode="edge")
        sw = sliding_window_view(wp, (5, 5)).sum(axis=(-1, -2))
        sc = np.stack([sliding_window_view(cp[..., c], (5, 5)).sum(axis=(-1, -2)) for c in range(3)], axis=-1)
        fill = sc / np.maximum(sw[..., None], 1e-6)
        new = (sw > 0.5) & (known < 0.5)
        cur = np.where(new[..., None], fill, cur)
        known = np.where(new, 1.0, known)
    return np.where(mask[..., None], cur, rgb)


def filas(rgb, mask):
    """Rellena cada fila entre sus dos lados (para superficies lisas como los brazos): respeta el degradado de luz."""
    out = rgb.copy()
    H, W, _ = rgb.shape
    for y in range(H):
        row = mask[y]
        if not row.any():
            continue
        xs = np.where(row)[0]
        # tramos continuos
        brk = np.where(np.diff(xs) > 1)[0]
        starts = np.r_[xs[0], xs[brk + 1]]
        ends = np.r_[xs[brk], xs[-1]]
        for a, b in zip(starts, ends):
            L = rgb[y, max(0, a - 4):a].mean(axis=0) if a > 0 and not mask[y, max(0, a - 4):a].any() else None
            R = rgb[y, b + 1:b + 5].mean(axis=0) if b + 1 < W and not mask[y, b + 1:b + 5].any() else None
            if L is None and R is None:
                continue
            if L is None: L = R
            if R is None: R = L
            t = (np.arange(a, b + 1) - a + 1) / (b - a + 2)
            out[y, a:b + 1] = L[None, :] * (1 - t[:, None]) + R[None, :] * t[:, None]
    # suavizado vertical solo dentro de la zona
    v = out.copy()
    for _ in range(3):
        p = np.pad(v, ((4, 4), (0, 0), (0, 0)), mode="edge")
        v = sum(p[i:i + v.shape[0]] for i in range(9)) / 9
    return np.where(mask[..., None], v, rgb)


class Foto:
    def __init__(self, n):
        im = Image.open(f"{src}/{n}.png").convert("RGBA")
        a = np.asarray(im).astype(np.float32)
        self.rgb, self.alpha = a[..., :3].copy(), a[..., 3].copy()
        self.H, self.W = self.alpha.shape
        self.inside = morph(self.alpha > 200, 8, grow=False)      # solo sobre el material, lejos de los bordes
        self.lum = self.rgb @ LUMA
        self.used = np.zeros((self.H, self.W), bool)

    def quitar(self, rect, modo="marcas", thr=20.0, grano="clon", dil=3, pad=40, ruido=0.3):
        """modo: 'todo' (se borra el rectángulo), 'marcas' (lo más claro/oscuro que el marco), 'color' (lo que cambia de color)."""
        x0, y0, x1, y1 = rect
        H, W = self.H, self.W
        ya, yb, xa, xb = max(0, y0 - pad), min(H, y1 + pad), max(0, x0 - pad), min(W, x1 + pad)
        sub = self.rgb[ya:yb, xa:xb].copy()
        ok = self.inside[ya:yb, xa:xb]
        r = (slice(y0 - ya, y1 - ya), slice(x0 - xa, x1 - xa))
        m = np.zeros(ok.shape, bool)
        if modo == "todo":
            m[r] = True
        elif modo == "marcas":
            sl = self.lum[ya:yb, xa:xb]
            med = np.median(sl[r][ok[r]]) if ok[r].any() else 0
            m[r] = (np.abs(sl[r] - med) > thr)
        else:   # color
            loc = gauss(sub, 12)
            m[r] = (np.abs(sub - loc).max(axis=-1)[r] > thr)
        m &= ok
        m = morph(m, dil) & ok
        if not m.any():
            print("  (nada que quitar en", rect, ")")
            return
        if modo == "todo":
            a1 = filas(sub, m)                                                   # entre los dos lados de la fila
            a2 = filas(sub.transpose(1, 0, 2), m.T).transpose(1, 0, 2)           # entre arriba y abajo de la columna
            low = (a1 + a2) / 2
        else:
            low = diffuse(sub, m)
        low = np.where(m[..., None], gauss(low, 3), low)         # sin facetas
        filled = low
        if grano == "clon":
            ys, xs = np.where(m)
            bh, bw = ys.max() - ys.min() + 1, xs.max() - xs.min() + 1
            resid = sub - gauss(sub, 2)
            done = False
            for dy, dx in ((0, -(bw + 24)), (0, bw + 24), (-(bh + 24), 0), (bh + 24, 0), (-(bh + 24), -(bw + 24)), (bh + 24, bw + 24), (-(bh + 24), bw + 24), (bh + 24, -(bw + 24))):
                sy, sx = ys + dy, xs + dx
                if sy.min() < 0 or sx.min() < 0 or sy.max() >= ok.shape[0] or sx.max() >= ok.shape[1]:
                    continue
                if not ok[sy, sx].all():
                    continue
                if self.used[ya:yb, xa:xb][sy, sx].any():
                    continue
                add = np.zeros_like(sub); add[ys, xs] = resid[sy, sx]
                filled = low + add
                done = True
                break
            if not done:
                ring = morph(m, 10) & ~m & ok
                sigma = (sub - gauss(sub, 2))[ring].std(axis=0) if ring.any() else 0
                filled = np.where(m[..., None], low + rng.normal(0, 1, low.shape).astype(np.float32) * sigma * ruido, low)
        soft = boxblur(boxblur(m.astype(np.float32)[..., None], 3), 3)
        soft = np.where(m[..., None], np.maximum(soft, 0.85), soft)
        self.rgb[ya:yb, xa:xb] = sub * (1 - soft) + filled * soft
        self.used[ya:yb, xa:xb] |= m
        self.lum = self.rgb @ LUMA

    def logo_rojo(self, box):
        """El logo rojo de las cuerdas pasa al color de la cuerda (se conserva la luz y el tejido)."""
        x0, y0, x1, y1 = box
        R, G, B = self.rgb[..., 0], self.rgb[..., 1], self.rgb[..., 2]
        zone = np.zeros((self.H, self.W), bool); zone[y0:y1, x0:x1] = True
        red = zone & (R > G + 30) & (B > G - 10) & (self.alpha > 20)
        red = morph(red, 1) & zone & (self.alpha > 20)
        lum = self.lum
        plain = zone & (self.alpha > 200) & ~morph(red, 4) & (lum > 150)
        base = np.median(self.rgb[plain], axis=0) if plain.any() else np.array([215, 208, 190], np.float32)
        base_l = float(base @ LUMA)
        k = np.clip((base_l + (lum - 95) * 0.85) / base_l, 0.55, 1.12)[..., None]
        self.rgb = np.where(red[..., None], base[None, None, :] * k, self.rgb)
        self.lum = self.rgb @ LUMA

    def guardar(self, name):
        img = Image.fromarray(np.dstack([np.clip(self.rgb, 0, 255), self.alpha]).astype(np.uint8))
        img.save(f"{out}/{name}.webp", "WEBP", quality=90, method=6)
        prev = Image.new("RGB", img.size, (15, 59, 44)); prev.paste(img, (0, 0), img)
        prev.resize((960, 540), Image.LANCZOS).save(f"/tmp/raq/rq_{name}.png")
        print("ok", name)


# 1 · garganta (los dos brazos)
f = Foto(1)
f.quitar((636, 626, 862, 716), "todo", dil=2, grano="clon")                  # «Wilson» del brazo izquierdo
f.quitar((925, 436, 1118, 796), "todo", dil=2, grano="clon")             # ROGER + WILSON, texto y CHICAGO
f.quitar((926, 796, 1048, 1004), "todo", dil=3)                           # etiqueta con código de barras
f.quitar((944, 1030, 1032, 1080), "todo", dil=3)                          # la pieza con el «3»
f.guardar("rq-garganta")

# 2 · raqueta completa
f = Foto(2)
f.logo_rojo((440, 240, 1300, 440))
f.quitar((575, 580, 650, 680), "marcas", thr=22, dil=2)                   # «RF» del brazo
f.quitar((1085, 580, 1135, 680), "marcas", thr=22, dil=2)                 # «Wilson» del otro brazo
f.quitar((790, 950, 940, 1035), "color", thr=15, dil=2, grano=None)       # firma del mango
f.guardar("rq-completa")

# 3 · marco y cuerdas de cerca
f = Foto(3)
f.quitar((890, 40, 990, 200), "marcas", thr=26, dil=3, ruido=1.0)
f.quitar((850, 250, 965, 385), "marcas", thr=26, dil=3, ruido=1.0)
f.quitar((825, 548, 925, 668), "marcas", thr=26, dil=3, ruido=1.0)
f.quitar((855, 685, 940, 740), "marcas", thr=14, dil=3, ruido=1.0)
f.guardar("rq-marco")

# 4 · garganta y mango
f = Foto(4)
f.quitar((726, 282, 846, 440), "todo", dil=2, grano="clon")               # ROGER + WILSON, texto y CHICAGO
f.quitar((776, 432, 842, 516), "todo", dil=3)                              # etiqueta con código de barras
f.quitar((800, 526, 850, 598), "todo", dil=3)                              # la pieza con «3 | 4 3/8»
f.quitar((798, 620, 845, 645), "marcas", thr=24, dil=2)                    # «Made in China»
f.quitar((915, 336, 1002, 376), "marcas", thr=24, dil=2)                   # «Wilson» del otro brazo
f.guardar("rq-mango")
