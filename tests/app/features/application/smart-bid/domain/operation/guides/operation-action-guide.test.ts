import {expect,it,vi} from 'vitest'
import {ClassModelRuntime,createClassModelDocumentFromRuntimeApiMetadata} from '@spark-appworks/spark-ai/class-model'
import {hashCanonicalSnapshotText} from '@/views/features/application/smart-bid/domain/content/revision-snapshot-hash'
import {readOperationActionGuide} from '@/views/features/application/smart-bid/domain/operation/guides/operation-action-guide'
import {discoverOperationGuides,readDiscoveredOperationGuide} from '@/views/features/application/smart-bid/domain/operation/guides/operation-guide-discovery'

it('reads the exact reachable ClassModel action and rejects guide drift',async()=>{
 const guide='### 核路线候选'
 const guideDigest=await hashCanonicalSnapshotText(guide)
 const source={rootKind:'CraftRoot',kind:'OperationRoute',actionName:'verify',guideRef:'RELEASE-1',guideDigest,assertCurrent:()=>{}}
 const executeTool=vi.fn(async(toolName:string)=>toolName==='model_query'?
  {ok:true,data:{rootKind:'CraftRoot',models:[{kind:'OperationRoute',methods:[{name:'verify'}]}]}}:
  {ok:true,data:guide})
 expect(await readOperationActionGuide({executeTool},source)).toMatchObject({guideRef:'RELEASE-1',guide,guideDigest})
 expect(executeTool.mock.calls.map(call=>call[0])).toEqual(['model_query','model_action_guide'])
 await expect(readOperationActionGuide({executeTool},{...source,actionName:'other'})).rejects.toThrow('OPERATION_ACTION_GUIDE_UNREACHABLE')
 await expect(readOperationActionGuide({executeTool},{...source,guideDigest:'0'.repeat(64)})).rejects.toThrow('OPERATION_ACTION_GUIDE_VERSION')
})

it('matches the ClassModelRuntime method projection under the registered root',async()=>{
 const document=createClassModelDocumentFromRuntimeApiMetadata({module:{schemaVersion:1,rootApi:{
  kind:'OperationRoute',name:'OperationRoute',description:'核路线',actions:[{
   name:'verify',methodName:'verify',description:'核路线候选',paramsSchema:{type:'object',properties:{},additionalProperties:false},
  }],
 }}})
 const execute=vi.fn(()=>{throw Error('SCRIPT_MUST_NOT_RUN')})
 const runtime=new ClassModelRuntime({document,scriptExecutor:execute})
 const published=await runtime.executeTool('model_action_guide',{kind:'OperationRoute',actionName:'verify'})
 expect(published.ok).toBe(true)
 if(typeof published.data!=='string')throw Error('EXPECTED_ACTION_GUIDE')
 const guideDigest=await hashCanonicalSnapshotText(published.data)
 const source={rootKind:'OperationRoute',kind:'OperationRoute',actionName:'verify',guideRef:'FIXED-GUIDE',guideDigest,assertCurrent:()=>{}}
 expect(await readOperationActionGuide(runtime,source)).toMatchObject({guide:published.data,guideDigest})
 await expect(readOperationActionGuide(runtime,{...source,rootKind:'OtherRoot'})).rejects.toThrow('OPERATION_ACTION_GUIDE_UNREACHABLE')
 const entry={guideRef:'GUIDE',versionRef:'V1',guideDigest,kind:'OperationRoute',actionName:'verify',pathRefs:['DIRECTORY'],
  materialRefs:['RESOURCE-REF'],assertCurrent:source.assertCurrent}
 const discovery=await discoverOperationGuides(runtime,{rootKind:'OperationRoute',assertCurrent:source.assertCurrent,
  entries:[entry,{...entry,actionName:'missing'}]})
 expect(discovery.items).toMatchObject([{state:'REACHABLE',materialRefs:['RESOURCE-REF']},{state:'DEFINITION_REQUIRED'}])
 expect(await readDiscoveredOperationGuide(runtime,discovery,entry)).toMatchObject({versionRef:'V1',guideDigest,guide:published.data})
 await expect(readDiscoveredOperationGuide(runtime,discovery,{...entry,versionRef:'V2'})).rejects.toThrow('OPERATION_GUIDE_SELECTION_UNAVAILABLE')
 await expect(readDiscoveredOperationGuide(runtime,discovery,{...entry,actionName:'missing'})).rejects.toThrow('OPERATION_GUIDE_SELECTION_UNAVAILABLE')
 expect(execute).not.toHaveBeenCalled()
})

