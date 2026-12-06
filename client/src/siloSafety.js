import {Group,MeshStandardMaterial} from 'three'
import {detailBuilder} from './referenceProps.js'

export const SILO_PERMIT_POINT=[1.3,1.35,.65]
export const SILO_VACUUM_POINT=[-1.25,0,.7]
export const SILO_HOSE_END=[0,1.3,.48]
const steel=new MeshStandardMaterial({name:'silo_safety_steel',color:'#aab3b7',metalness:.8,roughness:.32})
const dark=new MeshStandardMaterial({name:'silo_safety_rubber',color:'#263238',roughness:.8})
const blue=new MeshStandardMaterial({name:'silo_safety_frame',color:'#315e74',metalness:.35,roughness:.55})
const paper=new MeshStandardMaterial({name:'silo_safety_paper',color:'#f5f1df',roughness:.9})
const yellow=new MeshStandardMaterial({name:'silo_safety_warning',color:'#e0bc42',roughness:.65})

export function createSiloPermitBoard(){
 const root=new Group();root.name='silo_permit_board'
 const build=detailBuilder(root,'permit_board')
 for(const xpos of [.99,1.61]){
  build.box(blue,[.035,1.75,.035],[xpos,.895,.60])
  build.box(steel,[.16,.025,.42],[xpos,.015,.60])
 }
 build.box(blue,[.74,.69,.035],[1.3,1.40,.60])
 build.box(paper,[.65,.60,.008],[1.3,1.40,.623])
 build.box(steel,[.14,.035,.017],[1.3,1.65,.635])
 for(let index=0;index<4;index++)build.box(blue,[.42,.003,.001],[1.33,1.49-index*.09,.628])
 build.finish();return root
}

export function createSiloVacuum(){
 const root=new Group();root.name='silo_dust_vacuum'
 const body=new Group();body.name='vacuum_body';body.position.set(...SILO_VACUUM_POINT);root.add(body)
 const build=detailBuilder(body,'vacuum')
 build.cyl(steel,.22,.70,[0,.54,0]);build.cyl(steel,.20,.14,[0,.96,0]);build.cyl(steel,.10,.20,[0,1.13,0])
 for(const height of [.20,.75,.90]){
  build.cyl(steel,.232,.022,[0,height,0]);build.box(dark,[.07,.027,.018],[0,height,.233])
 }
 build.box(dark,[.15,.10,.12],[-.12,1.10,0])
 build.box(yellow,[.13,.15,.008],[-.07,.55,.211])
 build.cyl(steel,.05,.075,[.08,.40,.235],[Math.PI/2,0,0])
 for(const xpos of [-.27,.27])for(const zpos of [-.23,.23]){
  build.cyl(dark,.07,.045,[xpos,.07,zpos],[0,0,Math.PI/2])
  build.cyl(steel,.035,.047,[xpos,.07,zpos],[0,0,Math.PI/2])
  build.box(steel,[.025,.08,.035],[xpos,.14,zpos])
 }
 build.tube(steel,[[-.27,.18,.23],[-.27,.18,-.23],[.27,.18,-.23],[.27,.18,.23]],.018)
 build.tube(steel,[[-.23,.2,-.13],[-.28,.83,-.13],[-.27,.91,-.19],[.27,.91,-.19],[.28,.83,-.13],[.23,.2,-.13]],.018)
 build.finish()
 const hose=new Group();hose.name='silo_suction_hose';root.add(hose)
 const hoseBuild=detailBuilder(hose,'suction_hose')
 hoseBuild.tube(dark,[[-1.17,.40,1.0],[-1.05,.16,1.16],[-.65,.12,1.12],[-.35,.50,.82],[-.12,1.15,.58],SILO_HOSE_END],.027)
 hoseBuild.cyl(steel,.034,.12,[0,1.3,.48],[Math.PI/2,0,0]);hoseBuild.finish()
 const bond=detailBuilder(root,'bonding_lead')
 bond.tube(yellow,[[-1.45,.21,.7],[-1.50,.045,.20],[-1.15,.045,-.40],[-.8,.30,-.7]],.004)
 bond.box(steel,[.10,.022,.045],[-.8,.30,-.7]);bond.finish()
 return root
}
