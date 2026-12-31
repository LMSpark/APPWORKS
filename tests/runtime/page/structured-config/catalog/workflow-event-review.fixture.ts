import {expect,vi} from 'vitest'
import type {ApiBackend} from '../../api-provider/api-provider.fixture'
import {binding,businessPage,menuGrant,permitted,publishedBusinessButton} from '../../runtime/business-file.fixture'
import {workflowOrderDefinition} from './formal-topic.fixture'

/** 同一业务行有前后两次事件，分别核原实例、起始执行及后继。 */
export const workflowReviewCases=['instance','instance-button','instance-mixed','instance-duplicate','instance-missing','instance-revoked','instance-changed','instance-wrong','history','button','step','step-button','step-missing','step-duplicate','step-wrong','step-start','step-moved','step-hidden','changed','other-row','multiple','hidden','revoked','no-key','wrong-node','invalid-output','rebound','current-only',
  'instance-current','instance-current-button','instance-current-other','instance-current-changed','instance-current-revoked','instance-current-mixed',
  'step-current-next-button','step-current-denied-button','step-current','step-current-button','step-current-other','step-current-changed','step-current-revoked','step-current-missing','step-current-drift','step-drift',
]

type ReviewContext=Readonly<{
  /** 本次业务查询所在应用。 */
  appId:string
  /** 受控页面请求，与工作流目录使用同一正式表模型。 */
  http:ApiBackend
}>

