# Makes JPEGs with restart markers (baseline + progressive), EXIF GPS, and a portrait EXIF orientation.
# python3 -I docs/reviews/probes/make-restart-jpegs.py
from PIL import Image
import random, os
out = 'docs/reviews/probes/out'
os.makedirs(out, exist_ok=True)
random.seed(1)
im = Image.new('RGB', (320, 240))
im.putdata([(random.randrange(256), (x * 3) % 256, (x // 320) % 256) for x in range(320 * 240)])
ex = Image.Exif(); ex[0x0110] = 'GPS-LEAK-CAM'; ex[0x0112] = 6
gps = ex.get_ifd(0x8825); gps[2] = (41.0, 28.0, 30.0); gps[1] = 'N'
im.save(f'{out}/rst-baseline.jpg', quality=90, exif=ex, restart_marker_blocks=1)
im.save(f'{out}/rst-progressive.jpg', quality=90, exif=ex, progressive=True, restart_marker_rows=1)
print('ok')
