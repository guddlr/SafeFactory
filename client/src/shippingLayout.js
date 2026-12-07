export const SHIPPING_SAFE_STAND=[-2.05,0,3]
export const SHIPPING_FENCE_X=-.38
export function shippingActionPoint(action){
 if(action==='tag')return [-.98,.045,1.7]
 if(action==='install')return [SHIPPING_FENCE_X,.045,-1.4]
 return null
}
export function shippingRetreat(from,time){
 const points=[from,[from[0],0,4.3],[SHIPPING_SAFE_STAND[0],0,4.3],SHIPPING_SAFE_STAND]
 const lengths=points.slice(1).map((point,index)=>Math.hypot(point[0]-points[index][0],point[2]-points[index][2]))
 const total=lengths.reduce((sum,length)=>sum+length,0),distance=Math.max(0,time-.25)*1.2
 let remaining=distance
 for(let index=0;index<lengths.length;index++){
  if(remaining<lengths[index]){
   const blend=remaining/lengths[index]
   return {pos:points[index].map((value,axis)=>value+(points[index+1][axis]-value)*blend),moving:true,phase:distance}
  }
  remaining-=lengths[index]
 }
 return {pos:[...SHIPPING_SAFE_STAND],moving:false,phase:total}
}
