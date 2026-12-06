import {Group,Mesh,BoxGeometry,MeshStandardMaterial} from 'three'
import {detailBuilder} from './referenceProps.js'

// 설비마다 실제로 쓰는 전원 차단장치를 따로 만든다 (모두 잠금 걸 자리가 있고, 노란 감전 경고 표지가 붙어 있다).
//  estop   : 컨베이어 옆 비상정지 스탠드 (버섯형 비상정지 버튼)
//  rotary  : 공작기계·롤러 주전원 로터리 차단기 — 회색 함 + 노란 판 위 빨간 권총형 손잡이(0/I), 손잡이 아래 자물쇠 고리
//  safety  : 크레인·대차 주전원 안전개폐기 — 큰 회색 함 옆면의 레버 손잡이, 레버 잠금 구멍
//  breaker : 용접기·가스설비 분기 차단기함 — 투명 창 안에 배선용 차단기 줄, 문 손잡이와 열쇠
//  plug    : 이동식 설비 인터록 콘센트 — 스위치를 끄지 않으면 플러그가 안 빠지는 산업용 콘센트(빨간 CEE)에 플러그가 꽂혀 있다
export const ISOLATOR_TYPES=['estop','rotary','safety','breaker','plug']
const grey=new MeshStandardMaterial({name:'enclosure_ral7035',color:'#c9ccc6',metalness:.15,roughness:.55})
const cee=new MeshStandardMaterial({name:'cee_socket_red',color:'#b8312a',roughness:.5})
const glass=new MeshStandardMaterial({name:'breaker_window',color:'#9fb2b8',transparent:true,opacity:.28,roughness:.15,depthWrite:false})

// 함(또는 문) 앞면(z=front)에 딱 붙인 노란 감전 경고 표지
function warnPlate(root,build,dark,yellow,y,front){
 const plate=new Mesh(new BoxGeometry(.075,.055,.005),yellow);plate.name='attached_warning_plate';plate.position.set(0,y,front+.0025);root.add(plate)
 const z=front+.006
 build.tube(dark,[[-.024,y-.017,z],[0,y+.02,z],[.024,y-.017,z],[-.024,y-.017,z]],.0015)
 build.tube(dark,[[.003,y+.01,z+.001],[-.005,y-.002,z+.001],[.004,y-.002,z+.001],[-.002,y-.012,z+.001]],.0015)
}
function housing(root,mat,size,pos){const h=new Mesh(new BoxGeometry(...size),mat);h.name='control_housing';h.position.set(...pos);root.add(h);return pos[2]+size[2]/2}
function post(build,dark,steel,top,double=false){
 for(const x of double?[-.12,.12]:[0]){
  build.box(dark,[.045,top,.045],[x,top/2+.01,0])
  for(const z of [-.09,.09])build.cyl(steel,.011,.006,[x+(double?0:.1),.03,z])
 }
 build.box(dark,[double?.36:.3,.025,.26],[0,.015,0])
}

