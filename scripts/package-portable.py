"""Build a branded portable Windows ZIP from an existing compatible x64 runtime.
Python 3 + Pillow. No executable code sections are modified, only PE resources.
Usage: python scripts/package-portable.py previous-Windows-x64.zip output-directory
"""
from pathlib import Path
import hashlib,struct,json,zipfile,sys,io
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(sys.argv[2]).resolve(); OUT.mkdir(parents=True,exist_ok=True)
OLD=Path(sys.argv[1]).resolve()
VERSION=json.loads((ROOT/'package.json').read_text())['version']
BASE='PokeAfk Deck/'
def sha(b):return hashlib.sha256(b).hexdigest()
def align(n,a=4):return (n+a-1)//a*a
def pad(b):return b+b'\0'*(align(len(b))-len(b))
def w(s):return (s+'\0').encode('utf-16le')
def pack_asar():
 tree={'files':{}};chunks=[];off=0
 for p in sorted(ROOT.rglob('*')):
  if not p.is_file():continue
  rel=p.relative_to(ROOT)
  if rel.parts[0] not in ('src','assets','data','package.json','LICENSE','THIRD_PARTY.md'):continue
  b=p.read_bytes();d=tree['files']
  for k in rel.parts[:-1]:d=d.setdefault(k,{'files':{}})['files']
  d[rel.name]={'size':len(b),'offset':str(off),'integrity':{'algorithm':'SHA256','hash':sha(b),'blockSize':4194304,'blocks':[sha(b[i:i+4194304]) for i in range(0,len(b),4194304)]}}
  chunks.append(b);off+=len(b)
 h=json.dumps(tree,separators=(',',':'),ensure_ascii=False).encode()
 payload=pad(struct.pack('<I',len(h))+h);head=struct.pack('<I',len(payload))+payload
 asar=struct.pack('<II',4,len(head))+head+b''.join(chunks)
 start=8+len(head)
 def verify(d,path):
  for name,entry in d.items():
   p=path/name
   if 'files' in entry:verify(entry['files'],p)
   else:
    i=start+int(entry['offset']);b=asar[i:i+entry['size']]
    assert b==p.read_bytes() and sha(b)==entry['integrity']['hash']
 verify(tree['files'],ROOT)
 return asar,sha(h)
