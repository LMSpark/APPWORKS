import {describe,it,expect} from 'vitest'
import {excelDesignRuntime} from '../excel-import-design.fixture'
const rule=(id:string,type:string,source:string,target:string,order:number)=>({id,scheme_id:'E1',config_id:'C1',rule_name:id,rule_type:type,source_field:source,target_field:target,sort_order:order,enabled:1,on_error:'FAIL_ROW',condition_json:'',config_json:JSON.stringify({executionScope:'IMPORT',...(type==='DEFAULT'?{value:0}:{})})})
async function fixture(){
 const f=await excelDesignRuntime({Base_ImportData_Config:[{rowid:'C1',schemeid:'E1',pid:'E1',sheetName:'订单',exportType:'default',sheet_layout_json:'',relatedappid:'APP',table:'db@orders',parentField:'',foreignKeyField:''}],Base_ImportData_Field:[{rowid:'F1',configid:'C1',name:'source',index:'A',isReadOnly:0}],Base_Import_Transform_Rule:[rule('P','DEFAULT','','generated',10),rule('C','TRIM','generated','result',20)]})
 return f
}
describe('Excel model native reference preflight',()=>{
 it('allows removing a terminal non-producing rule without proving unrelated layout inputs',async()=>{
  const f=await fixture()
  try{
   f.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']='{"enabled":true,"version":3}'
   f.http.records['Base_Import_Transform_Rule']!.push({...rule('V','VALIDATE','','',30),config_json:'{"executionScope":"IMPORT","requiredFields":["generated"]}'})
   await f.rules.refresh();await f.rules.removeRow('V')
   expect((await f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['V']}]})).success).toBe(true)
  }finally{f.runtime.dispose()}
 })
 it('rejects a mapping column beyond every supported workbook range before submission',async()=>{
  const f=await fixture()
  try{
   f.http.records['Base_ImportData_Field']!.push({rowid:'F_BAD',configid:'C1',name:'overflow',index:'XFE',isReadOnly:0})
   f.rules.updateEditingValue('C','source_field','overflow')
   await expect(f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['C']}]})).rejects.toThrow('列号')
   expect(f.http.saves).toEqual([])
  }finally{f.runtime.dispose()}
 })
 it('allows deleting a disabled rule without proving unrelated active layout inputs',async()=>{
  const f=await fixture()
  try{
   f.http.records['Base_ImportData_Config']![0]!['sheet_layout_json']='{"enabled":true,"version":3}'
   f.http.records['Base_Import_Transform_Rule']!.push({...rule('D','TRIM','old_missing','old_target',30),enabled:0})
   await f.rules.refresh();await f.rules.removeRow('D')
   expect((await f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['D']}]})).success).toBe(true)
   expect(f.http.saves).toHaveLength(1)
  }finally{f.runtime.dispose()}
 })
 it('blocks deleting a producer before any native submission and preserves its staged deletion',async()=>{
  const f=await fixture()
  try{
   await f.rules.removeRow('P')
   await expect(f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['P']}]})).rejects.toThrow('generated')
   expect(f.http.saves).toEqual([]);expect(f.rules.dirtyTracking.pendingDeleteIds.has('P')).toBe(true)
  }finally{f.runtime.dispose()}
 })
 it('accepts the exact native batch deleting producer and consumer without reading mapping inputs',async()=>{
  const f=await fixture()
  try{
   await f.rules.removeRow('P');await f.rules.removeRow('C')
   const result=await f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['P','C']}]})
   expect(result.success).toBe(true);expect(f.http.saves).toHaveLength(1)
   expect(f.http.records['Base_Import_Transform_Rule']).toEqual([])
  }finally{f.runtime.dispose()}
 })
 it('rejects an updated consumer reading a missing real input and leaves its editing overlay intact',async()=>{
  const f=await fixture()
  try{
   f.rules.updateEditingValue('C','source_field','missing')
   await expect(f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['C']}]})).rejects.toThrow('missing')
   expect(f.http.saves).toEqual([]);expect(f.rules.getEditingRow('C')?.['source_field']).toBe('missing')
  }finally{f.runtime.dispose()}
 })
})

