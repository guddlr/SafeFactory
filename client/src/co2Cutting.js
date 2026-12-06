export const CO2 = {center:[1.3,.79,1],radius:.085,start:1,finish:9.5,stop:10.5,retreat:11.1}
export const CO2_GRIP={direction:[0,-.65,-.76],connector:[-.1,.98,1.37],thumbGrip:true,twoHandGrip:true,lookAtSeam:true,lean:.8}
export function co2WorkAt(time){
 const phase=((time%14)+14)%14
 const state=co2CutAt(Math.min(phase,CO2.finish))
 if(phase>=CO2.finish){
  const lift=Math.sin(Math.PI*(phase-CO2.finish)/(14-CO2.finish))*.08
  state.target[2]+=lift
 }
 return {...state,reacting:false}
}
export function co2CutAt(t){
 const progress=Math.max(0,Math.min(1,(t-CO2.start)/(CO2.finish-CO2.start)))
 const angle=progress*Math.PI*2,x=CO2.radius*Math.cos(angle),y=CO2.radius*Math.sin(angle)
 return {progress,target:[CO2.center[0]+x,CO2.center[1]+y,CO2.center[2]+Math.sqrt(.3*.3-x*x)],on:t>=CO2.start && t<CO2.finish,reacting:t>=CO2.retreat}
}
