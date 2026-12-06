import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {createSiloPermitBoard,createSiloVacuum,SILO_PERMIT_POINT,SILO_HOSE_END} from './siloSafety.js'
import {actionLocalPosition} from './actionLocations.js'

test('silo permit marker is directly on the physical board, not empty space',()=>{
 const board=createSiloPermitBoard();board.updateMatrixWorld(true)
 assert.deepEqual(actionLocalPosition({id:'s19'},'gas_check'),SILO_PERMIT_POINT)
 const ray=new Raycaster(new Vector3(...SILO_PERMIT_POINT),new Vector3(0,0,-1))
 const hit=ray.intersectObject(board,true)[0]
 assert.ok(hit&&hit.distance<.03)
})
test('silo vacuum has grounded wheels and a hose reaching the cleanup port',()=>{
 const vacuum=createSiloVacuum();vacuum.updateMatrixWorld(true)
 const bounds=new Box3().setFromObject(vacuum.getObjectByName('vacuum_body'))
 assert.ok(Math.abs(bounds.min.y)<.002);assert.ok(bounds.max.y>1.2)
 const hose=new Box3().setFromObject(vacuum.getObjectByName('silo_suction_hose'))
 assert.ok(hose.containsPoint(new Vector3(...SILO_HOSE_END)))
 assert.deepEqual(actionLocalPosition({id:'s19'},'replace'),SILO_HOSE_END)
 assert.ok(vacuum.getObjectByName('bonding_lead_silo_safety_warning'))
})