describe('repairing one rule among stored direction errors',()=>{
 const unknown='{"executionScope":"OUT"}'
 it('repairs two invalid directions one at a time and never borrows output from the pending repair',async()=>{
  const f=await fixture()
  try{
   const rows=f.http.records['Base_Import_Transform_Rule']!
   const correct=rows[1]!['config_json']
   rows[1]!['config_json']=unknown
   rows.push({...rule('L','TRIM','source','legacyOutput',5),config_json:unknown})
   await f.rules.refresh()
   const save=(id:string)=>f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:[id]}]})
   f.rules.updateEditingValue('C','config_json',correct)
   expect((await save('C')).success).toBe(true)
   expect(f.http.saves[0]!.changed).toEqual([{id:'C',config_json:correct}])
   expect(f.http.records['Base_Import_Transform_Rule']!.find(row=>row['id']==='L')?.['config_json']).toBe(unknown)
   await f.rules.refresh()
   f.rules.updateEditingValue('C','source_field','legacyOutput')
   await expect(save('C')).rejects.toThrow('legacyOutput')
   expect(f.http.saves).toHaveLength(1)
   expect(f.rules.getEditingRow('C')?.['source_field']).toBe('legacyOutput')
   f.rules.discardEditingRows(['C'])
   f.rules.updateEditingValue('L','config_json',correct)
   expect((await save('L')).success).toBe(true)
   expect(f.http.saves[1]!.changed).toEqual([{id:'L',config_json:correct}])
  }finally{f.runtime.dispose()}
 })
 it('still checks a lost producer with an unrelated stored direction error',async()=>{
  const f=await fixture()
  try{
   f.http.records['Base_Import_Transform_Rule']!.push({...rule('L','TRIM','source','legacyOutput',5),config_json:unknown})
   await f.rules.refresh()
   await f.rules.removeRow('P')
   await expect(f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['P']}]})).rejects.toThrow('generated')
   expect(f.http.saves).toEqual([])
  }finally{f.runtime.dispose()}
 })
})

describe('execution order and current source mapping',()=>{
 it.each([{name:'renamed'},{index:''},{isReadOnly:1}])('rejects reordering after the original mapping changes to %o and allows retry after repair',async patch=>{
  const f=await fixture()
  try{
   const mapping=f.http.records['Base_ImportData_Field']![0]!
   f.http.records['Base_Import_Transform_Rule']![1]!['source_field']='source'
   await f.rules.refresh()
   f.rules.updateEditingValue('C','sort_order',30)
   Object.assign(mapping,patch)
   const save=()=>f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['C']}]})
   await expect(save()).rejects.toThrow(/source/)
   expect(f.http.saves).toEqual([])
   expect(f.rules.getEditingRow('C')?.['sort_order']).toBe(30)
   Object.assign(mapping,{name:'source',index:'A',isReadOnly:0})
   expect((await save()).success).toBe(true)
   expect(f.http.saves).toHaveLength(1)
   expect(f.http.saves[0]!.changed).toEqual([{id:'C',sort_order:30}])
  }finally{f.runtime.dispose()}
 })
 it('allows moving a consumer after its producer despite an unrelated broken rule',async()=>{
  const f=await fixture()
  try{
   const rules=f.http.records['Base_Import_Transform_Rule']!
   rules[1]!['sort_order']=5
   rules.push(rule('legacy','TRIM','missing','old',40))
   await f.rules.refresh()
   f.rules.updateEditingValue('C','sort_order',20)
   expect((await f.ds.saveChanges({views:[{tableName:f.rules.tableName,viewId:f.rules.viewId,ids:['C']}]})).success).toBe(true)
   expect(f.http.saves).toHaveLength(1)
  }finally{f.runtime.dispose()}
 })
})