it('pins the selected directory evidence and refuses ambiguous or withdrawn bindings',async()=>{
 const text='核原件',guideDigest=await hashCanonicalSnapshotText(text)
 let current=true
 const entry={guideRef:'G',versionRef:'V1',guideDigest,kind:'Route',actionName:'verify',
  pathRefs:['DIR'],materialRefs:['DOC'],assertCurrent:()=>{if(!current)throw Error('ENTRY_WITHDRAWN')}}
 const executeTool=vi.fn(async(name:string)=>name==='model_query'?
  {ok:true,data:{rootKind:'Route',models:[{kind:'Route',methods:[{name:'verify'}]}]}}:{ok:true,data:text})
 const discover=(entries:typeof entry[])=>discoverOperationGuides({executeTool},{
  rootKind:'Route',directoryRef:'DIR',entries,assertCurrent:()=>{},
 })
 await expect(discover([entry,{...entry,materialRefs:['OTHER']}])).rejects.toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
 await expect(discover([{...entry,pathRefs:['OTHER']}])).rejects.toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
 const directory=await discover([entry])
 entry.materialRefs[0]='CHANGED'
 entry.pathRefs[0]='OTHER'
 const read=()=>readDiscoveredOperationGuide({executeTool},directory,entry)
 const guide=await read()
 expect(guide).toMatchObject({pathRefs:['DIR'],materialRefs:['DOC']})
 current=false
 expect(()=>guide.assertCurrent()).toThrow('ENTRY_WITHDRAWN')
 const count=executeTool.mock.calls.length
 await expect(read()).rejects.toThrow('ENTRY_WITHDRAWN')
 expect(executeTool).toHaveBeenCalledTimes(count)
})
it.each(['remove','replace','version','directory','root','pending'])('指南按原目录与版本重开 %s',async mode=>{
 const text='核原件',guideDigest=await hashCanonicalSnapshotText(text)
 const entry={guideRef:'G',versionRef:'V1',guideDigest,kind:'Route',actionName:'verify',
  pathRefs:['DIR'],materialRefs:['DOC'],assertCurrent(){}}
 const source={rootKind:'Route',directoryRef:'DIR',entries:[entry],assertCurrent(){}}
 const executeTool=vi.fn(async(name:string)=>name==='model_query'?
  {ok:true,data:{rootKind:'Route',models:[{kind:'Route',methods:[{name:'verify'}]}]}}:{ok:true,data:text})
 const pending=discoverOperationGuides({executeTool},source)
 if(mode==='pending'){
  source.entries.pop()
  await expect(pending).rejects.toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
  return
 }
 const directory=await pending
 const selection={...entry}
 const guide=await readDiscoveredOperationGuide({executeTool},directory,selection)
 if(mode==='remove')source.entries.pop()
 if(mode==='replace')source.entries[0]={...entry,materialRefs:['OTHER']}
 if(mode==='version')entry.versionRef='V2'
 if(mode==='directory')source.directoryRef='OTHER'
 if(mode==='root')source.rootKind='OTHER'
 const calls=executeTool.mock.calls.length
 expect.soft(directory.assertCurrent).toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
 expect.soft(guide.assertCurrent).toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
 await expect.soft(readDiscoveredOperationGuide({executeTool},directory,selection)).rejects.toThrow('OPERATION_GUIDE_DISCOVERY_SCOPE')
 expect.soft(executeTool).toHaveBeenCalledTimes(calls)
})
