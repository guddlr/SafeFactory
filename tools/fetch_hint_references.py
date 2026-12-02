"""Download reference-only product photos; never copied into game textures."""
from pathlib import Path
from urllib.request import Request, urlopen
OUT=Path(__file__).resolve().parents[1]/'output/hint-references'
REFS={
 'lock':'https://m.media-amazon.com/images/I/61s15jK85DL._SL1200_.jpg',
 'detector':'https://es-data.manualslib.com/product-images/f43/942661/honeywell-bw-ultra-detectores-de-gas.jpg',
 'clipboard':'https://m.media-amazon.com/images/I/615JcxRvTbL._AC_SL1500_.jpg',
 'platform':'https://cdn11.bigcommerce.com/s-nu76q5988i/images/stencil/1280x1280/products/6986/3152/PD6206_PI_jpeg1000__10640.1604455670.jpg',
 'cable':'https://static.professional-electrician.com/professional-electrician/uploads/2020/02/MAIN-PIC-COPYRIGHT-KATSIURYNA-scaled.jpeg',
 'sling_tag':'https://www.metaltis.de/media/catalog/product/cache/2031f231197f2f046765101af3fa4bb6/k/n/knipsel3_5.webp',
}
OUT.mkdir(parents=True,exist_ok=True)
for name,url in REFS.items():
    suffix='.webp' if url.endswith('webp') else '.jpg'
    try:
        with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25) as response:
            (OUT/(name+suffix)).write_bytes(response.read())
        print(name,'downloaded')
    except Exception as e: print(name,type(e).__name__,str(e))
