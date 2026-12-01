import {CanvasTexture,DoubleSide,Group,Mesh,MeshStandardMaterial,PlaneGeometry,SRGBColorSpace,Texture,TorusGeometry} from 'three'
import {detailBuilder} from './referenceProps.js'
const mat=(name,color,metalness=0,roughness=.6)=>new MeshStandardMaterial({name,color,metalness,roughness})
const aluminium=mat('site_brushed_aluminium','#aeb8bc',.85,.29),dark=mat('site_frame_gasket','#30383b'),white=mat('site_backboard','#e6e9e5'),green=mat('site_board_header','#176447')
const clear=new MeshStandardMaterial({name:'document_acrylic',color:'#cfe4e8',transparent:true,opacity:.085,depthWrite:false,roughness:.18})
function printTexture(draw,w=1024,h=768){
  if(typeof document==='undefined')return new Texture()
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h)
  const t=new CanvasTexture(canvas);t.colorSpace=SRGBColorSpace;t.anisotropy=4;return t
}
function printPanel(root,name,w,h,x,y,z,texture){const m=new Mesh(new PlaneGeometry(w,h),new MeshStandardMaterial({name,map:texture,roughness:.86}));m.name=name;m.position.set(x,y,z);root.add(m)}
export function safetyBoard(model){
  const root=model.getObjectByName('body');root.clear();const b=detailBuilder(root,'safety_board_reference')
  b.box(white,[1.85,1.20,.025],[0,1.6,.022])
  for(const x of [-.934,.934]){
    b.box(aluminium,[.032,1.25,.046],[x,1.6,.025]);b.box(dark,[.004,1.19,.002],[x-Math.sign(x)*.018,1.6,.05])
    for(const dx of [-.008,.008])b.box(aluminium,[.002,1.19,.004],[x+dx,1.6,.05])
  }
  for(const y of [.991,2.209]){b.box(aluminium,[1.9,.032,.046],[0,y,.025]);b.box(dark,[1.83,.004,.002],[0,y+(y<1.6?.018:-.018),.05])}
  for(const x of [-.924,.924])for(const y of [1.003,2.197]){b.cyl(aluminium,.014,.012,[x,y,.045],[Math.PI/2,0,0]);b.box(dark,[.012,.002,.001],[x,y,.052])}
  b.box(green,[1.79,.205,.007],[0,2.075,.041])
  const header=printTexture((c,w,h)=>{c.fillStyle='#176447';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='bold 96px "Malgun Gothic",sans-serif';c.fillText('안전보건 게시판',w/2,h/2)},1536,180)
  printPanel(root,'board_title',1.70,.18,0,2.075,.046,header)
  const titles=['작업안전수칙','보호구 착용','위험성평가','물질안전보건자료','비상대응 안내','안전점검표']
  const lines=[['작업 전 설비 상태 확인','가드와 안전장치 확인','작업 종료 후 정리정돈'],['작업에 맞는 보호구 착용','안전모 · 보안경 · 안전화','착용 상태와 손상 여부 확인'],['작업별 위험요인 확인','개선조치 및 담당 확인','작업 전 공유사항 점검'],['취급 물질 정보 확인','보관 및 취급 주의사항','관련 자료 비치 위치 확인'],['비상 정지 및 대피','대피 통로와 출입구 확인','현장 비상연락망 확인'],['설비 상태  □ 양호 □ 점검','보행 통로  □ 양호 □ 점검','정리정돈  □ 양호 □ 점검']]
  titles.forEach((title,i)=>{
    const x=(i%3-1)*.59,y=i<3?1.713:1.267
    b.box(dark,[.535,.395,.003],[x+.002,y-.003,.040])
    b.box(white,[.525,.385,.003],[x,y,.044])
    const texture=printTexture((c,w,h)=>{
      c.fillStyle='#fffef7';c.fillRect(0,0,w,h);c.fillStyle='#195f49';c.fillRect(28,24,w-56,130)
      c.fillStyle='white';c.font='bold 62px "Malgun Gothic",sans-serif';c.textAlign='center';c.fillText(title,w/2,112)
      c.textAlign='left';c.fillStyle='#313e42';c.font='36px "Malgun Gothic",sans-serif'
      lines[i].forEach((line,j)=>{c.fillText((j+1)+'. '+line,45,225+j*114);c.strokeStyle='#cbd4cf';c.beginPath();c.moveTo(42,265+j*114);c.lineTo(w-42,265+j*114);c.stroke()})
      c.font='28px "Malgun Gothic",sans-serif';c.fillStyle='#68766e';c.fillText('현장 게시용 · 작업 전 확인',45,h-52)
    })
    printPanel(root,'board_document_'+i,.493,.357,x,y,.047,texture)
    // Open-top U pockets, transparent front and folded retaining lip.
    b.box(clear,[.53,.38,.002],[x,y,.057])
    for(const dx of [-.265,.265])b.box(clear,[.004,.38,.013],[x+dx,y,.051])
    b.box(clear,[.53,.008,.014],[x,y-.19,.051])
    for(const dx of [-.247,.247]){b.cyl(aluminium,.004,.003,[x+dx,y-.173,.060],[Math.PI/2,0,0])}
  });b.finish()
}
export function weldingScreen(model){
  const root=model.getObjectByName('body');root.clear();const b=detailBuilder(root,'weld_screen_reference')
  const frame=mat('screen_powder_coat','#77858b',.5,.43),rubber=mat('screen_castor_rubber','#252a2c',0,.85)
  for(const x of [-1,1]){
    b.cyl(frame,.020,1.78,[x,1.0,0]);b.cyl(frame,.021,.55,[x,.105,0],[Math.PI/2,0,0])
    b.cyl(aluminium,.025,.10,[x,.18,0]);b.box(dark,[.009,.02,.008],[x,.20,.026])
    for(const z of [-.25,.25]){b.box(aluminium,[.055,.013,.066],[x,.084,z]);b.cyl(aluminium,.012,.032,[x,.065,z]);b.cyl(rubber,.035,.025,[x,.035,z],[0,0,Math.PI/2]);b.cyl(aluminium,.012,.029,[x,.035,z],[0,0,Math.PI/2]);b.box(dark,[.045,.008,.025],[x,.075,z+.025])}
  }
  b.cyl(frame,.020,2.04,[0,1.90,0],[0,0,Math.PI/2])
  const pvc=new MeshStandardMaterial({name:'welding_pvc_amber',color:'#ba521d',transparent:true,opacity:.74,depthWrite:false,side:DoubleSide,roughness:.38,metalness:0})
  const seam=mat('welding_pvc_reinforced_hem','#8b3919',0,.52)
  const fold=(x,y)=>.017*Math.sin((x+.96)*Math.PI*10)*(.45+.55*(1.82-y)/1.62)
  const geometry=new PlaneGeometry(1.92,1.62,96,18),positions=geometry.attributes.position
  for(let i=0;i<positions.count;i++){const x=positions.getX(i),y=positions.getY(i)+1.01;positions.setXYZ(i,x,y-.005*(1+Math.cos(x*Math.PI*10)),fold(x,y))}geometry.computeVertexNormals()
  const curtain=new Mesh(geometry,pvc);curtain.name='welding_pvc_curtain';curtain.castShadow=false;curtain.receiveShadow=true;root.add(curtain)
  for(const y of [.21,1.81])b.tube(seam,Array.from({length:49},(_,i)=>{const x=-.96+i*.04;return[x,y,fold(x,y)]}),.007)
  for(const x of [-.958,.958])b.tube(seam,Array.from({length:17},(_,i)=>{const y=.21+i*.1;return[x,y,fold(x,y)]}),.007)
  for(let i=0;i<12;i++){
    const x=-.91+i*1.82/11,z=fold(x,1.80)
    b.add(aluminium,new TorusGeometry(.010,.003,6,12).translate(x,1.797,z+.003))
    b.tube(dark,[[x,1.80,z],[x,1.84,.028],[x,1.92,.025],[x,1.925,-.025],[x,1.84,-.028],[x,1.80,z]],.003)
  }
  b.finish()
}
