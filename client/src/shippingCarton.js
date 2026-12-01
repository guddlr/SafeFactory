import {Group,MeshStandardMaterial} from 'three'
import {detailBuilder} from './referenceProps.js'
export const SHIPPING_CARTON={width:.28,height:.18,depth:.22}
const cardboard=new MeshStandardMaterial({name:'shipping_cardboard',color:'#bba079',roughness:.92}),tape=new MeshStandardMaterial({name:'shipping_tape',color:'#c9b080',roughness:.5})
export function createShippingCarton(){
  const root=new Group();root.name='shipping_carton';const b=detailBuilder(root,'shipping_carton')
  b.box(cardboard,[.28,.18,.22],[0,0,0]);b.box(tape,[.035,.002,.225],[0,.091,0]);for(const z of [-.111,.111])b.box(tape,[.035,.045,.002],[0,.07,z]);b.finish();return root
}
