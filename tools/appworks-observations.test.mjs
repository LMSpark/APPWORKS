// 离线脱敏记录的合同测试。所有身份都是本文件的夹具标签。
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkObservations, blankObservations} from './appworks-observations.mjs'

const build = {
  main: 'js/index-test.js',
  files: new Map(['index.html','js/index-test.js','dts-class-model/manifest.json','js/late.js','css/start.css']
    .map((name,i) => [name, String(i+1).repeat(64)])),
  references: ['js/index-test.js','css/start.css'],
}
const project = 'X'
const site = 'https://test.invalid'
const release = 'v1'
function served() {
  const entry = '/apps/X/open'
  const resources = [...build.files].map(([file,sha256],i) => ({
    file, sha256, deployment:'deployment-one', status:200,
    requested:site+(i===0?entry:'/'+file), final:site+(i===0?entry:'/'+file),
    mime:['text/html; charset=utf-8','text/javascript','application/json','application/javascript','text/css'][i],
    use:i===2?'probe':'loaded',
  }))
  return {record:'publish-proof', deployment:'deployment-one', revision:'1'.repeat(40), build:'release-one',
    site, approvedOrigins:[site], project, servedProject:project, entry:site+entry, landed:site+entry, resources}
}
const who = (tenant,person) => ({tenant, person, session:person+'-cold'})
function opened(tenant,person) {
  const scope=who(tenant,person)
  return {
    ...scope, project, release, node:'orders', scene:'tickets',
    menu:{...scope, record:'menu-'+person, project, release, node:'orders', scene:'tickets', target:'orders-page', allowed:true},
    page:{...scope, record:'page-'+person, project, release, node:'orders', scene:'tickets', target:'orders-page', loaded:true},
    query:{...scope, record:'read-'+person, project, release, node:'orders', scene:'tickets', success:true},
  }
}
function member(){
  const scope=who('A','member')
  return {...opened('A','member'), member:{record:'member-grant',tenant:'A',person:'member',ordinary:true,approved:true}, cold:true,
    config:{...scope,record:'enterprise-read',view:'tenantEnterprise',enterpriseKey:'A',defaultApplicationId:'X',readable:true},
    catalog:{...scope,record:'exact-catalog',project:'X',visible:true,available:true}}
}
function work(){
  const party = (tenant,person) => ({
    ...opened(tenant,person),
    grant:{record:'use-'+tenant,tenant,project,release,active:true},
    enablement:{record:'setup-'+tenant,tenant,project,release,enterpriseConfig:'enterprise-'+tenant,
      applicationConfig:'app-'+tenant,componentVersion:'component-one',enabled:true},
    binding:{record:'bind-'+tenant,tenant,project,release,scene:'tickets',source:'db-'+tenant},
    row:{...who(tenant,person),queryRecord:'read-'+person,key:'K',source:'db-'+tenant,readable:true,readOnly:tenant==='A',canDispatch:tenant==='B'},
  })
  return {project,release,creator:'A',demandTenant:'B',requirement:'r2',
    adoption:{record:'review',creator:'A',demandTenant:'B',project,requirement:'r2'},
    publication:{record:'release',adoptionRecord:'review',project,release,componentVersion:'component-one',queryNode:'orders',
      queryScene:'tickets',dispatchNode:'dispatch',vueVersion:'vue-one'},
    queryNode:'orders',queryScene:'tickets',dispatchNode:'dispatch',vueVersion:'vue-one',
    A:party('A','a1'),B:party('B','b1'),
    dispatch:{...who('B','b1'),record:'dispatch-grant',project,release,node:'dispatch',vueVersion:'vue-one',allowed:true}}
}
function result(name,item) {
  return checkObservations({[name]:item},()=>build).find(step=>step.name===name)
}
test('empty sections cannot be mistaken for observed evidence',()=>{
  assert.equal(checkObservations({},()=>build).filter(s=>s.status==='consistent').length,0)
  for(const item of checkObservations(blankObservations(),()=>build)) assert.equal(item.status,'incomplete')
})
test('matching deployment, member and dual application inputs are independent',()=>{
  const evidence={deployment:served(),defaultApplication:member(),workOrder:work()}
  assert.deepEqual(checkObservations(evidence,()=>build).map(s=>s.status),Array(3).fill('consistent'))
  assert.deepEqual(checkObservations(evidence,()=>{throw Error('private path')}).map(s=>s.status),['blocked','consistent','consistent'])
  assert.equal(result('deployment',served()).probeOnly,true)
})
for(const [name,mutations] of [
  ['deployment',[
    r=>{r.landed=site+'/'},r=>{r.landed=site+'/apps/Y/open'},r=>{r.landed=site+'/apps/%58/open'},
    r=>{r.landed='https://other.invalid/apps/X/open'},
    r=>{r.servedProject='Y'}, r=>{r.entry=r.entry.replace('/X/','/Y/')},
    r=>{r.resources[0].final=site+'/apps/Y/open'}, r=>{r.resources[1].status=404},
    r=>{r.resources[1].use='probe'},r=>{r.resources[1].requested=site+'/js/late.js'},
    r=>{r.resources[2].mime='text/html'},r=>{r.resources[3].sha256='f'.repeat(64)},
    r=>{r.resources[1].final='https://unapproved.invalid/js/index-test.js'},
    r=>{r.resources[1].deployment='older'},r=>{r.resources.push(r.resources[0])},
    r=>{r.resources.pop()}, r=>{r.resources[1].use='rejected'},r=>{r.resources[2].sha256=r.resources[0].sha256},
  ]],
  ['defaultApplication',[
    r=>{r.member.person='other'},r=>{r.member.tenant='B'},r=>{r.member.ordinary=false},r=>{r.member.approved=false},
    r=>{r.cold=false},r=>{r.config.enterpriseKey='B'},r=>{r.config.defaultApplicationId='Y'},
    r=>{r.config.readable=false},r=>{r.catalog.project='Y'},r=>{r.catalog.visible=false},
    r=>{r.menu.person='other'}, r=>{r.menu.allowed=false},r=>{r.page.node='other'},
    r=>{r.page.target='fallback'},r=>{r.query.scene='other'},r=>{r.query.success=false},
    r=>{r.query.session='other'},r=>{r.project=' X '},r=>{delete r.config.defaultApplicationId},
  ]],
  ['workOrder',[
    r=>{r.adoption.requirement='r1'},r=>{r.adoption.creator='B'},r=>{r.adoption.demandTenant='A'},
    r=>{r.publication.adoptionRecord='other'},r=>{r.publication.release='old'},r=>{r.publication.project='Z'},
    r=>{r.publication.vueVersion='old'},r=>{r.publication.queryScene='unrelated'},
    r=>{r.A.row.readOnly=false},r=>{r.B.row.readOnly=true},
    r=>{r.A.enablement.enabled=false},r=>{r.B.enablement.tenant='A'},r=>{r.B.enablement.componentVersion='other'},
    r=>{r.A.enablement.enterpriseConfig=''},r=>{delete r.B.enablement.applicationConfig},
    r=>{r.A.tenant='B'},r=>{r.B.session=r.A.session}, r=>{r.B.project='Y'},r=>{r.B.release='old'},
    r=>{r.A.grant.active=false},r=>{r.B.grant.tenant='A'},r=>{r.B.binding.tenant='A'},
    r=>{r.B.row.source=r.A.row.source},r=>{r.B.row.key='different'},r=>{r.A.row.canDispatch=true},
    r=>{r.B.row.canDispatch=false},r=>{r.B.menu.allowed=false},r=>{r.B.menu.target=''},
    r=>{r.dispatch.person='a1'},r=>{r.dispatch.node='orders'},r=>{r.dispatch.vueVersion='other'},
    r=>{r.B.query.person='a1'},r=>{r.B.row.queryRecord=r.A.query.record},r=>{r.B.row.tenant='A'},
    r=>{r.A.row.readable=false},r=>{r.B.menu.scene='other'},r=>{r.B.query.node='other'},
  ]],
]){
  const make={deployment:served,defaultApplication:member,workOrder:work}[name]
  test(name+' rejects incomplete and inconsistent records without printing supplied values',()=>{
    for(const change of mutations){
      const input=make()
      change(input)
      assert.notEqual(result(name,input).status,'consistent',String(change))
    }
    const input=make()
    input.extra='private-value'
    const report=result(name,input)
    assert.equal(report.status,'blocked')
    assert.ok(!JSON.stringify(report).includes('private-value'))
  })
}

