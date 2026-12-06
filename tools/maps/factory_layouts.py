"""Deliberate work cells and circulation for the ten training rooms.

Coordinates are authored, not random empty-space filling. Shared access areas,
columns, transfer stands and complete walking segments are checked before export.
"""
import json
import math
from pathlib import Path

CASE_IDS = ['20260413152319XKB88K','202605281621537G75H2','20241231142129LE9WC4',
            '20260903134444M62KYD','20260930132837YU4TVK','20260428155011G7Q24P',
            '20260629201715BY3E43',None,'20240731162023AFG1U4','202607271051058BW86DW']

def apply_layout(sc, api):
    n=sc['order']; props=[]; zones=[]; clear=[]
    def p(stem,x,z,yaw=0,**kw):
        prefix='hazards' if stem in {'press','conveyor','stack','platform_edge','floor_opening','ladder','welding_zone','chem_shelf','electric_panel','gas_cylinders','portable_tool','confined_tank'} else 'props'
        item=api['prop'](f'{prefix}/{stem}.glb',x,z,yaw,**kw);props.append(item);return item
    def area(label,x0,z0,x1,z1,color='#e3bd36',kind=None,access=False):
        item=api['zone'](x0,z0,x1,z1,color);item['label']=label
        if kind:item['kind']=kind
        zones.append(item)
        if access:clear.append({'label':label,'rect':[x0,x1,z0,z1]})
    def person(role,x,z,yaw=0):
        q=api['standing'](x,z,yaw);q.update(name=role,task='machine_monitor');props.append(q);return q
    def hz(x,z,yaw=0):sc['hazard'].update(pos=[x,0,z],yaw=yaw)
    def cell(kind,x,z,yaw=90,hazard=False,operator=True,index=1):
        if hazard:hz(x,z,yaw)
        else:
            machine=p(kind,x,z,yaw,name=f'{kind.upper()} {index:02d}')
            if kind=='workbench':machine['toolVariant']=(index+n)%6
        theta=math.radians(yaw);c,s=math.cos(theta),math.sin(theta)
        def local(dx,dz):return (x+dx*c+dz*s,z-dx*s+dz*c)
        raw,done={'press':('press_raw','press_done'),'cnc':('cnc_raw','cnc_done'),'workbench':('assy_raw','assy_done'),'welding_zone':('weld_raw','weld_done')}[kind]
        spacing=2.45 if kind in ('press','cnc') else (2.60 if kind=='welding_zone' else 1.65)
        raw_prop=p(raw,*local(-spacing,.5),yaw);done_prop=p(done,*local(spacing,.5),yaw)
        if kind=='workbench' and not hazard:
            raw_prop.update(name='가공품 수거 상자',nodes={'fill_1':True,'fill_2':False,'fill_3':False,'fill_4':False},stockLift=0,stockProcess={'role':'bench','phase':(index*3.7+n*1.9)%16})
        if kind=='cnc' and not hazard:
            phase=(index*3.7+n*1.9)%16
            raw_prop.update(stockLift=0,stockProcess={'role':'cnc_raw','phase':phase})
            done_prop.update(stockLift=0,stockProcess={'role':'cnc_done','phase':phase})
        if kind=='press' and not hazard:
            phase=(index*3.7+n*1.9)%16
            raw_prop.update(stockLift=0,stockProcess={'role':'raw','phase':phase})
            done_prop.update(stockLift=.55,stockProcess={'role':'done','phase':phase})
        if operator and not hazard:
            operation={'kind':kind,'phase':(index*3.7+n*1.9)%16}
            machine['operation']=operation
            pose='weld' if kind=='welding_zone' else 'stand'
            actor=api['attach'](pose,0,0,1.04,180)
            actor.update(operation=operation,anim='inspect',name={'press':'프레스 조작 담당','cnc':'가공기 조작 담당','workbench':'조립·검사 담당','welding_zone':'용접 담당'}[kind])
            if kind=='welding_zone':actor.update(task='welding_seam',pos=[.1,0,.46])
            elif kind=='cnc':actor['pos']=[-.25,0,1.16]
            elif kind=='workbench':actor['pos']=[-.25,0,.68]
            # 'lane' 은 컨베이어 맞은편 자리에만 쓰인다. 이 설비들은 한 사람만 둔다(같은 자리에 두 명이 겹쳐 그려짐)
            machine['attach']=[actor]

        xs,zs=zip(*(local(a,b) for a in [-spacing-.75,spacing+.75] for b in [-1.1,1.85]))
        area({'press':'PRESS','cnc':'MACHINING','workbench':'ASSEMBLY','welding_zone':'WELDING'}[kind]+f' {index:02d}',min(xs),min(zs),max(xs),max(zs))
    def rack(x,z,yaw=90):p('pallet_rack',x,z,yaw)
    # Real shell: single loading/entry opening is at x=1..5, z=-20.
    area('WALKWAY',1.4,-19.1,3.4,14.9,'#f0f0dc','aisle',True)
    area('ACCESS',-10.5,-18.5,3.4,-16.9,'#f0f0dc','aisle',True)
    area('ACCESS',-10.5,13.1,10.5,14.9,'#f0f0dc','aisle',True)
    p('exit_sign',3,-19.78,0,y=4.85)
    p('exit_sign',-11.76,11,90,y=2.95);p('exit_sign_l',11.76,11,-90,y=2.95)
    for x in [.3,5.7]:p('bollard',x,-19.2)
    # No furniture is flush against a structural column (x=+-11.625).
    for x,yaw in [(-11.75,90),(11.75,-90)]:p('hydrant',x,17, yaw)
    area('FIRE ACCESS',-11.7,16.3,-9.9,17.7,'#e66b52',access=True)
    area('FIRE ACCESS',9.9,16.3,11.7,17.7,'#e66b52',access=True)
    p('safety_board',-8.2,19.3,180);p('trash_bins',-10.3,18.8,180)
    p('sign_stand',-.5,15.9,180)
    p('wall_sign',-11.75,-16.9,90)
    for x in [-10.3,10.3]:p('fire_ext',x,-15.9)
    props.append(api['seated'](8.2,17.8,180))
    area('PRODUCTION OFFICE',6.9,16.1,9.5,18.7)
    for x in [-4.9,-3.6]:p('pallet_jack',x,16.7,180)
    area('TRUCK PARKING',-5.5,15.6,-2.9,17.7)
    p('hand_cart',-.6,18,0)
    if n in [1,4,5,7,9]:
        q=p('crane_runway',0,0);q['overhead']=True
        q=p('crane_bridge',0,-12);q.update(overhead=True,path=[[0,-14],[0,14]],speed=.35,fixedYaw=True)
    # People and carts use distinct strips; no unoccupied forklift drives itself.
    route=api['walker']([(2.4,-15.5),(2.4,11.8)]);route['name']='현장 순회 담당';props.append(route)
    if n not in [3,10]:
        haul=api['hauler']([(-.6,8.5),(-.6,-10.5)],(-1.6,8.5));haul.update(name='자재 운반 담당',stationSide=-1);props.append(haul)
        area('MATERIAL TRANSFER',-1.9,-12,.5,10,'#d1c183','aisle')

    if n==1:
        sc['hazard']['attach'][0].update(operation={'kind':'maintenance','phase':0},anim='inspect',task='press_maintenance',pos=[.22,0,.98],yaw=180)
        for i,z in enumerate([-11,-4,3,10]):cell('press',-6.4,z,90,hazard=z==-4,index=i+1)
        for z in [-12,-8,-4,0,4,8]:p('die_rack',9.7,z,-90)
        for z in [-10,-3,4]:cell('workbench',6.5,z,0,index=int((z+10)/7)+1)
        for z in [-13,-8,-3,2,7]:rack(-10.4,z)
        sc['briefing']='프레스 4대와 금형 보관·검사 구역이 있는 작업장입니다. 위험한 곳 1곳을 찾아 고치세요.'
    elif n==2:
        # A continuous line with access along both sides; 3.2 m section pitch.
        for i,z in enumerate([-10,-6.8,-3.6,-.4,2.8]):
            if i==2:hz(-5,z,90)
            else:
                machine=p('conveyor',-5,z,90)
                machine['conveyorLine']={'terminal':i==0}
                role={0:'pack',4:'feed'}.get(i)
                if role:
                    operation={'kind':'conveyor_'+role,'phase':0,'line':True}
                    machine['operation']=operation
                    actor=api['attach']('stand',.12,0,.64,180)
                    actor.update(operation=operation,anim='inspect',name={'feed':'컨베이어 투입 담당','inspect':'컨베이어 검사 담당','pack':'컨베이어 포장 담당'}[role])
                    machine['attach']=[actor,dict(actor,operation={**operation,'lane':1},name=actor['name']+' 2')]
        operation={'kind':'conveyor_inspect','phase':0,'line':True}
        sc['hazard']['operation']=operation
        sc['hazard']['conveyorLine']={'terminal':False}
        sc['hazard']['attach']=[dict(api['attach']('stand',.12,0,.64,180),operation={**operation,'lane':lane},anim='inspect',name='컨베이어 검사 담당 '+str(lane+1)) for lane in [0,1]]
        p('assy_raw',-5,5.7)
        finished=p('assy_done',-5,-13.1)
        finished['nodes']={**finished.get('nodes',{}),**{f'fill_{j}':False for j in range(1,9)}}
        dispatch=dict(api['attach']('stand',0,0,0,0),operation={'kind':'line_dispatch','phase':0},anim='inspect',name='완제품 운반 담당')
        next(q for q in props if q.get('operation',{}).get('kind')=='conveyor_pack')['attach'].append(dispatch)
        area('CONVEYOR LINE',-6.2,-14.2,-3.2,6.8)
        for i,z in enumerate([-10,-3,4]):cell('workbench',7,z,0,index=i+1)
        for z in [-12,-7,-2,3,8]:rack(-10.4,z)
        # The three line operators are attached to their own feed/inspect/pack stations.
    elif n==3:
        hz(6,-5)
        sc['hazard']['attach'][0].update(pos=[2.35,0,2.5],anim='walk',path=[[2.35,2.5],[2.35,-2.5]],name='지게차 옆 보행 작업자')
        for x in [-10.4,-5.3]:
            for z in [-13,-8,-3,2,7]:rack(x,z)
        for x in [6,8.4]:
            for z in [5,8,11]:p('stack',x,z)
        area('OUTBOUND STAGING',4.8,3.8,9.6,12.2)
        for z in [-13,0]:person('입출고 검수 담당',-.8,z,-90).update(task='shipping_inspection')
        packing=p('workbench',7,-13,0)
        packing.update(name='출하 포장·검수대',operation={'kind':'shipping_packing','phase':0},attach=[{'model':'characters/worker.glb','pos':[0,0,.78],'yaw':180,'nodes':{'helmet':True,'hair':False},'anim':'inspect','name':'포장·검수 담당','operation':{'kind':'shipping_packing','phase':0}}])
        for z in [5,8,11]:p('guard_fence',4.2,z,90)
    elif n==4:
        hz(-6.5,-7)
        p('platform_edge',-6.5,8)
        for i,z in enumerate([-11,-4,3,10]):cell('cnc',7,z,-90,index=i+1)
        cell('workbench',-6.5,1,0)
        rack(-10.4,-12);rack(-10.4,3)
        person('설비 점검 보조',-3.8,-9,180)
        area('MAINTENANCE PLATFORM',-8,-8.4,-2.6,-5.6)
    elif n==5:
        for i,z in enumerate([-11,-4,3,9.7]):cell('cnc',-6.4,z,90,index=i+1)
        hz(7,-4)
        for x in [5.7,8]:p('partition',x,-7.4)
        for z in [-5.8,-3.3]:p('partition',10.4,z,90)
        p('tool_cabinet',9.8,-1);p('lamp_box',9.8,1)
        person('배관 정비 보조',4.0,-3,90)
        p('floor_opening',7,7);cell('workbench',7,10,0)
        area('PIPELINE MODIFICATION',4.8,-5.8,9.2,-1,'#e3bd36')
        for z in [-13,-8,-3,2,7]:rack(-10.4,z)
    elif n==6:
        hz(-5.8,-5)
        sc['hazard']['attach'][0]['pos']=[0,1.213,.17]
        p('lamp_box',-8,-4.8);p('tool_cabinet',-8,-7)
        person('조명 작업 보조',-4,-5,-90)
        area('FACILITY SERVICE',-8.9,-8,-3,-2.5)
        for i,z in enumerate([-12,-6,0,6]):cell('workbench',7,z,0,index=i+1)
        for i,z in enumerate([4,10]):cell('workbench',-6.4,z,0,index=i+5)
        rack(-10.4,-12);rack(-10.4,4);rack(-10.4,9)
        p('ladder',-9.8,-8.5)
    elif n==7:
        for i,z in enumerate([-10,-2,6]):
            cell('welding_zone',-6,z,0,hazard=i==0,index=i+1)
            for x in [-7.1,-4.9]:p('weld_screen',x,z-2.2)
            p('weld_screen',-9.8,z,90)
        # The attached demonstration worker is a stationary setup pose; avoid a
        # second procedural jig materialising inside the actual welding table.
        sc['hazard']['attach'][0]['task']='welding_seam'
        sc['hazard']['attach'][0]['pos']=[.1,0,.46]
        for i,z in enumerate([-11,-4,3,10]):cell('workbench',7,z,0,index=i+1)
        p('fire_ext',-3,-11.5);person('화기작업 감시 담당',-3,-7,-90)
    elif n==8:
        hz(-9.9,-11,90)
        for z in [-14,-8]:p('chem_shelf',-9.9,z,90)
        for z in [-14,-11]:p('partition',-4.8,z,90)
        for x in [-9.3,-7]:p('partition',x,-5.7)
        for z in [-13.6,-8.4]:p('drums_pallet',-7.3,z)
        area('CHEMICAL STORAGE',-10.9,-15.8,-4.4,-5.4)
        person('자재 확인 담당',-6,-6.6,-90)
        for z in [0,5,10]:rack(-10.4,z)
        for i,z in enumerate([-11,-4]):cell('cnc',7,z,-90,index=i+1)
        cell('workbench',7,6,0)
    elif n==9:
        hz(8,-19.65)
        sc['hazard']['attach']=[{'model':'characters/worker.glb','pos':[.85,0,1.2],'yaw':-140,'nodes':{'helmet':True,'hair':False},'anim':'inspect','task':'panel_inspection','name':'전기 설비 점검 담당'}]
        for x in [6.8,9.6]:p('electric_panel',x,-19.65)
        area('ELECTRICAL SERVICE',5.5,-19.75,10.4,-16.2)
        for i,z in enumerate([-11,-4,3,9.7]):cell('cnc',-6.4,z,90,index=i+1)
        for z in [-12,-7,-2,3,8]:rack(-10.4,z)
        cell('workbench',7,-10,0);cell('workbench',7,3,0)
        p('tool_cabinet',9.4,-14.2)
    elif n==11:
        # CO2 공드럼통 작업 자리와 우측 일반 용접 셀.
        hz(-10.6,-6,90)
        for z in [-1.5,3]:p('gas_cylinders',-10.6,z,90)
        area('DRUM HOT WORK',-11.2,-8.7,-7.8,-4.7,'#e87722')
        for i,z in enumerate([-12,8]):cell('workbench',-6.4,z,0,index=i+1)
        for i,z in enumerate([-10,-2,6]):
            cell('welding_zone',7,z,0,index=i+1)
            for x in [5.9,8.1]:p('weld_screen',x,z-2.2)
        person('화기작업 관리 담당',-7.6,-3.8,-90)
        p('fire_ext',-8.6,-8.6)
    elif n==12:
        # 정비 구역: 왼쪽 이동식 연마 작업 자리 3곳(가운데가 문제), 오른쪽 가공기 라인
        hz(-6.5,-4,0)
        for z in [-11,4]:
            q=p('portable_tool',-6.5,z,0)
            q['attach']=[dict(api['attach']('stand',0,0,.72,180),name='연마 작업자')]
        area('MAINTENANCE',-8.4,-12.4,-4.6,5.6)
        for z in [-13,-7,1,9]:rack(-10.4,z)
        for i,z in enumerate([-11,-4,3,9.7]):cell('cnc',7,z,-90,index=i+1)
        p('tool_cabinet',-4.2,-8);person('설비 보전 담당',-3.6,0,-90)
    elif n==13:
        # 탱크 정비 구역: 왼쪽 누운 저장탱크 2기(앞쪽이 문제), 오른쪽 약품 드럼·조립 셀
        hz(-6.5,-8,0)
        p('confined_tank',-6.5,4,0)
        area('CONFINED SPACE',-9,-9.4,-4,-5.2,'#2a7de1')
        for z in [-13.6,-10]:p('drums_pallet',7.3,z)
        p('chem_shelf',10.4,-6,-90)
        for i,z in enumerate([2,9]):cell('workbench',7,z,0,index=i+1)
        person('탱크 작업 감시 담당',-3.4,-3,-120)
    else:
        for z in [-13,-8,-3,2,7]:rack(-10.4,z)
        for x in [-7.5,-4.9]:
            for z in [-13,-9,-5,0,4,8]:
                if x==-4.9 and z==-5:hz(x,z)
                else:p('stack',x,z)
        area('PALLET STORAGE',-8.4,-14,-3.8,9.2)
        p('forklift',7,7,180);p('forklift',7,-8,180)
        area('FORKLIFT PARKING',5.5,3.8,8.6,9.2)
        area('FORKLIFT PARKING',5.5,-11.2,8.6,-5.8)
        for z in [-11,-7,-3,1,5,9]:p('guard_fence',4.2,z,90)
        person('적재 검수 담당',-2.6,-12,-90);cell('workbench',7,-14,0)
        sc['hazard']['attach']=[{'model':'characters/worker.glb','pos':[1.3,0,.7],'yaw':-90,'nodes':{'helmet':True,'hair':False},'anim':'inspect','task':'stack_inspection','path':[[1.3,.7],[1.3,-.5]],'name':'적재물 점검 작업자'}]

    if n not in [3,10]:
        # Dedicated tool parking between cell banks, outside either walking strip.
        for z in [-14.9,11.6]:p('tool_cabinet',4.2,z)
    sc['props']=props;sc['zones']=zones
    x,_,z=sc['hazard']['pos']
    sc['camera']={'pos':[2,2.8,min(12,z+10)],'target':[x,1.0,z]}
    if n==8:sc['camera']={'pos':[-2.4,2.5,-3.6],'target':[-9.5,1.2,-11]}
    if n==9:sc['camera']={'pos':[4,2.3,-11],'target':[8,1.2,-19]}
    if n==6:sc['camera']['target'][1]=1.7
    sc['layout']={'version':2,'access':clear,'flow':'입고 → 공정별 자재 → 작업 셀 → 검사·포장 → 출하','validation':'authored cells, separate circulation and column clearance'}
    # Link the collected record by its stable ID. Do not invent missing causes.
    cid=CASE_IDS[n-1] if n<=len(CASE_IDS) else None
    if n==10:cid='20260727105158BW86DW'
    case=next((c for c in api['CASES'] if c.get('boardno')==cid),None) if cid else None
    if case:
        sc['explain']['case']={'title':case['keyword'].strip(),'summary':' '.join((case.get('contents')or'').split())[:400],
                              'boardno':cid,'source':'data/raw/accident_cases/제조업.json',
                              'relevance':'같은 재해 유형을 설명하는 참고 사례입니다. 이 장면은 교육용으로 재구성했으며 실제 사업장의 배치·물품을 재현한 것은 아닙니다.'}
    elif n==8 and not cid:
        sc['explain']['case']=None
        sc['explain']['caseNote']='수집된 사례에서 용기 표시·MSDS 누락과 직접 일치하는 사례를 확인하지 못해 관련 없는 화상 사례는 제외했습니다.'
    from housekeeping_layout import housekeeping
    housekeeping(sc,api)
    return sc

