# Video del recorrido de la raqueta (para Higgsfield)

La página usa **un solo video** como camino: al bajar con el scroll, el video avanza; al subir, retrocede.
Por eso el video tiene que ser **una sola toma continua**, sin cortes.

## Las 4 imágenes de referencia
Están en esta carpeta, con el fondo ya blanco-gris y sin logos:
1. `1 - Raqueta completa.png`
2. `2 - Marco y cuerdas de cerca.png`
3. `3 - Garganta.png`
4. `4 - Garganta y mango.png`

## Qué debe hacer la cámara (en este orden)
1. **Raqueta completa** vista de frente un poco desde abajo, quieta un instante (es la portada).
2. La cámara **sube y se acerca al marco superior**.
3. **Entra a las cuerdas** y recorre el tejido, **mirando hacia el mango**.
4. **Baja al triángulo de la garganta** (donde se abren los dos brazos).
5. **Baja por el mango** (cuero café).
6. **Se aleja** hasta mostrar la raqueta completa otra vez.

## Cómo pedirlo
- **Una sola toma continua**, cámara que se mueve despacio y suave (sin saltos, sin cortes, sin cambios de escena).
- **Fondo blanco con degradado suave a gris**, un poco más oscuro en las orillas. Nada más en el fondo: sin cancha, sin gente, sin texto.
- **Raqueta negra con mango de cuero**, luz de estudio, reflejos suaves. **Sin logos ni letras** en ningún momento.
- **Sin movimiento de la raqueta** (que no gire ni vibre): solo se mueve la cámara.
- Orientación **horizontal 16:9**, 1080p o más.
- Duración: **10 a 15 segundos** (más largo = más suave el scroll).
- Si Higgsfield solo hace clips cortos: genera **un clip por tramo** (1→2, 2→3, 3→4, 4→5…), de modo que **el último cuadro de uno sea el primero del siguiente**. Me los mandas todos en orden y los uno sin cortes.

## Prompt sugerido (cámara)
> Cinematic product shot of a black tennis racket with a leather grip on a clean white-to-light-grey studio background. One continuous slow camera move, no cuts: start on the full racket seen slightly from below, glide up and push in to the top of the frame, travel through the strings looking toward the handle, descend through the throat of the racket, slide down the leather grip, then pull back out to the full racket. Smooth, steady, premium commercial look, soft studio lighting, shallow depth of field, racket completely still. No text, no logos, no letters.

## Qué hago yo después
Me pasas el video (o los clips en orden). Corro `herramientas/preparar_video_scroll.py`, que lo vuelve fluido para el scroll
y crea también la versión para celular. Luego ajusto en qué momento aparece cada texto para que coincida con tu video.
