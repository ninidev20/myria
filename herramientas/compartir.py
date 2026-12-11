# Arma la imagen para compartir (1200 × 630) con el logo y el render de la portada.
# Uso: python herramientas/compartir.py renders/hero.png renders/logo.png static/compartir.jpg
# renders/logo.png es static/marca/logo-a.svg rasterizado a 500 px de ancho con fondo transparente.
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

render, logo_png, salida = sys.argv[1:4]
W, H = 1200, 630
INTER = '/usr/share/fonts/opentype/inter/'

bg = Image.new('RGBA', (W, H), (12, 11, 29, 255))
brillo = Image.new('RGBA', (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(brillo)
d.ellipse((620, 60, 1180, 600), fill=(169, 163, 255, 60))
d.ellipse((560, 180, 960, 560), fill=(126, 240, 210, 45))
bg.alpha_composite(brillo.filter(ImageFilter.GaussianBlur(70)))

hero = Image.open(render)
hero = hero.resize((int(hero.width * 600 / hero.height), 600), Image.LANCZOS)
bg.alpha_composite(hero, (W - hero.width + 110, 20))
bg.alpha_composite(Image.open(logo_png).convert('RGBA'), (64, 180))

d = ImageDraw.Draw(bg)
grande = ImageFont.truetype(INTER + 'Inter-Bold.otf', 38)
chica = ImageFont.truetype(INTER + 'Inter-Medium.otf', 24)
d.text((70, 350), 'Infinitos mundos.', font=grande, fill=(241, 239, 255))
d.text((70, 398), 'Infinitas posibilidades.', font=grande, fill=(241, 239, 255))
d.text((70, 470), 'Plataforma open source para crear y jugar', font=chica, fill=(196, 192, 230))
d.text((70, 502), 'mundos en el navegador · en construcción', font=chica, fill=(196, 192, 230))
bg.convert('RGB').save(salida, quality=88, optimize=True, progressive=True)
