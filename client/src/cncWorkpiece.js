import { Group, Mesh, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, Shape, Path, TorusGeometry } from 'three'
const roughSteel=new MeshStandardMaterial({name:'cnc_uncut_stock',color:'#565f68',metalness:.7,roughness:.68})
const machined=new MeshStandardMaterial({name:'cnc_machined_flange',color:'#d0d9dd',metalness:.88,roughness:.24})
export function createCncPart(finished=false){
  const root=new Group();root.name=finished?'cnc_finished_flange':'cnc_round_blank'
  if(!finished){const blank=new Mesh(new CylinderGeometry(.085,.085,.12,32),roughSteel);root.add(blank);return root}
  const shape=new Shape();shape.absarc(0,0,.08,0,Math.PI*2,false)
  for(const [x,y,r] of [[0,0,.025],...Array.from({length:4},(_,i)=>[Math.cos(i*Math.PI/2)*.057,Math.sin(i*Math.PI/2)*.057,.006])]){
    const hole=new Path();hole.absarc(x,y,r,0,Math.PI*2,true);shape.holes.push(hole)
  }
  root.add(new Mesh(new ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelSize:.001,bevelThickness:.001,bevelSegments:1,curveSegments:16}).rotateX(-Math.PI/2).translate(0,-.0225,0),machined))
  for(const r of [.03,.036,.043]){const ring=new Mesh(new TorusGeometry(r,.00035,3,48).rotateX(Math.PI/2),roughSteel);ring.position.y=.024;root.add(ring)}
  return root
}
