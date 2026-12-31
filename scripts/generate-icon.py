from PIL import Image, ImageDraw
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'assets';root.mkdir(exist_ok=True)
# Original mark: two layered cards, mint front monogram and blue back.
s=4; im=Image.new('RGBA',(256*s,256*s));d=ImageDraw.Draw(im)
def rr(box,r,fill,outline=None,width=1):
 d.rounded_rectangle(tuple(int(x*s) for x in box),int(r*s),fill=fill,outline=outline,width=width*s)
def poly(points,color):d.polygon([(x*s,y*s) for x,y in points],fill=color)
# dark enclosure and a subtle rim
rr((8,8,248,248),54,'#12253A','#294B66',3)
# deck of cards with asymmetric rounded edges
rr((91,44,209,185),24,'#29618D','#5C9AD1',4)
rr((74,59,192,201),24,'#17364C','#6AB6D6',4)
rr((48,77,166,219),24,'#0B1B2B','#76E7C8',6)
# thick, small-size legible P glyph
rr((72,101,119,195),10,'#76E7C8')
rr((82,101,144,157),24,'#76E7C8')
rr((98,114,127,140),11,'#0B1B2B')
# bottom of stem, keep glyph compact and bold
poly([(72,151),(99,151),(99,190),(72,190)],'#76E7C8')
# tiny signal line on top card, reduced visual clutter
rr((135,61,181,68),3,'#BBDFFF')
im=im.resize((256,256),Image.Resampling.LANCZOS)
im.save(root/'app-icon.png',optimize=True)
im.save(root/'app-icon.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
