"""Export the reviewed manuscript as runtime clue data (no scenario regeneration)."""
import json
import re
from pathlib import Path
from build_hint_document import DATA

ROOT = Path(__file__).resolve().parents[1]
def kind(label):
    if '대화' in label: return 'dialogue'
    if any(x in label for x in ['기록','문서','도면','계획','작업도','일지','인수인계','점검표','작업표','지시서','허가서','안내서']): return 'document'
    if '비교' in label: return 'comparison'
    if '소리' in label: return 'sound'
    if any(x in label for x in ['화면','표시','계기','상태','유량','조작반','작동']): return 'status'
    return 'physical'

result={}
for sid, row in DATA.items():
    intro, clues, deduction, solution, wrong, outcome, help_text=row
    entries=[]
    for i, source in enumerate(clues):
        label, body=source.split(' | ',1)
        # Player observations, without manuscript directions to the implementer.
        sentences=re.split(r'(?<=[.!?])\s+',body)
        clean=[s for s in sentences if not any(x in s for x in ['보여준다','드러낸다','단서다','제공한다','명시한다','연출','플레이어','선택을 유도','UI','설명을 붙인다'])]
        observation=' '.join(clean) or sentences[0]
        entries.append(dict(id=f'{sid}-c{i+1}',title=label,kind=kind(label),text=observation,sourceText=body))
    result[sid]=dict(intro=intro,clues=entries,deduction=deduction,solution=solution,wrong=wrong,outcome=outcome,help=[re.sub(r'^[①②③]\s*','',x.strip()) for x in help_text.split(' / ')])
out=ROOT/'shared/scenario_hints.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'{len(result)} scenarios / {sum(len(x["clues"]) for x in result.values())} clues exported')
