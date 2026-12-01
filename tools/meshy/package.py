from pathlib import Path
import json, html, struct, csv, zipfile

root=Path(__file__).resolve().parents[2]
folder=root/'output/meshy/current-models'
manifest=json.loads((folder/'manifest.json').read_text(encoding='utf-8'))
records=manifest['records']
assert len(records)==138
for r in records:
    data=(folder/r['file']).read_bytes()
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    assert struct.unpack('>II',data[16:24])==(1280,1280)
main=[r for r in records if r['view']=='main']
cards=[]
for i,r in enumerate(main,1):
    ident=r['id']; label=html.escape(r['label'])
    cards.append(f'<article><a href="{ident}__main.png"><img src="{ident}__main.png" loading="lazy"></a><h3>{i:02d}. {label}</h3><p>{ident}</p><nav><a href="{ident}__main.png">앞 사선</a><a href="{ident}__front.png">정면</a><a href="{ident}__back.png">뒤 사선</a></nav></article>')
page='''<!doctype html><html lang="ko"><meta charset="utf-8"><title>SafeBuild · Meshy 입력 이미지</title><style>body{margin:32px;font-family:"Malgun Gothic",sans-serif;color:#213e34;background:#f1f5f2}h1{margin-bottom:10px}header{max-width:1000px;line-height:1.8;margin-bottom:25px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}article{padding:14px;background:white;border-radius:12px;box-shadow:0 2px 8px #0001}img{width:100%;aspect-ratio:1;object-fit:contain}h3{margin:8px 0}p{color:#65776b;margin:8px 0}nav{display:flex;gap:14px;font-size:14px}a{color:#146d50}</style><header><h1>SafeBuild · Meshy 입력 이미지</h1><b>46종 · 소품별 3개 시점 · 1280 × 1280 PNG</b><p>실제 제품 사진이 아닌 현재 프로젝트 상세 모델의 렌더링 이미지입니다. 먼저 ‘앞 사선(main)’ 이미지를 사용하세요. 정면과 뒤 사선은 같은 소품의 추가 참고용입니다. 미리보기 목록 전체를 한 장의 입력 이미지로 사용하지 마세요.</p><p>랙·대차·원자재 팔레트 등은 현재 프로젝트의 조립된 자산 단위로 촬영했습니다. 여러 소품이 담긴 자산은 생성 결과도 하나로 합쳐질 수 있으므로 개별 교체 여부를 확인하세요.</p></header><div class="grid">'''+''.join(cards)+'</div></html>'
(folder/'미리보기.html').write_text(page,encoding='utf-8')
(folder/'사용안내.md').write_text('''# SafeBuild Meshy 입력 이미지

- 현재 프로젝트의 상세 3D 모델 렌더링입니다. 실물 촬영 사진이나 새로 생성한 실사 이미지가 아닙니다.
- 46종 × 3시점 = 138장, 모두 1280 × 1280 PNG, 흰 배경.
- `미리보기.html`을 열면 한글 소품 이름과 개별 이미지 링크를 확인할 수 있습니다.
- `__main.png`: 앞 사선. 첫 입력 이미지로 사용하기 좋은 기본 시점입니다.
- `__front.png`: 정면. 얇은 물체는 정면에서 형태가 잘 보이지 않을 수 있습니다.
- `__back.png`: 뒤 사선. 같은 물체의 추가 형태 참고용입니다.
- 소화기는 한 개만 분리했으며 빗자루, 쓰레받기, 의자, 키보드, 마우스, 모니터, 책상, 몽키스패너도 별도로 촬영했습니다.
- 랙, 적재 팔레트, 대차 등은 내용물을 포함한 기존 자산 단위입니다. 서로 다른 물체를 하나로 생성하지 않도록 입력 대상을 확인하세요.
- 이미지에 들어간 글자를 그대로 3D로 생성하기보다, 표지·라벨은 생성 후 별도 텍스처로 적용하는 편이 수정하기 쉽습니다.
- 이 자료는 현재 형태를 전달하기 위한 입력입니다. 실사화를 위해서는 실제 구조·치수 검수와 재질·조명·관절/가동부 작업이 추가로 필요합니다.

## 재생성

프로젝트 루트에서 `node tools/meshy/export.mjs`를 실행합니다.
이 도구는 개발 서버와 분리된 5191 포트의 정적 서버를 사용합니다.
일부 소품만 선택하려면 뒤에 ID를 나열합니다. 예: `node tools/meshy/export.mjs fire_ext pallet_jack`.
''',encoding='utf-8')
with (folder/'소품목록.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f);w.writerow(['번호','소품명','ID','앞 사선','정면','뒤 사선'])
    for i,r in enumerate(main,1):w.writerow([i,r['label'],r['id'],*[r['id']+'__'+v+'.png' for v in ['main','front','back']]])
target=folder.parent/'SafeBuild_Meshy_소품이미지_46종.zip'
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for p in sorted(folder.iterdir()):
        if p.is_file():z.write(p,'SafeBuild_Meshy/'+p.name)
print(f'Validated {len(records)} images; ZIP: {target} ({target.stat().st_size:,} bytes)')
