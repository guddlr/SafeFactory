export const PIPELINE_DECK=1.2
export const PIPELINE_STAIR={x:-1.2,half:.33,front:2.71,back:1.8,steps:4,rise:.29,tread:.25}
export const PIPELINE_COLLIDERS=[]
const box=(size,center)=>PIPELINE_COLLIDERS.push({min:center.map((value,index)=>value-size[index]/2),max:center.map((value,index)=>value+size[index]/2)})
for(const [xpos,zpos,width,depth]of [[-1.2,.2,1,3.2],[1.2,.2,1,3.2],[0,-1.1,1.4,.6],[0,1.45,1.4,.7]]){
  box([width,.08,depth],[xpos,1.16,zpos])
  PIPELINE_COLLIDERS.at(-1).stepHeight=.45
}
for(const xpos of [-1.65,1.65]){
  for(const zpos of [-1.3,1.7])box([.12,1.2,.12],[xpos,.6,zpos])
  box([.055,1.1,3.05],[xpos,1.73,.2])
}
for(const xpos of [-.88,.88]){
  box([.36,.36,3.2],[xpos,1.02,.2])
  PIPELINE_COLLIDERS.at(-1).stepHeight=.45
}
box([.25,2.45,.25],[-1.4,1.225,-.8])
box([.7,.25,.9],[-1.15,2.45,-.45])
box([.50,.30,.9],[-1.4,1.7,.6])

export function pipelineClimb(hazard,nodes={}){
  const angle=(hazard.yaw??0)*Math.PI/180,cosine=Math.cos(angle),sine=Math.sin(angle),base=hazard.pos[1]
  const floorAt=(worldX,worldZ,feet=0)=>{
    const offsetX=worldX-hazard.pos[0],offsetZ=worldZ-hazard.pos[2]
    const localX=offsetX*cosine-offsetZ*sine,localZ=offsetX*sine+offsetZ*cosine
    if(Math.abs(localX-PIPELINE_STAIR.x)<=PIPELINE_STAIR.half&&localZ>1.8&&localZ<=PIPELINE_STAIR.front){
      const step=Math.min(4,1+Math.floor((PIPELINE_STAIR.front-localZ)/PIPELINE_STAIR.tread))
      return base+step*PIPELINE_STAIR.rise+.0125
    }
    if(feet<base+.85)return 0
    const outer=Math.abs(localX)<=1.7&&localZ>=-1.4&&localZ<=1.8
    const opening=Math.abs(localX)<.7&&localZ>-.8&&localZ<1.1
    return outer&&(!opening||nodes.cover)?base+PIPELINE_DECK:0
  }
  return {kind:'embedded',floorAt}
}
