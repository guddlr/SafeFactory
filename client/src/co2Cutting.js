export const CO2 = {center:[1.3,.79,1],radius:.085,start:1,finish:9.5,stop:10.5,retreat:11.1}
export function co2CutAt(t){
 const progress=Math.max(0,Math.min(1,(t-CO2.start)/(CO2.finish-CO2.start)))
 const angle=progress*Math.PI*2,x=CO2.radius*Math.cos(angle),y=CO2.radius*Math.sin(angle)
 return {progress,target:[CO2.center[0]+x,CO2.center[1]+y,CO2.center[2]+Math.sqrt(.3*.3-x*x)],on:t>=CO2.start && t<CO2.finish,reacting:t>=CO2.retreat}
}