def validate(sc,api):
    """Conservative plan-envelope checks, including generated transfer stands."""
    foot=dict(api['FOOT']);foot.update(pallet_jack=(-.38,.38,-.82,.82),sign_stand=(-.4,.4,-.35,.35),lamp_box=(-.31,1.1,-.31,.45),forklift=(-.65,.65,-1.34,2.34),workbench=(-.92,.92,-.42,.46))
    bounds=Path(__file__).with_name('model_bounds.json')
    if bounds.exists():foot.update(json.loads(bounds.read_text(encoding='utf-8')))
    rect=api['_rect'];objects=[];paths=[];errors=[]
    for p in [sc['hazard'],*sc['props']]:
        name=Path(p['model']).stem
        if p.get('overhead') or p['pos'][1]>2.5:continue
        path=p.get('path') or p.get('route')
        if path:
            paths.append((p,path))
            if p.get('anim')=='haul':
                for at,prev,nxt in [(path[0],path[0],path[1]),(path[-1],path[-2],path[-1])]:
                    dx,dz=nxt[0]-prev[0],nxt[1]-prev[1];d=math.hypot(dx,dz);sgn=p.get('stationSide',1)
                    fx,fz=dz/d*sgn,-dx/d*sgn
                    objects.append(({'name':'운반 받침대','model':'station'},rect((-.31,.31,-.18,.18),at[0]+fx*.5,at[1]+fz*.5,math.degrees(math.atan2(fx,fz)))))
            continue
        if name.startswith('worker'):name='_seated' if p.get('anim')=='work' else '_stand'
        if name not in foot:continue
        envelope=foot.get(name+':safe',foot[name]) if p is not sc['hazard'] else foot[name]
        if name=='conveyor':
            envelope=(-1.56,1.6,-.32,.325)
            if p is sc['hazard']:objects.append(({'name':'분리된 컨베이어 덮개','model':'removed_guard'},rect((1.35,2.05,.75,1.12),p['pos'][0],p['pos'][2],p.get('yaw',0))))
            for extra,label in [((1.3,1.6,.325,.673),'구동 모터'),((-.92,-.58,.325,.48),'조작함')]:
                objects.append(({'name':p['name']+' '+label,'model':'conveyor_component'},rect(extra,p['pos'][0],p['pos'][2],p.get('yaw',0))))
        if name=='workbench':
            envelope=(*envelope[:3],.38)
            objects.append(({'name':p['name']+' 바이스 핸들','model':'vise_handle'},rect((.52,.74,.38,.46),p['pos'][0],p['pos'][2],p.get('yaw',0))))
        objects.append((p,rect(envelope,p['pos'][0],p['pos'][2],p.get('yaw',0))))
        if p.get('operation'):
            if name=='conveyor':
                for lane in [0,1]:
                    off=(-.45 if p['operation']['kind']=='conveyor_pack' else 0)+lane*1.8
                    box=(off+.49,off+1.03,.40,.86) if lane==0 else (off-1.03,off-.49,-.86,-.40)
                    op=(off-.05,off+.41,.43,.88) if lane==0 else (off-.41,off+.05,-.88,-.43)
                    for label,envelope in [('부품 받침대',box),('작업자',op)]:
                        objects.append(({'name':p['name']+' '+label+str(lane+1),'model':'line_station'},rect(envelope,p['pos'][0],p['pos'][2],p.get('yaw',0))))
            else:
                op={'press':(-.23,.23,.72,1.15),'cnc':(-.48,1.06,.94,1.39),'workbench':(-.48,-.02,.42,.84),'welding_zone':(-.13,.33,.24,.69)}[name]
                objects.append(({'name':p['name']+' 작업자','model':'operator'},rect(op,p['pos'][0],p['pos'][2],p.get('yaw',0))))
    def overlap(a,b,gap=0):return a[0]<b[1]-gap and a[1]>b[0]+gap and a[2]<b[3]-gap and a[3]>b[2]+gap
    for i,(p,r) in enumerate(objects):
        label=f"{p['name']} {p.get('pos','')}"
        if r[0]<-11.81 or r[1]>11.81 or r[2]<-19.81 or r[3]>19.81:errors.append(f'wall: {label}')
        if p['model'].endswith(('hydrant.glb','wall_sign.glb')):
            for z in [-15,-9,-3,3,9,15]:
                if r[2]<z+1 and r[3]>z-1:errors.append(f'window: {label}')
        for x in [-11.625,11.625]:
            for z in [-18,-12,-6,0,6,12,18]:
                if overlap(r,(x-.22,x+.22,z-.25,z+.25)):errors.append(f'column: {label}')
        for x in [-6,0,6]:
            for z in [-19.65,19.65]:
                if overlap(r,(x-.22,x+.22,z-.2,z+.2)):errors.append(f'gable column: {label}')
        for other,rr in objects[i+1:]:
            if overlap(r,rr,.025):errors.append(f"objects: {label} / {other['name']} {other.get('pos','')}")
        for a in sc['layout']['access']:
            if p['model'].endswith('hydrant.glb') and a['label']=='FIRE ACCESS':continue
            if overlap(r,a['rect'],.025):errors.append(f"access: {label} / {a['label']}")
    for p,path in paths:
        for a,b in zip(path,path[1:]+[path[0]]):
            distance=math.dist(a,b)
            for i in range(max(1,math.ceil(distance/.15))+1):
                t=i/max(1,math.ceil(distance/.15));x=a[0]+(b[0]-a[0])*t;z=a[1]+(b[1]-a[1])*t
                # Body, arms and carried carton occupy a 0.6 m wide envelope.
                r=(x-.30,x+.30,z-.30,z+.30)
                for other,rr in objects:
                    if overlap(r,rr,.01):errors.append(f"route: {p['name']} / {other['name']} {other.get('pos','')}")
    return sorted(set(errors))

