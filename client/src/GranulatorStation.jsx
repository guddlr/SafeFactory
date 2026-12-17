import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three'
import { detailBuilder } from './referenceProps.js'
import { granulatorAt } from './granulatorMotion.js'
import { addMachining } from './machining.js'

const material=(name,color,metalness=0,roughness=.55)=>new MeshStandardMaterial({name,color,metalness,roughness})
// Photo references: Rapid 200-series enclosure, Makita 9558NB tool, abraded rubber cord.
// Dimensions are adapted to this educational scene; no brand marks are copied.
export function createGranulatorStation() {
  const root=new Group(),b=detailBuilder(root,'granulator')
  const paint=material('powder_coat','#d6d8cf',.25,.48),dark=material('cast_housing','#252c2e',.45,.52)
  const steel=material('machined_steel','#a5adae',.8,.32),rubber=material('cord_rubber','#171a19',0,.86)
  const yellow=material('warning','#e7b72b'),red=material('stop','#ac2823'),green=material('run','#388652')
  const copper=material('copper_strands','#be7544',.8,.34),blue=material('PP_board','#5c8998',0,.65)
  // Separate frame, inspection door, latches, enclosed motor and collection drawer.
  for(const x of [-.42,.42])for(const z of [-.40,.40]){
    b.box(dark,[.065,.55,.065],[x,.35,z]);b.cyl(rubber,.065,.055,[x,.08,z],[Math.PI/2,0,0]);b.cyl(steel,.025,.06,[x,.08,z],[Math.PI/2,0,0])
  }
  b.box(dark,[.96,.08,.98],[0,.18,0]);b.box(dark,[.90,.52,.84],[0,.70,0])
  b.box(paint,[.62,.23,.38],[0,.33,.31]);b.box(dark,[.18,.025,.03],[0,.40,.515])
  b.box(paint,[.74,.40,.018],[0,.73,.431])
  for(const x of [-.32,.32]){b.box(steel,[.025,.11,.022],[x,.81,.45]);b.cyl(dark,.018,.02,[x,.85,.469],[Math.PI/2,0,0])}
  b.cyl(dark,.17,.48,[-.61,.55,0],[Math.PI/2,0,0])
  for(let i=0;i<12;i++)b.cyl(steel,.174,.008,[-.61,.55,-.21+i*.037],[Math.PI/2,0,0])
  b.cyl(dark,.185,.06,[-.61,.55,.27],[Math.PI/2,0,0])
  for(let i=0;i<9;i++)b.box(rubber,[.018,.21,.004],[-.72+i*.028,.55,.302])
  // Hollow hopper. Front opening remains visibly dark behind the rubber curtains.
  b.box(paint,[.84,.52,.025],[0,1.20,-.37])
  for(const x of [-.41,.41])b.box(paint,[.025,.52,.92],[x,1.20,.08])
  b.box(paint,[.84,.025,.92],[0,1.465,.08])
  b.box(dark,[.79,.025,.88],[0,.965,.08])
  b.box(paint,[.84,.20,.025],[0,1.03,.55])
  b.box(steel,[.80,.022,.27],[0,1.20,.51])
  for(let i=0;i<7;i++)b.box(rubber,[.105,.20,.009],[-.33+i*.11,1.34,.41])
  // Control box and exposed housing lip touched at 11.2 seconds.
  b.box(dark,[.19,.22,.18],[.51,1.04,.45]);b.box(steel,[.19,.018,.18],[.51,1.16,.45])
  b.cyl(yellow,.038,.015,[.55,1.182,.47]);b.cyl(red,.025,.027,[.55,1.201,.47])
  b.cyl(green,.016,.012,[.47,1.183,.43])
  b.tube(steel,[[.41,1.14,.55],[.41,1.20,.78],[.25,1.20,.78],[.25,1.14,.55]],.013)
  for(const x of [-.39,.39])for(const y of [1.02,1.43])b.cyl(steel,.009,.006,[x,y,.567],[Math.PI/2,0,0])
  b.box(yellow,[.11,.075,.003],[-.25,1.06,.565]);b.box(dark,[.006,.038,.004],[-.25,1.065,.568])
  b.box(steel,[.23,.11,.003],[.08,.75,.445])
  for(let i=0;i<5;i++)b.box(dark,[.17-(i%2)*.06,.004,.002],[.08,.78-i*.014,.448])
  // Cable reel, sockets, curved floor slack, separated jacket ends and copper strands.
  for(const z of [-.17,.07])b.cyl(red,.21,.018,[-1.18,.25,z],[Math.PI/2,0,0])
  for(let i=0;i<13;i++)b.add(rubber,new TorusGeometry(.16,.009,6,36).translate(-1.18,.25,-.16+i*.018))
  b.tube(steel,[[-1.39,.02,.12],[-1.39,.47,-.07],[-1.36,.52,-.07],[-1,.52,-.07],[-.97,.47,-.07],[-.97,.02,.12]],.014)
  b.tube(rubber,[[-1.3,.52,-.07],[-1.05,.52,-.07]],.022)
  for(const x of [-1.26,-1.10]){
    b.cyl(rubber,.043,.012,[x,.25,.09],[Math.PI/2,0,0])
    for(const dx of [-.012,.012])b.cyl(dark,.006,.014,[x+dx,.25,.101],[Math.PI/2,0,0])
  }
  b.box(rubber,[.05,.07,.065],[-1.1,.25,.13])
  b.tube(rubber,[[-1.1,.25,.16],[-1.08,.06,.30],[-.98,.018,.65],[-.73,.018,.81],[-.52,.018,.77]],.011)
  b.tube(rubber,[[-.36,.018,.74],[-.10,.018,.71],[.52,.018,.77],[.77,.025,.45],[.67,.35,.16],[.47,.57,.16]],.011)
  for(let i=0;i<9;i++)b.tube(copper,[[-.54,.02+(i%3)*.003,.77+i*.001],[-.45,.025+Math.sin(i)*.008,.755+i*.002],[-.35,.02,.74+i*.001]],.0012)
  for(const x of [-.54,-.35])for(let i=0;i<3;i++)b.tube(rubber,[[x,.02,.75],[x+(i-1)*.014,.028,.765],[x+(i-1)*.018,.021,.78]],.002)
  // Fixed maintenance table, with a distinct corded angle grinder.
  for(const x of [1.03,1.64])for(const z of [-.19,.23])b.box(dark,[.035,.79,.035],[x,.395,z])
  b.box(steel,[.76,.035,.56],[1.34,.81,.02])
  const tool=new Group();tool.name='reference_angle_grinder';tool.position.set(1.32,.88,.02);tool.rotation.y=.45;root.add(tool)
  const g=detailBuilder(tool,'angle_grinder'),teal=material('tool_teal','#21656b',.1,.43),abrasive=material('abrasive_disc','#494846',.1,.95)
  g.cyl(teal,.037,.16,[0,0,0],[Math.PI/2,0,0]);g.cyl(rubber,.032,.10,[0,0,.125],[Math.PI/2,0,0])
  g.box(steel,[.077,.055,.075],[0,-.005,-.105]);g.cyl(steel,.028,.035,[0,-.04,-.11])
  g.cyl(abrasive,.063,.006,[0,-.065,-.11]);g.cyl(steel,.018,.009,[0,-.07,-.11])
  g.add(dark,new CylinderGeometry(.067,.067,.018,40,1,true,0,Math.PI).translate(0,-.052,-.11))
  g.cyl(rubber,.017,.13,[-.095,0,-.09],[0,0,Math.PI/2]);g.cyl(dark,.025,.008,[-.16,0,-.09],[0,0,Math.PI/2])
  for(let i=0;i<6;i++){g.box(rubber,[.005,.002,.032],[-.022+i*.008,.036,.025]);g.cyl(dark,.018,.004,[-.04-i*.019,0,-.09],[0,0,Math.PI/2])}
  g.box(dark,[.022,.008,.029],[0,.037,-.02]);g.box(steel,[.022,.03,.001],[.034,0,.04])
  g.tube(rubber,[[0,0,.17],[.02,-.02,.26],[.15,-.05,.29],[.30,-.06,.13],[.24,-.06,-.10]],.006);g.finish()
  // Board staging tray to the worker's left; visible corrugated stock edges.
  b.box(dark,[.50,.025,.52],[-.83,.94,.88])
  for(const x of [-1.03,-.63])b.box(dark,[.025,.94,.025],[x,.47,.88])
  for(let i=0;i<4;i++)b.box(blue,[.46,.018,.48],[-.83,.963+i*.024,.88])
  b.finish()
  const board=new Group();board.name='feeding_PP_board';const p=detailBuilder(board,'PP_sheet')
  p.box(blue,[.44,.022,.48],[0,0,0]);for(let i=0;i<32;i++)p.box(dark,[.008,.009,.002],[-.208+i*.013,.001,.241]);p.finish();root.add(board)
  const chips=new Group();chips.name='granulate_stream';root.add(chips)
  for(let i=0;i<22;i++){const m=new Mesh(new BoxGeometry(.012,.009,.015),blue);chips.add(m)}
  root.userData={board,chips};return addMachining(root,'portable_tool')
}
export default function GranulatorStation({clock}) {
  const model=useMemo(createGranulatorStation,[])
  useFrame(()=>{
    const t=clock(),s=granulatorAt(t),{board,chips}=model.userData
    board.position.set(...s.board);board.scale.z=s.depthScale;board.visible=s.visible
    chips.visible=s.running&&t>4&&t<9
    chips.children.forEach((c,i)=>{const p=(t*1.7+i*.137)%1;c.position.set(Math.sin(i*2.3)*.18,.51-p*.12,.37+Math.cos(i)*.035);c.rotation.set(t*3+i,i,t*2)})
  })
  return <primitive object={model}/>
}
