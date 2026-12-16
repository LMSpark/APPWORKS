import {expect,it} from 'vitest'
import {prepareCheckedAdoption} from '@/views/features/application/smart-bid/domain/content/adoption/adoption-preflight'

const selection={projectId:'P',candidateRevisionId:'T',expectedHead:'H',previewRef:'PV',nodeIds:['N'],responseRefs:[],selectedParts:[]}
const check={owner:'招标来源',scopeRef:'P',scopeVersion:'01',recordRefs:['原件']}
const assertCurrent=()=>{}
const preview={selection,stageRef:{id:'ST',version:'01'},baselineId:'B',basisChecks:[check],assertCurrent}
const current={projectId:'P',headRevisionId:'H',stageRef:{version:'01',id:'ST'},baselineId:'B',basisChecks:[check],assertCurrent}
const request={...selection,requestKey:'K',decisionTraceRef:'D',reason:'核准'}
it('reports new basis versions even with the same current head',async()=>{
 const changed={...current,basisChecks:[{...check,scopeVersion:'02'}]}
 expect(await prepareCheckedAdoption({request,preview,current:changed})).toMatchObject({
  status:'REPREVIEW_REQUIRED',reasons:['BASIS_CHECKS_CHANGED'],basisIssues:[{code:'SCOPE_VERSION_CHANGED'}],
 })
})
it('detects independently changed head, stage and baseline',async()=>{
 const changed={...current,headRevisionId:'H2',stageRef:{id:'ST',version:'02'},baselineId:'B2'}
 expect(await prepareCheckedAdoption({request,preview,current:changed})).toMatchObject({
  status:'REPREVIEW_REQUIRED',reasons:['HEAD_CHANGED','STAGE_CHANGED','BASELINE_CHANGED'],
 })
})
it('prepares a matching request while preserving the atomic execution requirement',async()=>{
 const result=await prepareCheckedAdoption({request,preview,current})
 expect(result).toMatchObject({status:'PREPARED',request:{requestKey:'K',previewRef:'PV'},requiresAtomicCommitChecks:true})
 await expect(prepareCheckedAdoption({request:{...request,nodeIds:['OTHER']},preview,current})).rejects.toThrow('ADOPTION_PREVIEW_SCOPE_MISMATCH')
})
it('rejects a request if original preview evidence expires while its digest is computed',async()=>{
 let fresh=true
 const scoped={...preview,assertCurrent:()=>{if(!fresh)throw Error('PREVIEW_STALE')}}
 const pending=prepareCheckedAdoption({request,preview:scoped,current})
 fresh=false
 await expect(pending).rejects.toThrow('PREVIEW_STALE')
 fresh=true
 const result=await prepareCheckedAdoption({request,preview:scoped,current})
 fresh=false
 expect(()=>result.assertCurrent()).toThrow('PREVIEW_STALE')
})

it.each(['pending','request','selection','stage','baseline','head','basis','both','diagnosis'])(
 '采用准备须保留原预演、请求及实核依据 %s',async mode=>{
 const fixed={...structuredClone({selection,stageRef:preview.stageRef,baselineId:'B',basisChecks:[check]}),assertCurrent}
 const observed={...current,stageRef:{...current.stageRef},basisChecks:structuredClone([check])}
 const input=structuredClone(request)
 if(mode==='diagnosis')observed.headRevisionId='H2'
 const pending=prepareCheckedAdoption({request:input,preview:fixed,current:observed})
 if(mode==='pending'){
  observed.headRevisionId='H2'
  await expect(pending).rejects.toThrow('ADOPTION_PREFLIGHT_STALE')
  return
 }
 const result=await pending
 expect(result.status).toBe(mode==='diagnosis'?'REPREVIEW_REQUIRED':'PREPARED')
 if(mode==='request')input.decisionTraceRef='OTHER'
 if(mode==='selection')fixed.selection.nodeIds.push('OTHER')
 if(mode==='stage')observed.stageRef.version='02'
 if(mode==='baseline')fixed.baselineId='B2'
 if(mode==='head')observed.headRevisionId='H2'
 if(mode==='diagnosis')observed.headRevisionId='H'
 if(mode==='basis'||mode==='both')observed.basisChecks[0]!.recordRefs.push('OTHER')
 if(mode==='both')fixed.basisChecks[0]!.recordRefs.push('OTHER')
 expect(result.assertCurrent).toThrow('ADOPTION_PREFLIGHT_STALE')
})