def version_block(key,value=b'',children=(),typ=0):
 prefix=pad(struct.pack('<HHH',0,len(value)//2 if typ else len(value),typ)+w(key))
 b=prefix+value
 if children:
  b=pad(b)
  for child in children:b=pad(b)+child
 return struct.pack('<H',len(b))+b[2:]
def version_info(version):
 parts=[int(x) for x in version.split('.')];parts=(parts+[0]*4)[:4]
 ms=(parts[0]<<16)|parts[1];ls=(parts[2]<<16)|parts[3]
 fixed=struct.pack('<13I',0xFEEF04BD,0x10000,ms,ls,ms,ls,0x3f,0,0x40004,1,0,0,0)
 text={'CompanyName':'Matz','FileDescription':'PokeAfk Deck','FileVersion':'.'.join(map(str,parts)),'InternalName':'PokeAfk Deck','LegalCopyright':'Copyright © 2026 Matz','OriginalFilename':'PokeAfk Deck.exe','ProductName':'PokeAfk Deck','ProductVersion':'.'.join(map(str,parts)),'SquirrelAwareVersion':'1'}
 table=version_block('040904b0',children=[version_block(k,w(v),typ=1) for k,v in text.items()],typ=1)
 strings=version_block('StringFileInfo',children=[table],typ=1)
 translation=version_block('Translation',struct.pack('<HH',0x409,1200))
 var=version_block('VarFileInfo',children=[translation],typ=1)
 return version_block('VS_VERSION_INFO',fixed,[strings,var])
def patch_pe(exe,asar_hash):
 b=bytearray(exe);pe=struct.unpack_from('<I',b,60)[0];assert b[pe:pe+4]==b'PE\0\0'
 n=struct.unpack_from('<H',b,pe+6)[0];sz=struct.unpack_from('<H',b,pe+20)[0];opt=pe+24
 assert struct.unpack_from('<H',b,opt)[0]==0x20b
 sec=[]
 for i in range(n):
  o=opt+sz+40*i;name,vs,rva,rawsz,raw=struct.unpack_from('<8sIIII',b,o)
  sec.append((name.rstrip(b'\0'),vs,rva,rawsz,raw,o))
 _,vs,rva,rawsz,raw,so=next(x for x in sec if x[0]==b'.rsrc')
 drva,dsz=struct.unpack_from('<II',b,opt+112+2*8);assert drva==rva
 cert=struct.unpack_from('<II',b,opt+112+4*8);assert cert==(0,0),'Do not modify a signed PE'
 leaves={}
 def walk(off=0,keys=()):
  named,num=struct.unpack_from('<HH',b,raw+off+12)
  for i in range(named+num):
   key,ptr=struct.unpack_from('<II',b,raw+off+16+8*i)
   if key&0x80000000:
    k=raw+(key&0x7fffffff);ln=struct.unpack_from('<H',b,k)[0];key=bytes(b[k+2:k+2+ln*2]).decode('utf-16le')
   ptr=ptr&0xffffffff
   if ptr&0x80000000:walk(ptr&0x7fffffff,keys+(key,))
   else:
    addr,size,cp,res=struct.unpack_from('<IIII',b,raw+ptr)
    offdata=addr-rva
    assert 0<=offdata<rawsz and offdata+size<=rawsz
    leaves[keys+(key,)]=(ptr,offdata,bytes(b[raw+offdata:raw+offdata+size]),cp,res)
 walk()
 payload_start=min(x[1] for x in leaves.values())
 assert all(x[0]+16<=payload_start for x in leaves.values())
 # Existing group and all unrelated cursor/manifest resources are preserved.
 icon=Image.open(ROOT/'assets/app-icon.png').convert('RGBA')
 replacements={}
 groupkey=next(k for k in leaves if k[0]==14)
 group=leaves[groupkey][2];count=struct.unpack_from('<H',group,4)[0]
 new_group=bytearray(group[:6])
 for i in range(count):
  x,y,colors,res,planes,depth,size,iconid=struct.unpack_from('<BBBBHHIH',group,6+i*14)
  bio=io.BytesIO();icon.resize((x or 256,y or 256),Image.Resampling.LANCZOS).save(bio,format='PNG',optimize=True);png=bio.getvalue()
  ik=next(k for k in leaves if k[:2]==(3,iconid));replacements[ik]=png
  new_group+=struct.pack('<BBBBHHIH',x,y,colors,res,planes,depth,len(png),iconid)
 replacements[groupkey]=bytes(new_group)
 for k in leaves:
  if k[0]==16:replacements[k]=version_info(VERSION)
  if k[:2]==('INTEGRITY','ELECTRONASAR'):
   integrity=json.loads(leaves[k][2])
   for row in integrity:
    if row['file'].replace('\\','/').replace('//','/').lower()=='resources/app.asar':row['value']=asar_hash
   assert any(row['value']==asar_hash for row in integrity),'ASAR integrity not updated'
   replacements[k]=json.dumps(integrity,separators=(',',':')).encode()
 assert any(k[0]==16 for k in replacements)
 b[raw+payload_start:raw+rawsz]=b'\0'*(rawsz-payload_start)
 pos=payload_start
 for k,(ptr,oldoff,data,cp,res) in sorted(leaves.items(),key=lambda t:t[1][1]):
  data=replacements.get(k,data);pos=align(pos,8)
  assert pos+len(data)<=rawsz,'Resource section overflow'
  b[raw+pos:raw+pos+len(data)]=data
  struct.pack_into('<IIII',b,raw+ptr,rva+pos,len(data),cp,res)
  pos+=len(data)
 # Leave section boundaries intact. The checksum is optional for unsigned user-mode PE.
 struct.pack_into('<I',b,opt+64,0)
 # Verify exact resources, and verify all non-resource sections remained byte-identical.
 for k,(ptr,oldoff,orig,cp,res) in leaves.items():
  addr,size,_,_=struct.unpack_from('<IIII',b,raw+ptr);assert bytes(b[raw+addr-rva:raw+addr-rva+size])==replacements.get(k,orig)
 for name,vs,vr,rs,ro,o in sec:
  if name!=b'.rsrc':assert memoryview(b)[ro:ro+rs]==memoryview(exe)[ro:ro+rs],name
 assert b.count('SkyAFK'.encode('utf-16le'))==0,'Legacy Windows version strings remain'
 return b
def main():
 asar,hashval=pack_asar()
 full=OUT/f'PokeAfk-Deck-{VERSION}-Windows-x64.zip'
 source=OUT/f'PokeAfk-Deck-{VERSION}-Fonte.zip'
 langs=set(json.loads((ROOT/'package.json').read_text())['build']['electronLanguages'])
 docs=[p for p in (ROOT/'docs').rglob('*') if p.is_file()]
 skip_ext=('.md','.txt','.html')
 with zipfile.ZipFile(OLD) as old,zipfile.ZipFile(full,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  exe=old.read(BASE+'PokeAfk Deck.exe');patched=patch_pe(exe,hashval)
  for e in old.infolist():
   name=e.filename;rel=name.removeprefix(BASE)
   if not name.startswith(BASE) or rel in ('PokeAfk Deck.exe','resources/app.asar','LICENSE'):continue
   if rel in ('LICENSE.electron.txt','LICENSES.chromium.html','docs/LICENSE.electron.txt','docs/LICENSES.chromium.html'):
    z.writestr(BASE+'docs/'+Path(rel).name,old.read(name));continue
   if rel.startswith('docs/'):continue
   if '/' not in rel and rel.endswith(skip_ext):continue
   if rel.startswith('locales/') and Path(rel).stem not in langs:continue
   z.writestr(e,old.read(name))
  z.writestr(BASE+'PokeAfk Deck.exe',patched)
  z.writestr(BASE+'resources/app.asar',asar)
  for p in docs:z.write(p,BASE+str(p.relative_to(ROOT)))
  for name in ['LICENSE','THIRD_PARTY.md']:z.write(ROOT/name,BASE+'docs/'+name)
  z.write(ROOT/'README.txt',BASE+'README.txt')
 with zipfile.ZipFile(source,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for p in sorted(ROOT.rglob('*')):
   if p.is_file() and not set(p.relative_to(ROOT).parts).intersection({'.git','node_modules','dist','__pycache__'}):z.write(p,BASE+str(p.relative_to(ROOT)))
 for p in [full,source]:
  with zipfile.ZipFile(p) as z:assert z.testzip() is None;print(p.name,p.stat().st_size,sum(x.file_size for x in z.infolist()),len(z.infolist()))
if __name__=='__main__':main()
