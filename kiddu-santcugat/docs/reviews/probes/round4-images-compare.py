import glob
from PIL import Image, ImageOps, ImageChops
bad=0
for f in sorted(glob.glob('img/*.*')):
    a,b=Image.open(f),Image.open('out/'+f[4:]); na,nb=getattr(a,'n_frames',1),getattr(b,'n_frames',1); same=na==nb
    for i in range(na):
        a.seek(i); b.seek(i); x,y=ImageOps.exif_transpose(a).convert('RGBA'),ImageOps.exif_transpose(b).convert('RGBA'); same&= x.size==y.size and x.tobytes()==y.tobytes()
    raw=open('out/'+f[4:],'rb').read(); leak=b'TestCam' in raw; bad+= (not same) or leak
    print(f[4:],'same picture',same,'| frames',nb,'| camera name left',leak)
print('problems',bad)