function cli(args, input='') {
  const command = fileURLToPath(new URL('./verify-appworks-delivery.mjs',import.meta.url))
  const result = spawnSync(process.execPath,[command,...args],{input,encoding:'utf8'})
  assert.equal(result.signal,null)
  return result
}

test('the raw input cannot overwrite a conflicting deployment, member or dispatch record',()=>{
  const examples = [
    JSON.stringify({deployment:served()}).replace('"status":200','"status":404,"status":200'),
    JSON.stringify({defaultApplication:member()}).replace('"approved":true','"approved":false,"\\u0061pproved":true'),
    JSON.stringify({workOrder:work()}).replace('"canDispatch":true','"canDispatch":false,"canDispatch":true'),
    '{"workOrder":"private-value","workOrder":'+JSON.stringify(work())+'}',
  ]
  for (const raw of examples) {
    const failed = cli(['--observations','-'],raw)
    assert.equal(failed.status,1)
    assert.equal(failed.stdout,'')
    assert.match(failed.stderr,/重复/)
    assert.ok(!failed.stderr.includes('private-value'))
  }
})

test('one template at a time, partial groups, missing evidence and invalid payloads',()=>{
  const template = cli(['--template','workOrder'])
  assert.equal(template.status,0)
  assert.deepEqual(JSON.parse(template.stdout),{workOrder:blankObservations().workOrder})
  const read = data=>cli(['--observations','-'],data)
  const partial = read('\ufeff'+JSON.stringify({defaultApplication:member()}))
  assert.equal(partial.status,0)
  assert.deepEqual(JSON.parse(partial.stdout).results.map(item=>item.status),['absent','consistent','absent'])
  assert.equal(read(template.stdout).status,2)
  assert.equal(read('{}').status,2)
  const mixed = read(JSON.stringify({deployment:served(),workOrder:work()}))
  assert.equal(mixed.status,1)
  assert.deepEqual(JSON.parse(mixed.stdout).results.map(item=>item.status),['blocked','absent','consistent'])
  for (const raw of ['private-value', '{"private-value":"x"}','{"__proto__":"private-value"}']) {
    const failed = read(raw)
    assert.equal(failed.status,1)
    assert.ok(!(failed.stdout+failed.stderr).includes('private-value'))
  }
  assert.equal(cli(['--template','unknown']).status,1)
})

test('a correct HTML response followed by redirection to the platform is not a project landing',()=>{
  const sample = served()
  sample.landed = site+'/'
  const report = result('deployment',sample)
  assert.equal(report.checked,5)
  assert.equal(report.status,'blocked')
  assert.equal(report.probeOnly,true)
})
test('missing B does not discard independent evidence for A, or authorize dispatch',()=>{
  const sample = work()
  delete sample.B
  delete sample.dispatch
  const report = result('workOrder',sample)
  assert.equal(report.status,'incomplete')
  assert.equal(report.parties.A.status,'consistent')
  assert.equal(report.parties.B.status,'absent')
  sample.A.binding.tenant='B'
  assert.equal(result('workOrder',sample).parties.A.status,'blocked')
})