/** 模拟发布动作以原查询列交付实例或后继执行号，故意保留同事件的干扰记录。 */
export async function reviewPublishedWorkflow(state:ReviewContext,mode:string) {
  workflowOrderDefinition(state.http.records,state.appId,'2')
  state.http.records['Base_Workflow_Instance']=['I1','I2'].map(rowid=>({rowid,workflow_id:'W1',status:'SUCCESS'}))
  const old={order_id:mode==='other-row'?'O8':'O1',source_log:'EARLY',note:'private'}
  const current={order_id:'O1',source_log:'L2'}
  const matched=mode.includes('-current')
  const first=mode==='multiple'?[old,current]:matched&&!mode.endsWith('-other')?[current]:[old]
  const start={rowid:'START1',workflow_instance_id:'I1',node_id:'N2',status:'SUCCESS',
    input_params:JSON.stringify({N2:first}),output_params:JSON.stringify(mode==='invalid-output'?[current]:first)}
  state.http.records['Base_Workflow_NodeInstance']=[
    {...start,rowid:'START2',workflow_instance_id:'I2',input_params:JSON.stringify({N2:[current]}),output_params:JSON.stringify([current])},
    start,{...start,rowid:'STEP1',node_id:'N3'}]
  const byStep=mode.startsWith('step'),byInstance=mode.startsWith('instance')
  const records=state.http.records['Base_Workflow_NodeInstance']
  if (byStep) records.push({...start,rowid:'OTHER',node_id:'N3'})
  if(matched)for(let n=0;n<21;n++)records.push({...start,rowid:'SAME'.concat(String(n)),workflow_instance_id:'ELSE'.concat(String(n))})
  if(mode.endsWith('-drift')){
    let sequence=0
    state.http.beforeDefinitionRead=async table=>{
      if(table==='Base_Workflow_NodeInstance'){
        sequence++
        // 点查后继、查唯一起点、点查起点头、复核起点、两次全实例步骤、复核起点、查唯一起点、点查后继。
        records[2]!['output_params']=sequence===5||sequence===6?'[]':start.output_params
      }
    }
  }
  if (mode==='step-missing'||mode==='step-current-missing') records[2]!['input_params']=null
  if (mode==='step-duplicate'||mode==='instance-duplicate') records.push({...start,rowid:'ALSO'})
  if (mode==='instance-wrong') start.input_params=JSON.stringify({N2:[{...old,order_id:'O8'}]})
  if (mode==='step-wrong') records[2]!['input_params']=JSON.stringify({N2:[current]})
  if (mode==='step-hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['workflow_instance_id']
  if (mode==='step-moved') state.http.beforeDefinitionRead=async table=>{
    if (table==='Base_Workflow_Instance') records[2]!['workflow_instance_id']='I2'
  }
  if (mode==='hidden') state.http.hiddenFields['Base_Workflow_NodeInstance']=['input_params']
  const request=state.http.request.bind(state.http)
  let grants=0,reads=0,events=0,second=false
  const spy=vi.spyOn(state.http,'request').mockImplementation(async config=>{
    if (config.url===`/api/FormDesign/menus/withPermissions/${state.appId}/U`) {
      if(second && mode==='step-current-denied-button') return menuGrant({...permitted,hasPermission:false})
      return (mode==='revoked'||mode.endsWith('-revoked'))&&++grants>1?menuGrant({...permitted,hasPermission:false}):menuGrant()
    }
    return request(config)
  })
  const options={projectId:state.appId,command:'business.verifyWorkflow',
    input:{...binding,definitionId:'W1',eventField:'sourceLog',...(byInstance?
      {instanceField:'receipt',lookup:matched?'event-instance':'instance',...(mode.endsWith('-mixed')?{executionField:'receipt'}:{})}:
      {executionField:'receipt',...(mode==='current-only'?{}:{lookup:byStep?matched?'event-step':'step':'history'})})},
    targetLog:()=>second && mode==='step-current-next-button'?'L3':mode.endsWith('-current-changed')&&++events>2?'new':'L2',
    evidence:()=>second && mode==='step-current-next-button'?'NOT-STEP':byInstance?(mode==='instance-missing'?'I3':mode==='instance-changed'&&++reads>2?'I2':'I1'):
      byStep&&mode!=='step-start'?'STEP1':mode==='no-key'?'':mode==='wrong-node'?'STEP1':mode==='changed'&&++reads>2?'START2':'START1',
    ui:{browseFiles:vi.fn(),showConfirm:vi.fn(),downloadFile:vi.fn()}}
  if (mode==='button'||mode.endsWith('-button')) {
    const page=await publishedBusinessButton({...options,label:matched?'核对当前事件':'核对历史步骤',resultDataViewKey:'D1@WorkflowSteps@default',resultPath:'steps'})
    try {
      const view=page.ds.getView('WorkflowSteps')!
      await vi.waitFor(()=>expect(view.rows).toHaveLength(byStep?1:2),{timeout:3000})
      expect(view.rows.map(row=>row['id']).sort()).toEqual(byStep?['STEP1']:['START1','STEP1'])
      for (const row of view.rows) expect(row).toMatchObject({startExecutionId:'START1',instanceId:'I1',eventState:matched?'matched':'historical',eventOutput:'same-pair'})
      expect(JSON.stringify(view.rows)).not.toMatch(/EARLY|L2|private|START2|source_log/)
      expect(page.view.currentRow?.['sourceLog']).toBe('L2')
      if (mode==='step-current-next-button'||mode==='step-current-denied-button') {
        second=true
        await page.view.refresh()
        page.view.setCurrentRow(page.view.rows[0]!)
        await page.again()
        await vi.waitFor(()=>expect(view.rows).toHaveLength(0))
        expect(page.view.currentRow?.['sourceLog']).toBe(mode==='step-current-next-button'?'L3':'L2')
      }
      expect(options.ui.showConfirm).not.toHaveBeenCalled()
      expect(spy.mock.calls.some(([request])=>request.url.startsWith('/api/Workflow/'))).toBe(false)
    } finally {page.dispose();spy.mockRestore()}
    return
  }
  const f=await businessPage(options)
  try {
    if (mode==='rebound') f.view.fieldProjection=f.view.fieldProjection.map(col=>
      col.viewField==='receipt'?{...col,resourceFieldId:'replaced'}:col)
    if (mode==='history'||mode==='step'||mode==='instance'||mode.endsWith('-current')) {
      const result=await f.run()
      expect(result).toMatchObject({receipt:'reviewed',executionId:'START1',instanceId:'I1',eventState:matched?'matched':'historical',
        eventMatch:'input-and-output',transfer:{observed:['STEP1']},replayAllowed:false,
        steps:expect.arrayContaining([expect.objectContaining({id:'STEP1',instanceId:'I1',eventOutput:'same-pair'})])})
      if(matched)expect(result).toMatchObject({message:expect.stringContaining('当前业务事件')})
      expect(JSON.stringify(result)).not.toMatch(/EARLY|L2|private|START2|source_log/)
      expect(f.view.currentRow?.['sourceLog']).toBe('L2')
    } else {
      const reasons:Record<string,string>={
        'instance-current-other':'未命中原事件','step-current-other':'未命中原事件','step-current-missing':'后继',
        'instance-current-changed':'事件已变化','step-current-changed':'事件已变化','instance-current-mixed':'唯一定位方式',
        'instance-current-revoked':'功能标签','step-current-revoked':'功能标签','step-current-drift':'后继','step-drift':'后继',
        'instance-duplicate':'完整原记录','instance-missing':'完整原记录',
        'instance-revoked':'功能标签','instance-changed':'实例引用已变化','instance-mixed':'唯一定位方式','instance-wrong':'原业务行',
        'step-missing':'后继','step-duplicate':'完整原记录','step-wrong':'原事件',
        'step-start':'后继','step-moved':'后继','step-hidden':'不可读','current-only':'未命中原事件','other-row':'原业务行',multiple:'原业务行',hidden:'不可读',
        revoked:'功能标签',changed:'执行引用已变化','no-key':'缺少原查询','wrong-node':'完整原记录','invalid-output':'未命中原事件',rebound:'物理登记'}
      await expect(f.run()).rejects.toThrow(reasons[mode])
    }
    expect(spy.mock.calls.some(([request])=>request.url.startsWith('/api/Workflow/'))).toBe(false)
  } finally {spy.mockRestore();f.runtime.dispose()}
}
