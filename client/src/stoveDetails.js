import {BufferGeometry,Float32BufferAttribute,CylinderGeometry,RingGeometry,TorusGeometry,Vector3,Euler,MeshStandardMaterial,DoubleSide,Group,Mesh,CatmullRomCurve3,TubeGeometry} from 'three'
export const STOVE_INLET=[0,.74,0]
export function detailElectricHeater(builder,materials){
 const {white,steel,dark,rubber}=materials
 for(const xpos of [-.23,.23]){
  builder.box(dark,[.06,.035,.34],[xpos,.10,.08])
  for(const zpos of [-.07,.23]){
   builder.box(steel,[.04,.055,.025],[xpos,.072,zpos])
   builder.cyl(rubber,.043,.035,[xpos,.043,zpos],[0,0,Math.PI/2])
   builder.cyl(steel,.014,.037,[xpos,.043,zpos],[0,0,Math.PI/2])
  }
 }
 for(const height of [.20,.65])builder.cyl(white,.027,.60,[-.015,height,.08],[0,0,Math.PI/2])
 for(let index=0;index<10;index++){
  const xpos=-.29+index*.053
  builder.box(white,[.018,.51,.22],[xpos,.43,.08])
  for(const zpos of [-.027,.187])builder.box(white,[.026,.48,.012],[xpos,.43,zpos])
  builder.box(white,[.032,.035,.19],[xpos,.675,.08])
 }
 builder.box(white,[.13,.54,.22],[.29,.42,.08]);builder.box(dark,[.11,.28,.014],[.29,.53,.199])
 for(const height of [.48,.59]){
  builder.cyl(steel,.031,.016,[.29,height,.215],[Math.PI/2,0,0])
  builder.cyl(dark,.025,.024,[.29,height,.229],[Math.PI/2,0,0])
  builder.box(white,[.003,.015,.002],[.29,height+.011,.242])
 }
 builder.cyl(materials.red,.006,.005,[.29,.41,.210],[Math.PI/2,0,0])
 for(const xpos of [.245,.335])builder.box(dark,[.02,.075,.03],[xpos,.72,.08])
 builder.box(dark,[.11,.02,.03],[.29,.756,.08])
 for(let index=0;index<6;index++)builder.box(dark,[.075,.006,.002],[.29,.22+index*.018,.192])
 builder.add(rubber,electricHeaterCord())
 builder.box(white,[.12,.14,.07],[1.85,.60,-.4875])
 builder.box(dark,[.06,.05,.04],[1.77,.60,-.4875])
}
export function electricHeaterCord(){
 const curve=new CatmullRomCurve3([[.34,.19,.08],[.47,.045,.0],[.85,.019,-.35],[1.45,.019,-.43],[1.67,.09,-.43],[1.74,.60,-.4875]].map(point=>new Vector3(...point)),false,'centripetal')
 const sample=curve.getPoint.bind(curve)
 curve.getPoint=(progress,target)=>{const point=sample(progress,target);point.y=Math.max(.018,point.y);return point}
 return new TubeGeometry(curve,64,.007,8,false)
}
export function setStoveHeaterState(model,replaced){
 const parts=model.userData.parts
 if(parts.stove_heater)parts.stove_heater.visible=!replaced
 if(parts.safe_heater)parts.safe_heater.visible=!!replaced
}
export function detailStove(builder,materials){
 const {dark,steel,rubber}=materials
 builder.add(dark,new CylinderGeometry(.30,.30,.66,48,1,true).translate(0,.49,0))
 builder.cyl(dark,.35,.035,[0,.115,0])
 for(const xpos of [-.22,.22])for(const zpos of [-.20,.20])builder.box(dark,[.07,.10,.07],[xpos,.055,zpos])
 for(const height of [.18,.78])builder.add(steel,new TorusGeometry(.302,.008,8,48).rotateX(Math.PI/2).translate(0,height,0))
 builder.add(dark,new RingGeometry(.15,.34,48).rotateX(-Math.PI/2).translate(0,.835,0))
 builder.add(steel,new TorusGeometry(.151,.012,8,48).rotateX(Math.PI/2).translate(0,.837,0))
 builder.add(dark,new CylinderGeometry(.145,.13,.18,32,1,true).translate(0,.75,0))
 const lining=new MeshStandardMaterial({name:'stove_inner_lining',color:'#34312c',roughness:1,side:DoubleSide})
 const ash=new MeshStandardMaterial({name:'stove_ash_bed',color:'#575148',roughness:1})
 builder.add(lining,new CylinderGeometry(.282,.27,.60,48,1,true).translate(0,.49,0))
 builder.add(lining,new CylinderGeometry(.285,.285,.035,48).translate(0,.185,0))
 builder.add(ash,new CylinderGeometry(.265,.265,.015,48).translate(0,.212,0))
 for(let index=-4;index<=4;index++){
  const xpos=index*.05,length=2*Math.sqrt(.25*.25-xpos*xpos)
  builder.box(dark,[.018,.025,length],[xpos,.242,0])
 }
 for(const zpos of [-.07,.07])builder.box(steel,[.05,.035,.025],[.175,.825,zpos])
 builder.cyl(steel,.014,.18,[.175,.85,0],[Math.PI/2,0,0])
 builder.box(dark,[.25,.28,.035],[0,.48,.29]);builder.box(rubber,[.18,.19,.008],[0,.49,.313])
 for(const xpos of [-.10,.10]){
  builder.box(steel,[.012,.25,.012],[xpos,.48,.316])
  for(const height of [.38,.57])builder.cyl(steel,.013,.035,[xpos,height,.33])
 }
 builder.box(steel,[.07,.018,.025],[.11,.48,.35])
 for(let index=0;index<6;index++)builder.box(rubber,[.021,.055,.008],[-.075+index*.03,.245,.289])
 builder.cyl(dark,.08,2.5,[-.12,2.1,-.08])
 for(const height of [1.1,1.8,2.5,3.2])builder.cyl(steel,.083,.018,[-.12,height,-.08])
}
export function createStoveLid(materials){
 const hinge=new Group();hinge.name='stove_lid_hinge';hinge.position.set(.175,.85,0);hinge.rotation.z=-1.35
 const lid=new Mesh(new CylinderGeometry(.175,.175,.018,48),materials.dark);lid.name='stove_lid';lid.position.x=-.175;hinge.add(lid)
 for(const zpos of [-.055,.055]){
  const post=new Mesh(new CylinderGeometry(.010,.010,.06,12),materials.steel);post.name='stove_handle_mount';post.position.set(-.22,.039,zpos);hinge.add(post)
 }
 const handle=new Mesh(new CylinderGeometry(.013,.013,.14,16),materials.steel);handle.name='stove_lid_handle';handle.rotation.x=Math.PI/2;handle.position.set(-.22,.074,0);hinge.add(handle)
 hinge.traverse(object=>{if(object.isMesh)object.castShadow=object.receiveShadow=true})
 return hinge
}
export function stovePourPoint(state,progress){
 const mouth=new Vector3(.055,.16,0).applyEuler(new Euler(...state.toolRotation)).add(new Vector3(...state.tool))
 return new Vector3(mouth.x*(1-progress),mouth.y+(STOVE_INLET[1]-mouth.y)*progress*progress,mouth.z*(1-progress))
}
export function createStoveStream(){
 const geometry=new BufferGeometry(),indices=[]
 geometry.setAttribute('position',new Float32BufferAttribute(new Float32Array(25*8*3),3))
 for(let row=0;row<24;row++)for(let side=0;side<8;side++){
  const first=row*8+side,next=row*8+(side+1)%8
  indices.push(first,next,first+8,next,next+8,first+8)
 }
 geometry.setIndex(indices);return geometry
}
export function updateStoveStream(geometry,state,time){
 const positions=geometry.attributes.position
 for(let row=0;row<=24;row++){
  const progress=row/24,point=stovePourPoint(state,progress),radius=.0065*(1-.25*progress)*(1+.12*Math.sin(time*25-progress*35))
  for(let side=0;side<8;side++){
   const angle=side*Math.PI/4;positions.setXYZ(row*8+side,point.x+Math.cos(angle)*radius,point.y,point.z+Math.sin(angle)*radius)
  }
 }
 positions.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere()
}