def write_plans(scenarios,root):
    """Reviewable floor plans independent of camera/roof occlusion."""
    import html
    cards=[]
    for sc in scenarios:
        def xy(x,z):return (30+(x+12)*11,25+(z+20)*11)
        shapes=['<rect x="30" y="25" width="264" height="440" fill="#e9eeea" stroke="#465c55"/>']
        for zone in sc['zones']:
            x,y=xy(zone['x']-zone['w']/2,zone['z']-zone['d']/2)
            shapes.append(f'<rect x="{x}" y="{y}" width="{zone["w"]*11}" height="{zone["d"]*11}" fill="none" stroke="{zone["color"]}"/><text x="{x+2}" y="{y+8}" font-size="5">{zone.get("label","")}</text>')
        for p in [*sc['props'],sc['hazard']]:
            if p.get('overhead') or p['pos'][1]>2.5:continue
            x,y=xy(p['pos'][0],p['pos'][2]);human=p['model'].startswith('characters/');color='#d44c31' if p is sc['hazard'] else '#2875a4' if human else '#667b70'
            shapes.append(f'<circle cx="{x}" cy="{y}" r="{3 if human else 4}" fill="{color}"><title>{html.escape(p["name"])}</title></circle>')
            route=p.get('path')or p.get('route')
            if route:shapes.append('<polyline fill="none" stroke="#2875a4" stroke-dasharray="3 2" points="'+' '.join(f'{xy(*q)[0]},{xy(*q)[1]}' for q in route)+'"/>')
        cards.append(f'<section><h2>{sc["id"]} {html.escape(sc["title"])}</h2><svg viewBox="0 0 324 490">'+''.join(shapes)+'</svg></section>')
    (root/'docs/factory-layouts.html').write_text('<!doctype html><html lang="ko"><meta charset="utf-8"><title>공장 10개 맵 배치 검토</title><style>body{font-family:Arial,sans-serif;background:#f5f6f3;color:#263b34;margin:24px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px}section{background:white;padding:14px;border-radius:12px}h2{font-size:17px}svg{width:100%}</style><h1>공정별 공장 배치</h1><p>회색: 설비 · 파랑: 작업자/이동 경로 · 빨강: 교육 상황. 물체에 마우스를 올리면 이름을 볼 수 있습니다.</p><main>'+''.join(cards)+'</main></html>',encoding='utf-8')
