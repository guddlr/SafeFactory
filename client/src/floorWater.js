import { DataTexture, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, RGBAFormat, Shape, ShapeGeometry } from 'three'

// Shallow spill: one irregular perimeter, a damp fringe, clear glossy water.
// No stacked cyan discs or thick volume over the factory floor.
export function refineFloorWater(model) {
  const puddle=model.getObjectByName('puddle');if(!puddle)return
  puddle.clear()
  const pixels=new Uint8Array(64*64*4)
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const i=(y*64+x)*4,v=128+Math.round(Math.sin(x*.29+y*.11)*5+Math.cos(y*.24-x*.07)*3)
    pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255
  }
  const bump=new DataTexture(pixels,64,64,RGBAFormat);bump.needsUpdate=true
  const water=new MeshPhysicalMaterial({name:'clear_water',color:'#c8d3cc',metalness:0,roughness:.055,transparent:true,opacity:.28,depthWrite:false,ior:1.333,clearcoat:1,clearcoatRoughness:.035,envMapIntensity:1.5,bumpMap:bump,bumpScale:.0003})
  const damp=new MeshStandardMaterial({name:'water_damp_edge',color:'#35473e',transparent:true,opacity:.13,roughness:.24,depthWrite:false})
  function outline(cx,cz,rx,rz,phase=0){
    const shape=new Shape()
    for(let i=0;i<=128;i++){
      const a=i/128*Math.PI*2,r=1+.075*Math.sin(a*3+phase)+.045*Math.cos(a*7-phase)+.023*Math.sin(a*11)
      const x=cx+Math.cos(a)*rx*r,z=cz+Math.sin(a)*rz*r
      if(i===0)shape.moveTo(x,-z);else shape.lineTo(x,-z)
    }
    return new ShapeGeometry(shape,64).rotateX(-Math.PI/2)
  }
  for(const [cx,cz,rx,rz,phase]of [[.04,.61,.55,.31,0],[-.49,.91,.026,.018,1],[.59,.51,.021,.037,2],[-.47,.34,.034,.021,3]]){
    const edge=new Mesh(outline(cx,cz,rx*1.025,rz*1.04,phase),damp);edge.position.y=.002;edge.name='damp_fringe';edge.renderOrder=2;puddle.add(edge)
    const surface=new Mesh(outline(cx,cz,rx,rz,phase),water);surface.position.y=.003;surface.name='water_surface';surface.renderOrder=3;puddle.add(surface)
  }
}
