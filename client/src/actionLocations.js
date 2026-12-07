import {gratingActionPoint} from './gratingLayout.js'
import {roofActionPoint} from './roofSafety.js'
import {shippingActionPoint} from './shippingLayout.js'
import {SILO_PERMIT_POINT,SILO_HOSE_END} from './siloSafety.js'

const LOCATIONS={
 s01:{power_off:[-1.14,1.40,.55],lock:[-1.09,1.13,.55],tag:[-1.09,.96,.55]},
 s02:{power_off:[-.65,.55,.51],lock:[-.85,.505,.534],install:[1.475,.635,.40]},
 s05:{install:[0,1.25,.3],tag:[0,1.26,1.05]},
 s06:{install:[.65,.08,.42],replace:[.65,.08,.42]},
 s07:{install:[.95,.08,-.45]},
 s08:{power_off:[.42,1.35,.40],install:[0,1.44,.02],replace:[.65,1.5,-.2]},
 s09:{lock:[.23,1.35,.33],remove:[.05,.02,.60]},
 s10:{remove:[.10,1.425,.562]},
 s11:{power_off:[.03,.52,1.475],clean_purge:[1.30,.79,1.30],gas_check:[1.30,.79,1.30]},
 s12:{power_off:[.55,1.215,.47],replace:[-.445,.045,.755],install:[-1.18,.31,.18]},
 s13:{lock:[1.3,1.31,-1.6],install:[0,1,.65],gas_check:[.5,1.3,.65]},
 s14:{power_off:[1.85,1.1,-.434],lock:[1.85,.96,-.42],replace:[.55,1.16,-.02]},
 s15:{power_off:[.98,1.5575,.38],lock:[1.85,.96,-.42],install:[0,1.12,.315]},
 s17:{replace:[.3,2.5,0],install:[1.6,.045,.2]},
 s18:{install:[.62,.95,-.4],tag:[1.55,.05,1.85]},
 s19:{power_off:[1.85,1.1,-.434],replace:SILO_HOSE_END,gas_check:SILO_PERMIT_POINT},
 s20:{replace:[0,.48,.32]},
 s21:{power_off:[1.85,1.1,-.434],lock:[1.85,.96,-.42],gas_check:[0,1,.456]},
 s22:{power_off:[1.85,1.1,-.434],replace:[1.8,.055,.9],install:[1.85,1.30,-.40]},
 s23:{lock:[1.1,2,-.65],clean_purge:[.85,.63,-.1],gas_check:[.5,1.5,-.025]},
 s24:{lock:[0,1.59,-.2],install:[1.4,.06,1.5],gas_check:[0,1.1,.10]},
}

export function actionLocalPosition(sc,action,checks={}){
 if(sc.id==='s03')return shippingActionPoint(action)
 if(sc.id==='s04')return gratingActionPoint(action)
 if(sc.id==='s16')return roofActionPoint(action)
 if(sc.id==='s17'&&action==='replace'&&checks.lower)return [.35,.64,.25]
 return LOCATIONS[sc.id]?.[action]?.slice()??null
}
