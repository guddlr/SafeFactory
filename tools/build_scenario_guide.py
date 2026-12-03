"""Build a current-runtime Korean scenario guide (two pages per scenario)."""
from pathlib import Path
from html import escape
import json
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/pdf'
rows = json.loads((OUT/'scenario-guide-data.json').read_text(encoding='utf-8'))
hints = json.loads((ROOT/'shared/scenario_hints.json').read_text(encoding='utf-8'))
assert len(rows)==24 and {r['id'] for r in rows}==set(hints)
assert all(len(hints[r['id']]['clues'])==6 and len(hints[r['id']]['help'])==3 for r in rows)
pdfmetrics.registerFont(TTFont('MG','C:/Windows/Fonts/malgun.ttf'))
pdfmetrics.registerFont(TTFont('MGB','C:/Windows/Fonts/malgunbd.ttf'))
styles={
 'body':ParagraphStyle('body',fontName='MG',fontSize=9.5,leading=15,spaceAfter=6,wordWrap='CJK',textColor=colors.HexColor('#26384A')),
 'title':ParagraphStyle('title',fontName='MGB',fontSize=21,leading=30,spaceAfter=14,wordWrap='CJK',textColor=colors.HexColor('#12354A')),
 'heading':ParagraphStyle('heading',fontName='MGB',fontSize=11,leading=16,spaceBefore=10,spaceAfter=6,keepWithNext=True,textColor=colors.HexColor('#087E8B'),wordWrap='CJK'),
 'small':ParagraphStyle('small',fontName='MG',fontSize=8,leading=12,spaceAfter=5,wordWrap='CJK',textColor=colors.HexColor('#607080')),
}
story=[]
def p(text,kind='body'):
    story.append(Paragraph(escape(str(text)),styles[kind]))
def heading(text):p(text,'heading')
def newpage():story.append(PageBreak())

p('SafeBuild','small')
p('24개 시나리오\n상황 · 행동 · 힌트 안내서'.replace('\n',' / '),'title')
p('현재 프로젝트 구현 기준 · 2026년 12월 2일')
story.append(Spacer(1,18))
heading('이 문서에 담은 내용')
p('시나리오마다 2쪽으로 정리했습니다. 첫 쪽에는 상황, 위험 요소, 실제 조치 버튼과 선행 조건, 완료 절차를 담았습니다. 둘째 쪽에는 현장 단서 6개와 단계별 힌트 3개, 판단 해설, 오답 피드백을 담았습니다.')
heading('공통 진행 순서')
for t in ['1. 현장을 살펴보고 작업자 대화와 현장 기록에서 단서를 확인합니다.', '2. 작업 중지·안전구역 이탈을 먼저 요청합니다.', '3. 시나리오별 선행 확인과 설비 조치를 진행합니다.', '4. 설비 조치 후 작업반장에게 다가가 E키로 대화하고 최종 확인을 요청합니다.']:
    p(t)
heading('읽는 방법')
p('“게임에서 해야 할 행동”은 현재 실행 코드와 정답 데이터에서 추출한 버튼 명칭입니다. “판단과 해결 해설”, “오답 피드백”은 등록된 힌트 데이터입니다. 해설의 예시 선택지가 실제 버튼 목록과 항상 같은 것은 아닙니다.')
p('현장 단서는 교육용 대사와 연출을 포함합니다. 실제 사고 당사자의 발언이나 조사 증거로 인용하지 않습니다. 이 문서는 게임 이용 안내이며 사업장 작업 절차서가 아닙니다.')
heading('기준 자료')
p('shared/scenarios/s01.json~s24.json · shared/scenario_hints.json · client/src/actionLabels.js · client/src/scenarioHints.js · client/src/inspectionFindings.js','small')
newpage()
p('시나리오 찾아보기','title')
for i,r in enumerate(rows):
    p(f"{r['id'].upper()}   {r['title']}   ·   {3+2*i}–{4+2*i}쪽")
for r in rows:
    h=hints[r['id']]
    newpage()
    p(f"{r['id'].upper()} · 상황과 행동",'small')
    p(r['title'],'title')
    p(f"구역: {r['area']}  |  연결 사례: {r['case']['title']}",'small')
    heading('어떤 상황인가요?')
    p(h['intro'])
    p(r['briefing'])
    heading('확인해야 할 위험 상태')
    for f in r['findings']:p(f"• {f['part']}: {f['label']}")
    heading('게임에서 해야 할 행동')
    p('먼저: '+r['tasks'][0]['label'])
    for t in r['tasks'][1:]:
        if t['stage']=='before':p('선행 확인: '+t['label'])
    for i,a in enumerate(r['actions'],1):
        p(f"{i}. {a['label']}"+((' / 대체 정답: '+', '.join(a['alternatives'])) if a['alternatives'] else ''))
        if a['action']=='power_off':
            for t in r['tasks']:
                if t['stage']=='afterPower':p('↳ 다음 조치 전에: '+t['label'])
    p('설비 조치 순서: '+('위 순서를 지켜야 합니다.' if r['ordered'] else '정답 조치 사이의 순서는 강제하지 않습니다. 선행 확인은 필요합니다.'),'small')
    heading('완료하려면')
    p(r['foreman']+'에게 다가가 E키로 대화합니다.')
    p(next(t['label'] for t in r['tasks'] if t['id']=='verify'))
    p('작업 중지, 필수 담당자 확인, 설비 정답 조치와 최종 확인을 모두 마쳐야 완료됩니다.','small')
    newpage()
    p(f"{r['id'].upper()} · 현장 단서와 도움말",'small')
    p(r['title'],'title')
    heading('현장 단서 6개')
    for i,c in enumerate(h['clues'],1):
        p(f"{i}. [{c['title']}] {c['text']}")
    heading('막힐 때 보는 3단계 힌트')
    for i,t in enumerate(h['help'],1):p(f'{i}단계 · {t}')
    heading('판단과 해결 해설')
    p(h['deduction'])
    p(h['solution'])
    heading('등록된 오답 피드백')
    p(h['wrong'])
    heading('해결 후 확인할 변화')
    p(h['outcome'])

path=OUT/'SafeBuild_24개_시나리오_상황_행동_힌트.pdf'
def footer(c,d):
    c.setStrokeColor(colors.HexColor('#CCD9E0'));c.line(42,35,A4[0]-42,35)
    c.setFont('MG',8);c.setFillColor(colors.HexColor('#607080'))
    c.drawString(42,22,'SafeBuild · 현재 구현 기준 · 2026-12-02')
    c.drawRightString(A4[0]-42,22,str(d.page))
doc=SimpleDocTemplate(str(path),pagesize=A4,leftMargin=42,rightMargin=42,topMargin=40,bottomMargin=46,title='24개 시나리오 상황·행동·힌트 안내서',author='SafeBuild')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
print(path)
