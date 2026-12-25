import sys,json
# Regenerate: pip install --target /tmp/qrlib qrcode==8.3.1 && python3 tests/fixtures/qr-reference.gen.py tests/fixtures/qr-reference.json
sys.path.insert(0,'/tmp/qrlib')
import qrcode
from qrcode.constants import ERROR_CORRECT_M
from qrcode.util import QRData, MODE_8BIT_BYTE
cases=[('https://cafe.example/menu',2,0),('https://cafe.example/menu',2,5),('HESABYAR',1,3),('https://example.com/table/12?zone=vip',3,6),('منوی کافه — حساب‌یار',3,1),('https://hesabyar.example/m/'+'x'*60,6,2),('https://hesabyar.example/menu/'+'a'*80,7,4),('https://hesabyar.example/menu/'+'b'*150,9,7)]
out=[]
for text,v,m in cases:
    q=qrcode.QRCode(version=v,error_correction=ERROR_CORRECT_M,border=0,mask_pattern=m)
    q.add_data(QRData(text.encode('utf-8'),mode=MODE_8BIT_BYTE))
    q.make(fit=False)
    rows=[''.join('1' if c else '0' for c in row) for row in q.get_matrix()]
    out.append({'text':text,'version':v,'mask':m,'ecLevel':'M','rows':rows})
json.dump({'generator':'python qrcode '+getattr(qrcode,'__version__','8.3.1')+' (byte mode, EC level M, fixed version and mask, border 0)','cases':out},open(sys.argv[1],'w'),ensure_ascii=False,indent=0)
print(len(out))
