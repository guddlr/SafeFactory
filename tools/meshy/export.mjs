import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const out=path.join(root,'output/meshy/current-models')
await mkdir(out,{recursive:true})
const names={fire_ext:'분말소화기',hydrant:'옥내소화전',hand_cart:'평대차',pallet_jack:'핸드파레트',tool_cabinet:'이동식 공구함',trash_bins:'분리수거함',workbench:'작업대',die_rack:'금형랙',pallet_rack:'팔레트랙',parts_bins:'부품상자 대차',drums_pallet:'드럼 팔레트',weld_screen:'용접 차광막',sign_stand:'안전 입간판',safety_board:'안전보건 게시판',exit_sign:'비상구 유도등',bollard:'볼라드',guard_fence:'안전펜스',partition:'철망 칸막이',wall_sign:'벽 안전표지',lamp_box:'조명 포장상자',press_raw:'프레스 원자재',press_done:'프레스 가공품',cnc_raw:'CNC 원자재',cnc_done:'CNC 가공품',weld_raw:'용접 원자재',weld_done:'용접 가공품',assy_raw:'조립 원자재',assy_done:'포장 완제품',forklift:'지게차',cnc:'CNC 가공기',crane_bridge:'천장 크레인',crane_runway:'크레인 주행레일',chem_shelf:'약품선반',conveyor:'컨베이어',electric_panel:'분전함',ladder:'이동식 사다리',press:'프레스',transfer_stand:'운반 받침대',industrial_broom:'산업용 빗자루',industrial_dustpan:'산업용 쓰레받기',office_chair:'컴퓨터 의자',office_keyboard:'키보드',office_mouse:'마우스',office_monitor:'모니터',office_desk:'컴퓨터 책상',adjustable_wrench:'몽키스패너'}
const selected=process.argv.slice(2)
const assets=Object.entries(names).filter(([id])=>!selected.length||selected.includes(id)).map(([id,label])=>({id,label}))
let chrome,finished=false
const records=[]
const server=createServer(async(req,res)=>{
 const url=req.url.split('?')[0]
 if(url==='/__meshy_list'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(assets));return}
 if(!['/__meshy_save','/__meshy_done','/__meshy_error'].includes(url)){
  const base=path.join(root,'client'),file=path.resolve(base,(url.startsWith('/models/')?'./public':'.')+decodeURIComponent(url))
  if(!file.startsWith(base+path.sep)){res.statusCode=403;res.end();return}
  try{const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'application/javascript','.glb':'model/gltf-binary','.json':'application/json'})[path.extname(file)]??'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end()}
  return
 }
 try{
  let chunks=[];for await(const chunk of req)chunks.push(chunk)
  const d=JSON.parse(Buffer.concat(chunks).toString())
  if(url==='/__meshy_save'){
   if(!assets.some(a=>a.id===d.id)||!['main','front','back'].includes(d.view))throw Error('Invalid export identifier')
   const file=`${d.id}__${d.view}.png`
   await writeFile(path.join(out,file),Buffer.from(d.png.replace(/^data:image\/png;base64,/,''),'base64'))
   records.push({id:d.id,label:names[d.id],view:d.view,file,size:d.size,triangles:d.triangles})
   console.log(`SAVED ${records.length}: ${file}`)
  }else if(url==='/__meshy_error'){console.error('RENDER ERROR',d);process.exitCode=1}
  res.end('ok')
  if(url!=='/__meshy_save'){
   finished=true
   await writeFile(path.join(out,'manifest.json'),JSON.stringify({source:'SafeBuild current detailed models, not product photography',resolution:[1280,1280],records},null,2))
   setTimeout(()=>{chrome?.kill();server.close()},250)
  }
 }catch(e){console.error(e);res.statusCode=500;res.end(String(e))}
})
await new Promise(resolve=>server.listen(5191,'127.0.0.1',resolve))
const profile=path.join(process.env.TEMP,'safebuild-meshy-export')
chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--no-sandbox','--in-process-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-extensions','--disable-background-networking',`--user-data-dir=${profile}`,'--window-size=1280,1280','http://127.0.0.1:5191/meshy-export.html'],{windowsHide:true,stdio:['ignore','ignore','pipe']})
chrome.stderr.on('data',d=>{const s=d.toString();if(/CONSOLE|WebGL|FATAL/.test(s))console.log(s.slice(0,1500))})
console.log(`EXPORT START ${assets.length} assets`)
const deadline=setTimeout(async()=>{if(!finished){console.error('Export timed out');chrome.kill();await server.close();process.exitCode=1}},12*60*1000)
deadline.unref()
chrome.on('exit',async()=>{if(!finished){console.error('Browser exited before export finished');await server.close();process.exitCode=1}})
