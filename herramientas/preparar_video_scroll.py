"""CORDA · Convierte tu video (Higgsfield u otro) en el video que avanza con el scroll de la página.

Uso:
  python3 herramientas/preparar_video_scroll.py clip1.mp4 [clip2.mp4 …] -o "6 Pagina web corda.mx/assets/raqueta"

Qué hace
  · Si le das varios clips, los une en orden (sin cortes) y los pasa al mismo tamaño.
  · Los vuelve a codificar con un fotograma clave cada 3 cuadros. Eso es lo que permite que, al subir y bajar con el
    scroll, el video responda al instante y no se trabe (un video normal se traba al «rebobinar»).
  · Crea recorrido.mp4 (escritorio), recorrido-movil.mp4 (celular, vertical, recortado al centro) y recorrido-poster.jpg.

Necesita ffmpeg. Si no lo tienes:  python3 -m pip install --user imageio-ffmpeg   (el script lo usa solo).
Opciones:  --ancho 1600 (ancho del de escritorio)  --calidad 22 (más bajo = mejor y más pesado)  --x-movil 0.5 (dónde centrar el recorte vertical, 0 = izquierda, 1 = derecha)
"""
import argparse
import os
import subprocess
import sys


def ffmpeg_path():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


ap = argparse.ArgumentParser()
ap.add_argument("clips", nargs="+")
ap.add_argument("-o", "--salida", required=True)
ap.add_argument("--ancho", type=int, default=1600)
ap.add_argument("--calidad", type=int, default=22)
ap.add_argument("--x-movil", type=float, default=0.5)
a = ap.parse_args()
ff = ffmpeg_path()
os.makedirs(a.salida, exist_ok=True)

W = a.ancho - a.ancho % 2
H = int(W * 9 / 16) // 2 * 2
n = len(a.clips)
entradas = []
for c in a.clips:
    entradas += ["-i", c]
# todos los clips al mismo tamaño y ritmo (24 cuadros), unidos en orden
filtro = "".join(f"[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=24,setsar=1[v{i}];" for i in range(n))
filtro += "".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[todo]"
comun = ["-c:v", "libx264", "-preset", "slow", "-crf", str(a.calidad), "-g", "3", "-keyint_min", "1", "-sc_threshold", "0",
         "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"]

# 1) escritorio
dest = os.path.join(a.salida, "recorrido.mp4")
subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", *entradas, "-filter_complex", filtro, "-map", "[todo]", *comun, dest], check=True)
print("ok", dest, round(os.path.getsize(dest) / 1e6, 1), "MB")

# 2) celular: vertical 9:16, recorte alrededor de --x-movil
mw = int(H * 9 / 16) // 2 * 2
mh = H
x = int((W - mw) * min(1, max(0, a.x_movil)))
dest_m = os.path.join(a.salida, "recorrido-movil.mp4")
subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", dest, "-vf", f"crop={mw}:{mh}:{x}:0", *comun, dest_m], check=True)
print("ok", dest_m, round(os.path.getsize(dest_m) / 1e6, 1), "MB")

# 3) póster (primer cuadro)
dest_p = os.path.join(a.salida, "recorrido-poster.jpg")
subprocess.run([ff, "-y", "-hide_banner", "-loglevel", "error", "-i", dest, "-frames:v", "1", "-q:v", "3", dest_p], check=True)
print("ok", dest_p)