export function createControlStation(materials,xpos,zpos,type='estop',cableTo=null){
 const root=new Group();root.name='isolator';root.position.set(xpos,0,zpos);root.userData.isolatorType=type
 const {dark,white,steel,yellow,red,rubber}=materials,build=detailBuilder(root,'control_station')
 if(type==='estop'){
  build.box(dark,[.055,1.2,.055],[0,.61,0]);build.box(dark,[.35,.025,.30],[0,.015,0])
  for(const x of [-.13,.13])for(const z of [-.11,.11]){build.cyl(steel,.013,.005,[x,.030,z]);build.cyl(steel,.007,.011,[x,.036,z])}
  for(const height of [.94,1.17])build.box(steel,[.13,.035,.045],[0,height,.035])
  housing(root,white,[.19,.32,.12],[0,1.06,.045])
  build.box(rubber,[.181,.309,.004],[0,1.06,.107]);build.box(white,[.176,.304,.009],[0,1.06,.112])
  for(const x of [-.075,.075])for(const height of [.928,1.192])build.cyl(steel,.005,.004,[x,height,.119],[Math.PI/2,0,0])
  build.cyl(yellow,.052,.006,[0,1.1,.120],[Math.PI/2,0,0])
  build.cyl(dark,.021,.015,[0,1.1,.129],[Math.PI/2,0,0])
  build.cyl(red,.038,.024,[0,1.1,.146],[Math.PI/2,0,0]);build.cyl(red,.033,.006,[0,1.1,.160],[Math.PI/2,0,0])
  warnPlate(root,build,dark,yellow,.96,.1165)
  build.box(steel,[.035,.012,.018],[0,.919,.123])
  build.cyl(dark,.016,.035,[0,.884,.045]);build.tube(rubber,[[0,.88,.045],[0,.84,-.043],[0,.45,-.043],[0,.065,-.043]],.010)
 }
 else if(type==='rotary'){
  // 유니스트럿 두 기둥에 단 회색 주전원 차단기
  post(build,dark,steel,1.42,true);for(const y of [1.0,1.36])build.box(steel,[.3,.04,.04],[0,y,0])
  const front=housing(root,grey,[.22,.27,.14],[0,1.2,.09])
  for(const [x,y] of [[-.09,1.315],[.09,1.315],[-.09,1.085],[.09,1.085]])build.cyl(steel,.006,.004,[x,y,front+.002],[Math.PI/2,0,0])
  // 노란 사각판 + 빨간 권총형 손잡이(OFF=가로), 0·I 표시
  build.box(yellow,[.13,.13,.006],[0,1.225,front+.003])
  build.cyl(red,.032,.03,[0,1.225,front+.02],[Math.PI/2,0,0]);build.box(red,[.12,.03,.032],[.02,1.225,front+.03])
  build.box(dark,[.004,.016,.002],[-.045,1.275,front+.007]);build.box(dark,[.012,.012,.002],[.045,1.275,front+.007])
  // 손잡이 아래 자물쇠 고리
  build.box(steel,[.04,.012,.02],[0,1.17,front+.016]);build.tube(steel,[[-.012,1.17,front+.026],[-.012,1.152,front+.026],[.012,1.152,front+.026],[.012,1.17,front+.026]],.003)
  warnPlate(root,build,dark,yellow,1.105,front)
  build.cyl(dark,.018,.03,[0,1.05,.09]);build.tube(rubber,[[0,1.05,.09],[0,.95,.05],[.12,.8,.03],[.12,.05,.03]],.011)
 }
 else if(type==='safety'){
  // 한 기둥에 단 큰 안전개폐기: 오른쪽 옆면 레버(아래 = 차단), 레버와 함에 맞뚫린 잠금 구멍
  post(build,dark,steel,1.5);build.box(steel,[.2,.04,.04],[0,1.42,.02]);build.box(steel,[.2,.04,.04],[0,.95,.02])
  const front=housing(root,grey,[.26,.4,.16],[0,1.18,.1])
  build.box(grey,[.245,.385,.006],[0,1.18,front+.003]);build.box(dark,[.246,.004,.002],[0,1.37,front+.0065])
  build.box(white,[.15,.05,.002],[0,1.31,front+.007]);for(let i=0;i<3;i++)build.box(dark,[.11-.03*i,.005,.001],[0,1.325-i*.012,front+.0085])
  build.cyl(dark,.022,.03,[.145,1.22,.1],[0,0,Math.PI/2])
  build.box(red,[.03,.2,.03],[.17,1.13,.12]);build.box(dark,[.04,.05,.04],[.17,1.035,.13])
  build.box(steel,[.012,.05,.04],[.142,1.06,.17]);build.cyl(dark,.006,.014,[.142,1.06,.17],[0,0,Math.PI/2])
  warnPlate(root,build,dark,yellow,1.07,front+.006)
  build.cyl(dark,.022,.04,[0,.97,.1]);build.tube(rubber,[[0,.96,.1],[0,.85,.05],[-.05,.6,.04],[-.05,.05,.04]],.013)
 }
 else if(type==='breaker'){
  // 문 달린 분기 차단기함: 투명 창 안에 배선용 차단기(검은 토글) 줄, 오른쪽 문 손잡이와 열쇠 구멍
  post(build,dark,steel,1.55,true);for(const y of [.95,1.45])build.box(steel,[.36,.04,.04],[0,y,0])
  const front=housing(root,grey,[.34,.44,.16],[0,1.2,.1])
  build.box(grey,[.32,.42,.008],[0,1.2,front+.004]);build.box(rubber,[.322,.004,.003],[0,1.41,front+.006])
  // 문의 창: 어두운 창틀 안에 차단기 줄(흰 몸체 + 검은 토글, 첫 번째는 빨간 주차단기)이 보이고 그 앞에 투명 덮개
  build.box(dark,[.24,.1,.004],[0,1.27,front+.010])
  for(let i=0;i<6;i++){const x=-.09+i*.036;build.box(white,[.03,.07,.006],[x,1.27,front+.015]);build.box(i===0?red:dark,[.011,.02,.008],[x,1.276,front+.021])}
  build.box(glass,[.22,.085,.003],[0,1.27,front+.028])
  build.box(dark,[.018,.07,.02],[.14,1.17,front+.016]);build.cyl(steel,.008,.008,[.14,1.11,front+.01],[Math.PI/2,0,0])
  warnPlate(root,build,dark,yellow,1.08,front+.008)
  for(const x of [-.08,0,.08]){build.cyl(dark,.014,.03,[x,.97,.1]);build.tube(rubber,[[x,.97,.1],[x,.9,.06],[x*1.5,.5,.04],[x*1.5,.05,.04]],.009)}
 }
 else{
  // 인터록 콘센트: 위 로터리 스위치를 꺼야 아래 빨간 산업용 플러그가 빠진다. 플러그 케이블은 설비 쪽 바닥으로
  post(build,dark,steel,1.12);build.box(steel,[.16,.04,.04],[0,1.02,.02])
  const front=housing(root,grey,[.16,.28,.13],[0,.98,.09])
  build.box(grey,[.15,.27,.006],[0,.98,front+.003])
  build.cyl(dark,.026,.015,[0,1.07,front+.008],[Math.PI/2,0,0]);build.box(red,[.07,.018,.02],[0,1.07,front+.02])
  build.box(dark,[.004,.012,.002],[-.04,1.1,front+.007]);build.box(dark,[.01,.01,.002],[.04,1.1,front+.007])
  // 콘센트는 앞·아래로 비스듬히(빗물·먼지 방지) 나와 있고, 같은 축으로 플러그가 꽂혀 있다
  const ax=[0,-Math.sin(.5),Math.cos(.5)],at=(d,y,z)=>[0,y+ax[1]*d,z+ax[2]*d]
  build.cyl(cee,.042,.05,at(.025,.88,front),[Math.PI/2+.5,0,0]);build.cyl(rubber,.043,.006,at(.05,.88,front),[Math.PI/2+.5,0,0])
  build.cyl(cee,.035,.075,at(.09,.88,front),[Math.PI/2+.5,0,0]);build.cyl(rubber,.02,.04,at(.14,.88,front),[Math.PI/2+.5,0,0])
  // 케이블: 플러그 꼬리 → 바닥 → 설비 단자함(cableTo)까지. 연결할 설비가 없으면 케이블을 만들지 않는다
  if(cableTo){const [cx,cy,cz]=cableTo
   build.tube(rubber,[at(.155,.88,front),[0,.72,front+.19],[0,.3,front+.28],[cx*.3,.02,front+.34],[cx*.8,.02,cz-.08],[cx,.03,cz-.02],[cx,cy,cz]],.012)
   build.box(materials.dark,[.09,.09,.05],[cx,cy,cz-.015])}
  warnPlate(root,build,dark,yellow,.97,front+.006)
 }
 build.finish();root.traverse(object=>{if(object.isMesh)object.castShadow=object.receiveShadow=true})
 return root
}
