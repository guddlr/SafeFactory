import { CanvasTexture, Texture, MeshStandardMaterial, SRGBColorSpace } from 'three'

export function fitLabelText(ctx,text,maxWidth,maxHeight,start=150) {
  let size=start
  for(;size>12;size--) {
    ctx.font=`bold ${size}px "Malgun Gothic", sans-serif`
    const m=ctx.measureText(text)
    if(m.width<=maxWidth && (m.actualBoundingBoxAscent+m.actualBoundingBoxDescent||size)<=maxHeight)break
  }
  return size
}
let openingMaterial
export function repairSafetyLabels(model,name) {
  if(name!=='floor_opening')return
  if(!openingMaterial) {
    let map=new Texture()
    if(typeof document!=='undefined') {
      const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=432
      const c=canvas.getContext('2d');c.fillStyle='#f5d228';c.fillRect(0,0,1024,432)
      c.fillStyle='#d82928';for(let x=-432;x<1456;x+=52){c.beginPath();c.moveTo(x,0);c.lineTo(x+25,0);c.lineTo(x+25-432,432);c.lineTo(x-432,432);c.closePath();c.fill()}
      c.fillStyle='#f6f7f1';c.fillRect(38,38,948,356)
      fitLabelText(c,'위험! 개구부',864,270,180)
      c.fillStyle='#cc2528';c.textAlign='center';c.textBaseline='middle';c.fillText('위험! 개구부',512,216)
      map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;map.anisotropy=8
    }
    openingMaterial=new MeshStandardMaterial({name:'opening_fitted_label',map,roughness:.7})
  }
  model.traverse(o=>{if(o.isMesh && o.material.name==='sign_opening')o.material=openingMaterial})
}
