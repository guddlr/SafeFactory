import { Group, Mesh, MeshStandardMaterial, CanvasTexture, SRGBColorSpace, PlaneGeometry, TorusGeometry, CylinderGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { surfaceMaps } from './visualMaterials.js'

// Photo inspection log: docs/hints-implementation.md. Original photographs are
// reference only, never distributed as textures. No copied product marks.
const mat=(name,color,metalness=0,roughness=.6)=>new MeshStandardMaterial({name,color,metalness,roughness})
const materials={steel:mat('hint_brushed_aluminium','#afb8bd',1,.34),chrome:mat('hint_shackle_chrome','#bbc3c8',1,.22),black:mat('hint_rubber_overmould','#252a2b',0,.88),red:mat('hint_lock_polymer','#b72d35',0,.52),yellow:mat('hint_detector_polymer','#e4b72e',0,.53),paper:mat('hint_paper','#e8e7db',0,.94)}
for(const [name,m] of Object.entries(materials)){Object.assign(m,surfaceMaps(['steel','chrome'].includes(name)?'metal':name==='black'?'rubber':name==='paper'?'cardboard':'plastic'));m.bumpScale=name==='paper'?.0001:.0003}
// 현장에서만 나타나는 소품이라 영상 중 미리 컴파일할 수 있게 재질 목록을 내보낸다 (ShaderWarmup)
export const hintMaterials=Object.values(materials)
function mesh(g,m,parent,p=[0,0,0]){const o=new Mesh(g,m);o.position.set(...p);o.castShadow=o.receiveShadow=true;parent.add(o);return o}
function box(parent,m,size,p,r=.004){return mesh(new RoundedBoxGeometry(...size,3,Math.min(r,Math.min(...size)/3)),m,parent,p)}
function pipe(parent,m,points,r){return mesh(new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p))),32,r,10,false),m,parent)}
function label(parent,lines,w,h,p,{dark=false,accent='#a93235',size=40}={}){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=Math.round(768*h/w)
  const c=canvas.getContext('2d');c.fillStyle=dark?'#1b2b31':'#ecece3';c.fillRect(0,0,canvas.width,canvas.height)
  // Paper fibres / lightly scuffed face, deterministic so captures are repeatable.
  for(let i=0;i<350;i++){c.fillStyle=dark?'#ffffff05':'#21322b09';c.fillRect((i*137)%768,(i*71)%canvas.height,12,1)}
  c.fillStyle=accent;c.fillRect(0,0,768,12);c.font=`600 ${size}px "Malgun Gothic",sans-serif`
  lines.forEach((s,i)=>{c.fillStyle=i===0?(dark?'#8bdec6':accent):(dark?'#d7e9e3':'#334541');c.fillText(s,32,58+i*(canvas.height-70)/Math.max(lines.length,1),700)})
  const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace
  const m=new MeshStandardMaterial({map:tex,roughness:dark?.35:.91,metalness:0,emissive:dark?'#294a43':'#000',emissiveIntensity:dark?.18:0})
  const o=mesh(new PlaneGeometry(w,h),m,parent,p);o.name='readable_face';return o
}
export function buildClipboard(lines=['작업 점검 기록','담당자 확인: 미완료','격리 / 방호 / 작업허가','현장 기록을 열어 확인']){
  const g=new Group();g.name='photo_reference_clipboard'
  box(g,materials.steel,[.245,.345,.018],[0,.18,0],.009)
  box(g,materials.black,[.235,.335,.004],[0,.18,-.011],.008)
  for(let i=0;i<4;i++)box(g,materials.paper,[.215,.294,.0008],[i*.0003,.171,.010+i*.0008],.0001)
  label(g,lines,.207,.282,[0,.17,.014],{size:38,accent:'#285e5b'})
  box(g,materials.chrome,[.158,.036,.009],[0,.333,.022],.007)
  for(const x of [-.058,.058]){
    const screw=mesh(new CylinderGeometry(.004,.004,.006,12),materials.chrome,g,[x,.33,.029]);screw.rotation.x=Math.PI/2
    box(g,materials.black,[.005,.001,.001],[x,.33,.033],.0001)
  }
  const spring=mesh(new CylinderGeometry(.006,.006,.092,16),materials.chrome,g,[0,.352,.019]);spring.rotation.z=Math.PI/2
  for(let i=0;i<8;i++){const ring=mesh(new TorusGeometry(.0065,.0008,4,12),materials.steel,g,[-.027+i*.007,.352,.019]);ring.rotation.y=Math.PI/2}
  // Fine brushed grain, matching the vertical aluminium grain in the photo.
  for(let i=0;i<20;i++)box(g,materials.chrome,[.00025,.30,.0003],[-.118+i*.012,.18,.0095],.00005)
  return g
}
export function buildSafetyLock(locked=false){
  const g=new Group();g.name='photo_reference_safety_lock'
  box(g,materials.red,[.039,.046,.021],[0,.024,0],.004)
  pipe(g,materials.chrome,[[-.013,.044,0],[-.013,.073,0],[-.009,.083,0],[0,.087,0],[.009,.083,0],[.013,.073,0],[.013,locked?.044:.059,0]],.003)
  label(g,['DANGER','LOCKED OUT','담당자 확인'],.029,.033,[0,.026,.0108],{size:64})
  for(const x of [-.018,.018])for(let i=0;i<7;i++)box(g,materials.red,[.002,.002,.017],[x,.01+i*.004,0],.0005)
  return g
}
export function buildDetector(verified=false){
  const g=new Group();g.name='photo_reference_detector'
  box(g,materials.black,[.083,.148,.043],[0,.077,0],.016)
  box(g,materials.yellow,[.079,.142,.039],[0,.078,.004],.014)
  box(g,materials.black,[.058,.110,.004],[0,.079,.025],.009)
  label(g,['대기 측정',verified?'기록 확인':'미측정','담당자 확인'],.048,.067,[0,.092,.0275],{dark:true,size:70})
  box(g,materials.black,[.022,.012,.005],[0,.034,.029],.004)
  for(let x=0;x<5;x++)for(let y=0;y<2;y++)box(g,materials.chrome,[.001,.001,.0003],[-.007+x*.0035,.032+y*.003,.032],.0001)
  for(const x of [-.039,.039])for(let j=0;j<7;j++)box(g,materials.black,[.004,.005,.022],[x,.059+j*.010,.005],.001)
  box(g,materials.chrome,[.042,.006,.018],[0,.149,0],.002)
  for(const x of [-.026,.026]){const screw=mesh(new CylinderGeometry(.002,.002,.003,8),materials.chrome,g,[x,.02,.025]);screw.rotation.x=Math.PI/2}
  return g
}
export function buildWorkPlatform(){
  const g=new Group();g.name='photo_reference_work_platform'
  // PD6200 photo: splayed FRP rails, riveted anti-slip treads, knee braces,
  // large platform, rear spreaders, yellow toe/guard rail, moulded shoes.
  for(const x of [-.31,.31]){
    for(const z of [-.45,.45]){
      pipe(g,materials.red,[[x*1.2,.04,z],[x,.8,z*.40],[x,1.75,z*.40]],.026)
      box(g,materials.yellow,[.10,.08,.11],[x*1.2,.045,z],.012)
      box(g,materials.black,[.11,.016,.12],[x*1.2,.009,z],.004)
    }
    pipe(g,materials.steel,[[x,.40,-.32],[x,.44,0],[x,.40,.32]],.012)
    for(let j=1;j<4;j++){
      const y=j*.2,z=.45-.27*y/.8
      for(const sign of [-1,1])pipe(g,materials.steel,[[x,y,z],[x*.7,y-.13,z+.07]],.006)
      const rivet=mesh(new CylinderGeometry(.008,.008,.009,10),materials.chrome,g,[x,y,z+.028]);rivet.rotation.x=Math.PI/2
    }
  }
  for(let j=1;j<4;j++){
    const y=j*.2,z=.45-.27*y/.8
    box(g,materials.steel,[.62,.025,.12],[0,y,z],.004)
    for(let k=0;k<7;k++)box(g,materials.chrome,[.60,.002,.002],[0,y+.014,z-.05+k*.016],.0003)
    box(g,materials.steel,[.62,.025,.025],[0,y,-z],.003)
  }
  box(g,materials.yellow,[.67,.055,.44],[0,.81,0],.006)
  for(let j=0;j<20;j++)box(g,materials.steel,[.63,.002,.004],[0,.839,-.19+j*.02],.0005)
  for(const x of [-.32,.32])box(g,materials.yellow,[.027,.07,.44],[x,.868,0],.004)
  pipe(g,materials.yellow,[[-.31,1.76,.18],[-.31,1.78,-.18],[.31,1.78,-.18],[.31,1.76,.18]],.035)
  box(g,materials.steel,[.58,.025,.025],[0,1.5,.18],.003)
  label(g,['작업발판','점검 후 사용'],.09,.16,[-.28,.65,.28],{size:72})
  return g
}
export function buildDamagedCable(repaired=false){
  const g=new Group();g.name='photo_reference_damaged_cable'
  pipe(g,materials.black,[[-.45,0,-.14],[-.48,.06,-.3],[-.4,.425,-.4]],.018)
  pipe(g,materials.black,[[.45,0,.16],[.56,.015,-.1],[.05,.015,-1.2],[.05,1.075,-1.4]],.018)
  if(repaired){pipe(g,materials.black,[[-.45,0,-.14],[-.08,.01,0],[.45,0,.16]],.018);return g}
  pipe(g,materials.black,[[-.45,0,-.14],[-.20,0,-.10],[-.07,.012,-.035]],.018)
  pipe(g,materials.black,[[.07,.014,.03],[.23,.008,.10],[.45,0,.16]],.018)
  const copper=mat('copper_strands','#ae7544',.86,.4)
  for(let i=0;i<14;i++){const a=i*Math.PI/7;pipe(g,copper,[[-.09,.009+Math.sin(a)*.01,-.04+Math.cos(a)*.008],[0,.015+Math.sin(a+.8)*.018,Math.cos(a)*.012],[.09,.011+Math.sin(a)*.009,.04+Math.cos(a)*.008]],.0012)}
  for(const side of [-1,1])for(let i=0;i<4;i++)pipe(g,materials.black,[[side*.09,.01,i*.004-.006],[side*.055,.025+i*.002,i*.006-.012]],.002)
  return g
}
export function buildSlingTag(verified=false){
  const g=new Group();g.name='photo_reference_sling_tag'
  const blue=mat('sling_woven_label','#1585a9',0,.91);Object.assign(blue,surfaceMaps('fabric'))
  box(g,blue,[.048,.15,.0015],[0,.075,0],.0003)
  label(g,['줄걸이 식별',verified?'정격 대조 완료':'정격 확인 필요','중량 / 걸이각도','점검 / 식별번호'],.044,.14,[0,.075,.001],{size:60,accent:'#22545b'})
  for(let i=0;i<10;i++)box(g,materials.paper,[.002,.001,.001],[-.020+i*.0045,.143,.002],.0001)
  return g
}
export function buildRecordStation(sc,done=false){
  const g=new Group();g.name=`hint_records_${sc.id}`
  // Support uses the established sign-stand construction; clipboard and meter
  // preserve real proportions rather than being enlarged into floating signs.
  box(g,materials.steel,[.43,.025,.35],[0,.016,0],.008)
  box(g,materials.chrome,[.026,1.02,.026],[0,.535,0],.003)
  box(g,materials.black,[.42,.025,.24],[0,1.035,0],.005)
  const clipboard=buildClipboard([`${sc.id.toUpperCase()} 현장 기록`,done?'담당자 확인 완료':'담당자 확인 대기','작업계획 / 점검표','선택하여 기록 열기'])
  clipboard.position.set(-.035,1.04,.015);clipboard.rotation.x=-.18;g.add(clipboard)
  if(['s13','s24'].includes(sc.id)){
    const detector=buildDetector(done);detector.position.set(.16,1.05,.05);g.add(detector)
  } // 자물쇠는 안전용품 보관함에서 집으므로 기록대 옆에는 두지 않는다
  return g
}
export function disposeHintObject(root){
  const materialsToFree=new Set(),textures=new Set()
  root.traverse(o=>{o.geometry?.dispose();if(o.material&&!Object.values(materials).includes(o.material)){materialsToFree.add(o.material);if(o.material.map?.isCanvasTexture)textures.add(o.material.map)}})
  textures.forEach(t=>t.dispose());materialsToFree.forEach(m=>m.dispose())
}
