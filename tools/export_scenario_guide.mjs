import fs from 'node:fs'
import { actionLabel } from '../client/src/actionLabels.js'
import { safetyTasks, foremanLocation } from '../client/src/scenarioHints.js'
import { INSPECTION_FINDINGS } from '../client/src/inspectionFindings.js'

const rows = Array.from({length:24}, (_,i) => {
  const id=`s${String(i+1).padStart(2,'0')}`
  const sc=JSON.parse(fs.readFileSync(`shared/scenarios/${id}.json`,'utf8'))
  let nodes={...sc.hazard.state}
  const actions=sc.hazard.fix.map(f=>{
    const label=actionLabel(sc.hazard,f.action,nodes)
    const alternatives=(f.alt??[]).map(a=>actionLabel(sc.hazard,a.action,nodes))
    nodes={...nodes,[f.node]:f.to,...f.also}
    return {action:f.action,label,alternatives}
  })
  return {id,title:sc.title,area:sc.area,briefing:sc.briefing,case:sc.explain.case,
    actions,ordered:!!sc.hazard.ordered,tasks:safetyTasks(sc),foreman:foremanLocation(sc),findings:INSPECTION_FINDINGS[id]??[]}
})
fs.mkdirSync('output/pdf',{recursive:true})
fs.writeFileSync('output/pdf/scenario-guide-data.json',JSON.stringify(rows,null,2)+'\n')
console.log(`Exported ${rows.length} scenarios from current runtime logic`)
