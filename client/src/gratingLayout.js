export const GRATING_SAFE_STAND=[-1.15,2.12,-.65]
export const GRATING_ANCHOR=[-1.15,3.55,-1.4]
export const GRATING_OPENING=[0,2.16,0]

export function gratingActionPoint(action){
  if(action==='install')return GRATING_OPENING
  if(action==='lock')return GRATING_ANCHOR
  return null
}
