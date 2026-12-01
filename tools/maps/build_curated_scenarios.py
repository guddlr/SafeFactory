"""Build 24 reviewed, one-case/one-scene experiences from refreshed KOSHA API data.
Run after app.collectors.accident_cases. Raw API records stay outside git.
"""
import copy,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).parent))
from build_case_index import clean_summary,case_tags,TYPES
from route_clearance import repair_routes
P=ROOT/'shared'
def read(p):return json.loads(p.read_text(encoding='utf-8'))
def write(p,o):p.write_text(json.dumps(o,ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
def main():
 raw=read(ROOT/'data/raw/accident_cases/제조업.json');byid={r['boardno']:r for r in raw}
 scripts=read(P/'cutscenes.json');exp=read(P/'scenario_expansion.json')
 existing={p.stem:read(p)for p in (P/'scenarios').glob('s*.json')if int(p.stem[1:])<=13}
 caseids={k:(s.get('explain',{}).get('case')or{}).get('boardno')for k,s in existing.items()}
 caseids.update(s02='20211229114001ZKOF59',s06='20260930132929IOOG53',s07='20260629201715BY3E43',s08='20251028134051NJTDXE',s11='20260413153409B1XHN8',s12='20140922203956HH2V2M',s13='202604281549295LDUY4')
 upgrades={
 's04':('grating','분쇄선별기 발판 해체','분쇄선별기 작업발판의 그레이팅을 들어 분리한다.','발판 단부로 이동하다 지지면을 잃고 추락한다.',[('instruct_worker','stopped',True,'작업발판 해체 중지 지시'),('install','walkway',True,'해체구간 임시 작업발판 설치'),('lock','lifeline',True,'독립 지지점에 추락 방지 안전대 연결')]),
 's07':('solvent','컨베이어 스티커 제거','금속 컨베이어에 붙은 스티커를 신너와 천으로 닦아 제거한다.','주변의 용접 불티가 신너에 옮겨붙어 화재가 발생한다.',[('instruct_worker','stopped',True,'인접 용접·신너 세척 동시 작업 중지 지시'),('remove','fuel_removed',True,'신너 용기를 화기 작업구역 밖으로 격리'),('install','guard',True,'용접 불티 비산 방지 차단막 설치')]),
 's08':('filling','TMAH 용기 충전','충전 노즐 아래 20kg 용기를 놓고 충전 설비를 조작한다.','충전 중 약액이 용기 밖으로 비산해 작업자에게 닿는다.',[('power_off','power_on',False,'TMAH 충전 설비 정지'),('install','guard',True,'충전부 비산 방지 차폐·밀폐 연결 설치'),('replace','repaired',True,'누출 연결부 교체·누설 시험 실시')]),
 's13':('argon','배관 내부 내시경 검사','대구경 배관 입구로 들어가 내시경으로 내부를 검사한다.','계속 유입되는 아르곤으로 산소가 부족해져 쓰러진다.',[('lock','isolated',True,'배관 아르곤 공급 차단·잠금'),('install','ventilation',True,'배관 내부 강제 환기 실시'),('gas_check','verified',True,'산소농도 측정·감시인과 구조계획 확인')])}
 def configure(s,program,title,work,acc,fix):
  h=s['hazard'];s.update(title=title,area=title,briefing=work+' 사고를 막기 위한 조치를 순서대로 수행하세요.')
  h.update(program=program,model=f'hazards/case_{program}.glb',name=title+' 설비',pos=[0,0,-4],yaw=0,ordered=True,actions=[f[0]for f in fix]+['tag','instruct_worker'],actionLabels={a:label for a,node,to,label in fix},fix=[dict(node=node,to=to,action=a)for a,node,to,label in fix],state={node:not to for a,node,to,label in fix},neutral=[] if any(a=='instruct_worker' for a,_,_,_ in fix)else['instruct_worker'],attach=[dict(model='characters/worker.glb',pos=[0,0,1],yaw=180,nodes=dict(helmet=True,hair=False))])
  h['actionLabels'].setdefault('instruct_worker',title+' 중지·안전구역 이탈 지시');h['actionLabels']['tag']=title+' 작업구역 위험 표지 부착'
  h.pop('conveyorLine',None);s.pop('housekeeping',None)
  s['camera']={'pos':[4.5,3.4,1.2],'target':[0,1.3,-4]}
  s['props']=[p for p in s['props'] if abs(p['pos'][0])>4.5 or abs(p['pos'][2]+3.2)>5.0]
  s['zones']=[dict(x=0,z=-3.7,w=6.6,d=6.0,color='#c9a641',kind='work',label=title)]
  if program=='roof':
   s['camera']={'pos':[7,6.7,4],'target':[0,3,-4]};s['props']=[];s['zones']=[]
  s['explain']['unsafe']=acc;s['explain']['fix']=' → '.join(f[3]for f in fix);s['explain']['law']=[]
  scripts[h['id']]={'c1':work,'c2':acc,'fx':scripts.get(h['id'],{}).get('fx','gas'),'title':title+' 사고'}
  s['workSequence']=[{'from':0,'to':9,'action':work},{'from':9,'to':11.2,'action':'위험 지점 접근·작업 지속'},{'from':11.2,'to':14.5,'action':acc}]
 for sid,args in upgrades.items():configure(existing[sid],*args)
 existing['s06']['title']='천장 조명 설치 작업';existing['s06']['area']='신축창고 조명 설치';scripts[existing['s06']['hazard']['id']]['c1']='A형 사다리 위에서 천장 조명을 양손으로 설치한다.'
 existing['s12'].update(title='PP보드 분쇄 작업',area='PP보드 재생 분쇄 공정',briefing='PP보드를 분쇄기에 투입하는 공정입니다. 누전 사고를 예방하세요.');existing['s12']['hazard']['name']='PP보드 분쇄기'
 h12=existing['s12']['hazard'];h12['state']['power_on']=True;h12['ordered']=True
 h12['fix']=[{'node':'power_on','to':False,'action':'power_off'}]+[f for f in h12['fix'] if f['action']!='power_off']
 h12['actionLabels']={'power_off':'PP보드 분쇄기 전원 차단','replace':'손상 전원 케이블 교체','install':'분쇄기 전원회로 누전차단기 설치','instruct_worker':'PP보드 투입 중지·전원 차단 지시'}
 s2=existing['s02'];h2=s2['hazard']
 s2.update(title='컨베이어 이물질 제거',area='건설폐기물 선별 공정',briefing='가동 중인 컨베이어의 이물질 제거 작업입니다. 정지·잠금 후 물림점 방호를 복구하세요.')
 h2.pop('operation',None);h2.pop('conveyorLine',None);s2['props']=[p for p in s2['props'] if not p.get('conveyorLine')];h2['attach']=h2['attach'][:1]
 h2['attach'][0].update(pos=[1.2,0,.72],yaw=180);h2['attach'][0].pop('operation',None)
 h2['state'].update(power_on=True,isolated=False,cargo_1=False,cargo_2=False);h2['ordered']=True
 h2['fix']=[dict(node='power_on',to=False,action='power_off'),dict(node='isolated',to=True,action='lock'),dict(node='guard',to=True,action='install',also={'guard_removed':False})]
 h2['actionLabels']={'power_off':'이물질 제거 전 컨베이어 정지','lock':'컨베이어 전원 차단·잠금','install':'풀리·구동부 물림점 방호덮개 설치','instruct_worker':'가동 중 이물질 제거 중지 지시'}
 scripts[h2['id']].update(c1='컨베이어가 가동 중인 상태에서 풀리에 낀 이물질을 손으로 제거한다.',c2='오른팔이 회전하는 풀리의 물림점에 끼인다.',title='컨베이어 청소 중 끼임')
 s2['explain'].update(unsafe=scripts[h2['id']]['c2'],fix='컨베이어 정지 → 전원 차단·잠금 → 물림점 방호덮개 복구',law=[])
 s2['workSequence']=[{'from':0,'to':13,'action':scripts[h2['id']]['c1']},{'from':13,'to':14.5,'action':scripts[h2['id']]['c2']}]
 for e in exp:
  sid=e['id'];caseids[sid]=e['caseId'];s=copy.deepcopy(existing['s12']);s.update(id=sid,order=int(sid[1:]));s['hazard']['id']='H-CASE-'+sid[1:]
  scripts[s['hazard']['id']]={'fx':e['fx']}
  configure(s,e['program'],e['title'],e['work'],e['accident'],[(f['action'],f['node'],f['to'],f['label'])for f in e['fix']]);existing[sid]=s
 types=copy.deepcopy(TYPES)
 for t in types:t['scenarios']+= [e['id']for e in exp if e['type']==t['id']];t['cases']=[]
 for sid,s in existing.items():
  r=byid[caseids[sid]];summary=clean_summary(r.get('contents',''));tags,hour=case_tags(r['keyword'],summary)
  c={'id':r['boardno'],'scenario':sid,'title':r['keyword'],'summary':summary,'deaths':int(r.get('atcflcnt')or 0),'tags':tags,'hour':hour,'sourceUrl':'https://www.data.go.kr/data/15163146/fileData.do','apiEndpoint':'https://apis.data.go.kr/B552468/disaster_api02/getdisaster_api02','retrievedAt':'2026-12-01'}
  s['curatedCase']=True;s['night']='night'in tags;s['explain']['case']={**c,'boardno':c['id'],'source':'안전보건공단 국내재해사례 API','relevance':'사례의 작업·사고 경위를 바탕으로 재구성했습니다. 치수·배치·작업 시간은 교육용이며 실제 현장 복제가 아닙니다.'}
  s['workSequence']=s.get('workSequence')or[dict(from_=0,to=9,action=scripts[s['hazard']['id']]['c1']),dict(from_=9,to=14.5,action=scripts[s['hazard']['id']]['c2'])]
  for step in s['workSequence']:
   if 'from_' in step:step['from']=step.pop('from_')
  next(t for t in types if sid in t['scenarios'])['cases'].append(c)
  changed=repair_routes(s)
  print(f'{sid}: {changed} background routes repaired')
  write(P/'scenarios'/f'{sid}.json',s)
 for t in types:assert len(t['scenarios'])==len(t['cases'])==4,t['id']
 write(P/'accident_types.json',dict(types=types,mode='curated-one-case-per-scene',retrievedAt='2026-12-01',sourceCounts={'manufacturing':len(raw),'construction':len(read(ROOT/'data/raw/accident_cases/건설업.json'))}))
 scripts['_doc']='24개 전용 사례별 실시간 3D 영상. 원문 사례와 작업·사고 동작을 일대일 연결한다.';write(P/'cutscenes.json',scripts)
 print('24 curated scenarios, four per type')
if __name__=='__main__':main()
