# Arma la imagen para compartir (1200 × 630): la ilustración de portada con el logo encima.
# Uso: python herramientas/compartir.py portada.png logo.png static/compartir.jpg
# portada.png es la ilustración original; logo.png es static/marca/logo-oscuro.svg rasterizado
# a 250 px de alto con fondo transparente. Necesita Pillow y la fuente Inter.
import sys
from PIL import Image, ImageDraw, ImageFont

portada, logo_png, salida = sys.argv[1:4]
W, H = 1200, 630
INTER = '/usr/share/fonts/opentype/inter/'

# Ilustración recortada para cubrir 1200 × 630, centrada.
im = Image.open(portada).convert('RGB')
escala = max(W / im.width, H / im.height)
im = im.resize((round(im.width * escala), round(im.height * escala)), Image.LANCZOS)
x, y = (im.width - W) // 2, (im.height - H) // 2
bg = im.crop((x, y, x + W, y + H)).convert('RGBA')

# Degradado oscuro a la izquierda para que el logo y el lema se lean.
sombra = Image.new('RGBA', (W, H))
d = ImageDraw.Draw(sombra)
for i in range(W):
    t = i / W
    a = 235 if t < 0.28 else max(0, round(235 * (1 - (t - 0.28) / 0.34)))
    d.line([(i, 0), (i, H)], fill=(12, 11, 29, a))
bg.alpha_composite(sombra)

bg.alpha_composite(Image.open(logo_png).convert('RGBA'), (56, 64))
d = ImageDraw.Draw(bg)
grande = ImageFont.truetype(INTER + 'Inter-Bold.otf', 36)
d.text((66, 350), 'Infinitos mundos.', font=grande, fill=(241, 239, 255))
d.text((66, 396), 'Infinitas posibilidades.', font=grande, fill=(241, 239, 255))
chica = ImageFont.truetype(INTER + 'Inter-Medium.otf', 22)
d.text((66, 462), 'Open source · en construcción', font=chica, fill=(196, 192, 230))
bg.convert('RGB').save(salida, quality=86, optimize=True, progressive=True)
