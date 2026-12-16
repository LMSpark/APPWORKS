import {expect,it} from 'vitest'
import {projectFactDisplayOccurrences} from '@/views/features/application/smart-bid/domain/content/hashes/fact-display-occurrences'
import {hashEffectiveFactDependencies} from '@/views/features/application/smart-bid/domain/content/hashes/effective-fact-dependencies'

const fact={id:'F2',projectId:'P',key:'PRICE',version:2,kind:'PRICE',value:'0.00',unit:'元',sourceIds:['Q'],
 claimId:null,scopeRef:{projectId:'P'},decisionRefs:['APPROVAL-1'],dependencyRefs:['RULE-1'],promiseTerms:null,sourceRecord:null,status:'ADOPTED'}
const input={projectId:'P',factVersions:[{factId:'PRICE',version:2},{factId:'UNUSED',version:1}],usedFactIds:['PRICE'],records:[fact]}
it('changes the review dependency even when approved display values stay identical',async()=>{
 const original=await hashEffectiveFactDependencies(input)
 const changed=await hashEffectiveFactDependencies({...input,records:[{...fact,decisionRefs:['APPROVAL-2']}]})
 expect(changed.factDependencyHash).not.toBe(original.factDependencyHash)
 expect(changed.displayHashes).toEqual(original.displayHashes)
})
it('requires the exact fixed member version within this review scope',async()=>{
 await expect(hashEffectiveFactDependencies({...input,records:[]})).rejects.toThrow('EFFECTIVE_FACT_MISSING')
 await expect(hashEffectiveFactDependencies({...input,records:[{...fact,version:3}]})).rejects.toThrow('EFFECTIVE_FACT_VERSION')
 await expect(hashEffectiveFactDependencies({...input,records:[fact,{...fact,key:'UNUSED',version:1}]})).rejects.toThrow('EFFECTIVE_FACT_SCOPE')
})

it('traces both letter fields and the economic table cell to one baseline price despite equal displays',async()=>{
 const total={...fact,value:'1234.51'}
 const other={...total,id:'F3',key:'UNUSED',version:1}
 const result=await hashEffectiveFactDependencies({...input,usedFactIds:['PRICE','UNUSED'],records:[total,other]})
 expect(result.displayHashes[0]?.displayHash).toBe(result.displayHashes[1]?.displayHash)
 const ref={type:'fact',factId:'PRICE'}
 const letter={nodeId:'L',parentId:'LETTER',type:'paragraph',class:[],index:1,
  value:'{{大写总价}} {{小写总价}}',data:{大写总价:ref,小写总价:{...ref}}}
 const cell={value:'{{经济册总价}}',data:{经济册总价:{...ref}}}
 const table={nodeId:'T',parentId:'ECONOMIC',type:'table',class:[],index:1,value:'',data:{header:['经济册总价'],rows:[[cell]]}}
 const positions=[{nodeId:'L',occurrence:0,name:'大写总价'},{nodeId:'L',occurrence:1,name:'小写总价'},
  {nodeId:'T',occurrence:0,name:'经济册总价'}]
 const project=()=>projectFactDisplayOccurrences([letter,table],{...result,assertCurrent:()=>{}})
 const selected={factId:'PRICE',version:2,positions}
 const proof=project()
 expect(proof.verifySharedFact(selected)[2]?.path).toEqual(['data','rows','0','0','data','经济册总价'])
 expect(()=>proof.verifySharedFact({...selected,version:1})).toThrow('CONTENT_FACT_BINDING_MISMATCH')
 expect(()=>proof.verifySharedFact({...selected,positions:[...positions,positions[0]!]})).toThrow('CONTENT_FACT_BINDING_MISMATCH')
 cell.data.经济册总价.factId='UNUSED'
 expect(()=>project().verifySharedFact(selected)).toThrow('CONTENT_FACT_BINDING_MISMATCH')
})
