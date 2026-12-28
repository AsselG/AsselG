import os,io,sys
from PIL import Image, ImageOps, ImageCms
os.makedirs('img',exist_ok=True)
im=Image.radial_gradient('L').resize((320,200)); im=Image.merge('RGB',(im,im.rotate(90).resize((320,200)),im.transpose(0)))
srgb=ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
for o in range(1,9):
    e=Image.Exif(); e[0x0112]=o; e[0x010F]='TestCam'; e.get_ifd(0x8825)[1]='N'; im.save(f'img/o{o}.jpg',exif=e,quality=90)
im.save('img/icc.jpg',icc_profile=srgb,progressive=True); im.convert('CMYK').save('img/cmyk.jpg'); im.convert('L').save('img/grey.jpg')
im.save('img/rgb.png',icc_profile=srgb); im.convert('P').save('img/pal.png',transparency=3); im.convert('RGBA').save('img/a.png')
e=Image.Exif(); e[0x010F]='TestCam'
im.save('img/lossy.webp',exif=e,icc_profile=srgb); im.save('img/ll.webp',lossless=True,exif=e)
r=im.convert('RGBA'); r.putalpha(im.convert('L')); r.save('img/alpha.webp',exif=e)
r.save('img/anim.webp',save_all=True,append_images=[r.rotate(180)],exif=e,duration=100)
r.save('img/anim.png',save_all=True,append_images=[r.rotate(180)])
