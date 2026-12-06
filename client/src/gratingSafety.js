import {Group,Mesh,MeshStandardMaterial,Shape,Path,ExtrudeGeometry,TorusGeometry,CylinderGeometry,Vector3} from 'three'
import {detailBuilder} from './referenceProps.js'
import {GRATING_ANCHOR} from './gratingLayout.js'

export const GRATING_DECK={width:1.28,length:2.9,top:2.205}
const steel=new MeshStandardMaterial({name:'temporary_galvanized',color:'#a5afb5',metalness:.78,roughness:.43})
const dark=new MeshStandardMaterial({name:'fall_arrest_housing',color:'#303b43',metalness:.35,roughness:.6})
const yellow=new MeshStandardMaterial({name:'fall_arrest_trim',color:'#cfab2a',roughness:.65})

export function createGratingDeck(){
 const root=new Group();root.name='temporary_grating_platform';root.userData.noCollide=true
 const build=detailBuilder(root,'temporary_platform')
 for(const center of [-.48,-.16,.16,.48]){
  const plate=new Shape();plate.moveTo(-.155,-1.4);plate.lineTo(.155,-1.4);plate.lineTo(.155,1.4);plate.lineTo(-.155,1.4);plate.closePath()
  for(const xpos of [-.095,0,.095])for(let row=0;row<28;row++){
   const hole=new Path();hole.absarc(xpos,-1.35+row*.1,.013,0,Math.PI*2,true);plate.holes.push(hole)
  }
  build.add(steel,new ExtrudeGeometry(plate,{depth:.005,bevelEnabled:false,curveSegments:5}).rotateX(-Math.PI/2).translate(center,2.2,0))
  for(const side of [-1,1])build.box(steel,[.012,.065,2.8],[center+side*.151,2.1675,0])
  for(const zpos of [-1.4,1.4]){
   build.box(steel,[.31,.065,.018],[center,2.1675,zpos])
   for(const side of [-1,1]){
    build.box(steel,[.035,.018,.15],[center+side*.105,2.135,zpos])
    build.box(steel,[.035,.075,.018],[center+side*.105,2.106,zpos+Math.sign(zpos)*.065])
    build.cyl(steel,.014,.012,[center+side*.105,2.216,zpos-.04*Math.sign(zpos)])
   }
  }
 }
 for(const zpos of [-1.35,1.35]){
  build.box(dark,[1.55,.07,.08],[0,2.1,zpos])
  for(const xpos of [-.72,.72]){
   build.box(steel,[.10,.018,.16],[xpos,2.145,zpos])
   build.cyl(steel,.016,.025,[xpos,2.165,zpos])
  }
 }
 build.finish();return root
}

export function createGratingLifeline(){
 const root=new Group();root.name='grating_fall_arrest';root.userData.noCollide=true
 const build=detailBuilder(root,'retractable_fall_arrester')
 const [xpos,ypos,zpos]=GRATING_ANCHOR
 build.add(steel,new TorusGeometry(.034,.007,8,20).scale(.7,1.5,1).translate(xpos,ypos-.04,zpos))
 build.box(dark,[.14,.18,.085],[xpos,ypos-.17,zpos])
 build.box(yellow,[.09,.11,.008],[xpos,ypos-.17,zpos+.046])
 build.cyl(steel,.018,.025,[xpos,ypos-.27,zpos]);build.finish()
 const cable=new Group();cable.name='grating_safety_cable';root.add(cable)
 const geometry=new CylinderGeometry(.005,.005,1,8)
 for(let index=0;index<12;index++)cable.add(new Mesh(geometry,steel))
 const hook=new Mesh(new TorusGeometry(.025,.006,8,20),steel);hook.name='grating_dorsal_connector';hook.scale.y=1.5;root.add(hook)
 return root
}

export function updateGratingLifeline(root,ring){
 root.visible=!!ring;if(!ring)return
 const end=root.worldToLocal(ring.getWorldPosition(new Vector3()))
 const start=new Vector3(...GRATING_ANCHOR).add(new Vector3(0,-.28,0)),axis=new Vector3(0,1,0)
 const point=blend=>start.clone().lerp(end,blend).add(new Vector3(0,-.035*Math.sin(Math.PI*blend),0))
 root.getObjectByName('grating_safety_cable').children.forEach((segment,index)=>{
  const first=point(index/12),last=point((index+1)/12),delta=last.clone().sub(first)
  segment.position.copy(first.add(last).multiplyScalar(.5));segment.scale.y=delta.length();segment.quaternion.setFromUnitVectors(axis,delta.normalize())
 })
 root.getObjectByName('grating_dorsal_connector').position.copy(end)
}
