// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest'
import {DataSet,bindDataSetCommandSubmit,bindDataSetReadonlyCommandQuery} from '@spark-appworks/spark-data'
import { LowcodeApi, LowcodeApiError, PlatformAuthResource } from '@/platform-adapters/api'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'

const command=(resourceId:string,fields:readonly string[])=>({resourceType:'command',resourceId,
 columns:[{name:'commandId',type:'string',isPrimaryKey:true},...fields.map(name=>({name,type:'string'}))],
 views:{default:{autoLoad:false,commitMode:'staged',queryConfig:{pagination:'none'}}}})
const R=PlatformAuthResource.resources
const sets:DataSet[]=[]
afterEach(()=>sets.splice(0).forEach(ds=>ds.destroy()))

function fixture(assertCurrent: () => void = () => undefined, api?: LowcodeApi){
 const platform={
  captureAuthenticationScope:()=>()=>true,
  login:vi.fn(async()=>({})),
  listEnterprises:vi.fn(async()=>[{id:'E1',name:'领码科技',shortName:'lingma',shortCode:'LM'}]),
  registerUser:vi.fn(async()=>({raw:{id:'U1'}})),
  registerEnterprise:vi.fn(async()=>({raw:1} as const)),
  sendVerificationCode:vi.fn(async()=>undefined),
 }
 const ds=DataSet.fromJson({scenarioId:'platform-login',tables:{
  EnterpriseCatalog:{resourceType:'logical-view',resourceId:R.enterpriseCatalog,columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'name',type:'string'},{name:'shortName',type:'string'}],
   views:{default:{autoLoad:false,queryConfig:{allPages:true,maxRows:5000}}}},
  LoginRequest:command(R.login,['enterpriseName','account','password','outcome']),
  UserRegistrationRequest:command(R.userRegistration,['enterpriseName','account','displayName','sex','channel','contact','verificationCode','password','confirmPassword','outcome','message']),
  EnterpriseRegistrationRequest:command(R.enterpriseRegistration,['domainKey','englishName','chineseName','chineseShortName','administratorAccount','administratorPassword','channel','verificationAccount','verificationCode','outcome','message']),
  VerificationCodeRequest:command(R.verificationCode,['enterpriseName','channel','account','scene','outcome']),
 }})
 sets.push(ds)
 const resource=new PlatformAuthResource({platform:api?.platform ?? platform,assertCurrent})
 const view=(name:string)=>{const found=ds.getView(name);if(!found)throw Error(name);return found}
 bindDataSetReadonlyCommandQuery(view('EnterpriseCatalog'),resource.enterpriseCatalog(view('EnterpriseCatalog')))
 bindDataSetCommandSubmit(view('LoginRequest'),resource.login(view('LoginRequest')))
 bindDataSetCommandSubmit(view('UserRegistrationRequest'),resource.userRegistration(view('UserRegistrationRequest')))
 bindDataSetCommandSubmit(view('EnterpriseRegistrationRequest'),resource.enterpriseRegistration(view('EnterpriseRegistrationRequest')))
 bindDataSetCommandSubmit(view('VerificationCodeRequest'),resource.verificationCode(view('VerificationCodeRequest')))
 const loaded=new Set<string>()
 const add=async(name:string,data:Record<string,unknown>)=>{
  const target=view(name);if(!loaded.has(name)){loaded.add(name);await target.refresh()}
  const id=target.getPkKey(await target.addRow(data));if(id===undefined)throw Error('missing id')
  return{target,id,save:()=>ds.saveChanges({views:[{tableName:name,viewId:'default',ids:[id]}]})}
 }
 return{platform,view,add}
}
const user={enterpriseName:'lingma',account:'alice',displayName:'Alice',sex:'F',channel:'EMAIL',contact:'a@example.com',verificationCode:'123456',password:'secret1',confirmPassword:'secret1'}

it('loads the public enterprise directory as read-only rows',async()=>{
 const f=fixture(),catalog=f.view('EnterpriseCatalog');await catalog.refresh()
 expect(catalog.rows).toEqual([expect.objectContaining({id:'E1',name:'领码科技',shortName:'lingma'})])
 expect(catalog.fieldAccess(catalog.rows[0]!,'shortName').write).toBe('denied')
})
it('signs in through the platform and keeps neither password nor token in the receipt',async()=>{
 const f=fixture(),{target,id,save}=await f.add('LoginRequest',{enterpriseName:' lingma ',account:'alice',password:'secret1'})
 await save()
 expect(f.platform.login).toHaveBeenCalledWith({enterpriseName:'lingma',account:'alice',password:'secret1'})
 const row=target.rows.find(item=>target.getPkKey(item)===id)
 expect(row).toMatchObject({enterpriseName:'lingma',account:'alice',outcome:'signed-in'});expect(row?.['password']).toBeUndefined()
})
it('keeps an explicit login rejection retryable',async()=>{
 const f=fixture();f.platform.login.mockRejectedValueOnce(new LowcodeApiError(401,'账号或密码错误'))
 const {target,save}=await f.add('LoginRequest',{enterpriseName:'lingma',account:'alice',password:'bad'})
 await expect(save()).rejects.toThrow('账号或密码错误');expect(target.hasUnconfirmedSave).toBe(false)
 await save();expect(f.platform.login).toHaveBeenCalledTimes(2)
})
it('rejects mismatched confirmation and short passwords before any registration request',async()=>{
 const f=fixture()
 await expect((await f.add('UserRegistrationRequest',{...user,confirmPassword:'other11'})).save()).rejects.toThrow('两次密码不一致')
 await expect((await f.add('UserRegistrationRequest',{...user,password:'123',confirmPassword:'123'})).save()).rejects.toThrow('至少 6 位')
 expect(f.platform.registerUser).not.toHaveBeenCalled()
})
it('registers a user, maps the contact by channel, and signs in with the same account',async()=>{
 const f=fixture(),{target,id,save}=await f.add('UserRegistrationRequest',user);await save()
 expect(f.platform.registerUser).toHaveBeenCalledWith(expect.objectContaining({email:'a@example.com',phone:'',displayName:'Alice',sex:'F'}))
 expect(f.platform.login).toHaveBeenCalledWith({enterpriseName:'lingma',account:'alice',password:'secret1'})
 expect(target.rows.find(item=>target.getPkKey(item)===id)).toMatchObject({outcome:'signed-in'})
})
it('reports a registered tenant whose administrator cannot sign in yet',async()=>{
 const f=fixture();f.platform.login.mockRejectedValueOnce(new LowcodeApiError(500,'企业待审核'))
 const {target,id,save}=await f.add('EnterpriseRegistrationRequest',{domainKey:'Acme',englishName:'New App',chineseName:'新应用',chineseShortName:'新应用',
  administratorAccount:'admin',administratorPassword:'secret1',channel:'MOBILE',verificationAccount:'13800000000',verificationCode:'1234'})
 await save()
 expect(f.platform.registerEnterprise).toHaveBeenCalledWith(expect.objectContaining({domainKey:'Acme',phone:'13800000000',email:''}))
 const receipt=target.rows.find(item=>target.getPkKey(item)===id)
 expect(receipt).toMatchObject({domainKey:'Acme',administratorAccount:'admin',outcome:'registered',message:'企业待审核'})
 expect(receipt?.['administratorPassword']).toBeUndefined()
})
const registrationCases = [
 {table:'UserRegistrationRequest',input:user},
 {table:'EnterpriseRegistrationRequest',input:{domainKey:'Acme',englishName:'New App',chineseName:'新应用',chineseShortName:'新应用',
  administratorAccount:'admin',administratorPassword:'secret1',channel:'MOBILE',verificationAccount:'13800000000',verificationCode:'1234'}},
]
it.each(registrationCases)('does not start automatic login after $table loses its original page',async({table,input})=>{
 let current=true
 const f=fixture(()=>{if(!current)throw new Error('PUBLIC_SCENARIO_RELEASED')})
 const register=table==='UserRegistrationRequest'?f.platform.registerUser:f.platform.registerEnterprise
 if (table==='UserRegistrationRequest') f.platform.registerUser.mockImplementationOnce(async()=>{current=false;return {raw:{id:'original'}}})
 else f.platform.registerEnterprise.mockImplementationOnce(async()=>{current=false;return {raw:1}})
 const {save}=await f.add(table,input)
 await expect(save()).rejects.toThrow('PUBLIC_SCENARIO_RELEASED')
 expect(register).toHaveBeenCalledOnce()
 expect(f.platform.login).not.toHaveBeenCalled()
})
it.each(registrationCases)('keeps $table pending without signing in or resending after a timeout',async({table,input})=>{
 const f=fixture()
 const register=table==='UserRegistrationRequest'?f.platform.registerUser:f.platform.registerEnterprise
 register.mockRejectedValueOnce(new Error('timeout'))
 const {target,id,save}=await f.add(table,input)
 await expect(save()).rejects.toThrow('结果未知')
 for(let attempt=0;attempt<2;attempt++){
  await expect(save()).rejects.toThrow('仍未确认')
  expect(target.hasUnconfirmedSaveFor([id])).toBe(true)
 }
 expect(register).toHaveBeenCalledTimes(1)
 expect(f.platform.login).not.toHaveBeenCalled()
})
it('treats an answered registration rejection as an explicit failure',async()=>{
 const f=fixture();f.platform.registerUser.mockRejectedValueOnce(new LowcodeApiError(500,'验证码错误'))
 const {target,id,save}=await f.add('UserRegistrationRequest',user)
 await expect(save()).rejects.toThrow('验证码错误');expect(target.hasUnconfirmedSaveFor([id])).toBe(false)
})
it('sends verification codes repeatedly with the declared scene',async()=>{
 const f=fixture()
 for(let attempt=0;attempt<2;attempt++)await (await f.add('VerificationCodeRequest',{enterpriseName:'lingma',channel:'EMAIL',account:'a@example.com',scene:'REGISTER'})).save()
 expect(f.platform.sendVerificationCode).toHaveBeenCalledTimes(2)
 expect(f.platform.sendVerificationCode).toHaveBeenLastCalledWith({enterpriseName:'lingma',channel:'EMAIL',account:'a@example.com',scene:'REGISTER'})
})

/** 只在内存中排定回执次序，走正式门面与命令提交，禁止其他请求。 */
class RegistrationHttp extends HttpClientBase {
  readonly replies: unknown[] = []
  readonly requests: string[] = []
  readonly bodies: unknown[] = []
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config.url)
    this.bodies.push(config.data)
    if (!this.replies.length) throw Error('Unexpected authentication request')
    return {data: await this.replies.shift(), status: 200, statusText: 'OK', headers: {}}
  }
}

function loginReply(account: string, membership: Record<string, unknown> = {EntId:'E2'}) {
  return {Code:200,Result:{token:'fixture',refreshToken:'fixture-refresh',expire:Date.now()+60000,refreshExpire:Date.now()+120000,
    userinfo:{ROWID:`user-${account}`,LoginName:account,...membership},entinfo:{rowid:'E2',ShortName:'Next'}}}
}

/** 与浏览器使用同一存储合同，先证明后继应用确已选中，再让旧操作返回。 */
function registrationApi(http: RegistrationHttp) {
  const data = new Map<string, string>()
  return new LowcodeApi({http, sessionStorage: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {data.set(key, value)},
    removeItem: key => {data.delete(key)},
  }})
}

it.each([
  {channel:'MOBILE', account:'13800000000', phone:'13800000000', email:''},
  {channel:'EMAIL', account:'owner@example.com', phone:'', email:'owner@example.com'},
])('stops unresolved tenant codes before transport and keeps $channel contact and target separate', async contact => {
  const http = new RegistrationHttp(), f = fixture(undefined, registrationApi(http))
  const recipient = {channel:contact.channel, account:contact.account}
  const unresolved = await f.add('VerificationCodeRequest', {...recipient, scene:'REGISTER_ENT', enterpriseName:'Acme'})
  await expect(unresolved.save()).rejects.toThrow('入驻发码企业')
  expect(http.requests).toHaveLength(0)

  // 独立核对账号发码和已持有验证码的申请。后者不代表真实发码已通过。
  http.replies.push({Code:200}, {Code:200,Result:1}, {Code:400,Message:'企业待审核'})
  const request = await f.add('VerificationCodeRequest', {...recipient, scene:'REGISTER', enterpriseName:'Acme2'})
  expect((await request.save()).success).toBe(true)
  const registration = await f.add('EnterpriseRegistrationRequest', {
    domainKey:'Acme', englishName:'Acme Trading', chineseName:'示例贸易', chineseShortName:'示例',
    administratorAccount:'owner', administratorPassword:'Example7!', channel:contact.channel,
    verificationAccount:contact.account, verificationCode:'123456',
  })
  expect((await registration.save()).success).toBe(true)
  expect(http.requests).toEqual(['/api/message/code/send/public',
    '/api/Ent/AddEnterprise', '/api/LoginAuthority/UserLoginByEnt'])
  expect(http.bodies).toMatchObject([
    {ent:'Acme2', scene:'REGISTER', type:contact.channel, account:contact.account},
    {type:contact.channel, account:contact.account, ent:{ShortName:'Acme', Name:'Acme Trading', ShortCName:'示例',
      entInfoUserPhone:contact.phone, entMailbox:contact.email}},
    {entName:'Acme'},
  ])
})

it.each([0, -1, 2, ['accepted'], [1], {Code:400, Message:'拒绝'}, true, '1'].map(invalidResult => ({invalidResult})))(
  'keeps tenant registration unresolved for a non-single-row service receipt $invalidResult', async ({invalidResult}) => {
    const http = new RegistrationHttp(), api = registrationApi(http)
    http.replies.push({Code:200, Result:invalidResult}, loginReply('Acme'))
    const {target, id, save} = await fixture(undefined, api).add('EnterpriseRegistrationRequest', {
      domainKey:'Acme', englishName:'Acme Trading', chineseName:'示例贸易', chineseShortName:'示例',
      administratorAccount:'owner', administratorPassword:'Example7!', channel:'MOBILE',
      verificationAccount:'13800000000', verificationCode:'123456',
    })

    await expect(save()).rejects.toThrow('结果未知')
    expect(http.requests).toEqual(['/api/Ent/AddEnterprise'])
    expect(api.session.get()).toBeNull()
    expect(target.rows.find(row => target.getPkKey(row) === id)).toMatchObject({domainKey:'Acme'})
    expect(target.hasUnconfirmedSaveFor([id])).toBe(true)
    await expect(save()).rejects.toThrow('仍未确认')
    expect(http.requests).toHaveLength(1)
  },
)

it('requires the selected existing enterprise for account registration', async () => {
  const f = fixture()
  const request = await f.add('VerificationCodeRequest', {scene:'REGISTER', channel:'EMAIL', account:'a@example.com', enterpriseName:' '})
  await expect(request.save()).rejects.toThrow('企业英文简称')
  expect(f.platform.sendVerificationCode).not.toHaveBeenCalled()
})

function tenantRegistration() {
  const registration = registrationCases.find(entry => entry.table === 'EnterpriseRegistrationRequest')
  if (!registration) throw Error('缺少企业申请测试输入')
  return registration
}

/** 一次企业申请仅发一个请求。失败 HTTP 的冲突业务体不能触发登录或解锁重提。 */
class EnterpriseTransportFailure extends RegistrationHttp {
  constructor(private readonly failureBody: unknown, retry: number) {super({retry, retryDelay: 0})}

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    if (config.url !== '/api/Ent/AddEnterprise') return super.executeRequest(config)
    this.requests.push(config.url)
    throw Object.assign(new Error('HTTP 503'), {name: 'RequestError', config, status: 503, response: this.failureBody})
  }
}

it.each([
  {name: '网关失败但业务体称受理', retry: 0, body: {Code: 200, Result: 1}},
  {name: '网关失败但业务体称拒绝', retry: 0, body: {Code: 500, Message: '服务暂时不可用'}},
  {name: '传输配置可重试', retry: 2, body: undefined},
  {name: '没有可解析的业务体', retry: 0, body: undefined},
])('企业入驻仅核原命令，$name', async ({retry, body}) => {
  const http = new EnterpriseTransportFailure(body, retry), api = registrationApi(http)
  const registration = tenantRegistration()
  http.replies.push({Code: 400, Message: '不应进入自动登录'})
  const {target, id, save} = await fixture(undefined, api).add(registration.table, registration.input)
  await expect.soft(save()).rejects.toThrow('结果未知')
  expect.soft(target.hasUnconfirmedSaveFor([id])).toBe(true)
  if (target.hasUnconfirmedSaveFor([id])) await expect(save()).rejects.toThrow('仍未确认')
  expect(http.requests).toEqual(['/api/Ent/AddEnterprise'])
  expect(api.session.get()).toBeNull()
})

it.each(['释放入驻页', '认证变更'])('请求拦截时%s，企业申请零派发', async change => {
  const http = new RegistrationHttp(), api = registrationApi(http)
  let active = true
  http.interceptors.request.use({onRequest: async config => {
    if (config.url === '/api/Ent/AddEnterprise') {
      if (change === '释放入驻页') active = false
      else await api.platform.logout()
    }
    return config
  }})
  const registration = tenantRegistration()
  const {target, id, save} = await fixture(() => {if (!active) throw Error('PUBLIC_SCENARIO_RELEASED')}, api).add(registration.table, registration.input)
  http.replies.push({Code: 200, Result: 1})
  await expect.soft(save()).rejects.toThrow()
  expect.soft(http.requests).toEqual([])
  expect(target.hasUnconfirmedSaveFor([id])).toBe(false)
})

it.each([200.5, 2147483648, -2147483649, 400])('企业注册按服务整数 Code %s 区分拒绝和协议损坏', async code => {
  const http = new RegistrationHttp(), api = registrationApi(http)
  const registration = tenantRegistration()
  const {target, id, save} = await fixture(undefined, api).add(registration.table, registration.input)
  const rejected = code === 400
  http.replies.push({Code: code, Message: '注册校验失败'})
  await expect.soft(save()).rejects.toThrow(rejected ? '注册校验失败' : '结果未知')
  expect.soft(target.hasUnconfirmedSaveFor([id])).toBe(!rejected)
  if (!rejected && target.hasUnconfirmedSaveFor([id])) await expect(save()).rejects.toThrow('仍未确认')
  expect(http.requests).toEqual(['/api/Ent/AddEnterprise'])
})

const nextLogin = {enterpriseName:'Next',account:'next',password:'fixture'}
const selected = {application:{id:'app-next',name:'Next',enterpriseId:'E2'},navigationRootId:'root-next'}

it.each(registrationCases)('preserves the newer login and application when $table returns late',async({table,input})=>{
  const http=new RegistrationHttp(), api=registrationApi(http)
  let release!:()=>void
  const response=new Promise<void>(resolve=>{release=resolve})
  const registrationReceipt = table === 'EnterpriseRegistrationRequest' ? 1 : {accepted:true}
  http.replies.push(response.then(()=>({Code:200,Result:registrationReceipt})),loginReply('next'),loginReply('older'))
  const {target,id,save}=await fixture(undefined,api).add(table,input)
  const pending=save()
  await vi.waitFor(()=>expect(http.requests).toHaveLength(1))
  const current=await api.platform.login(nextLogin)
  api.application.save(selected)
  expect(api.application.get()).toMatchObject(selected)
  release()
  const result=await pending
  expect(result.success).toBe(true)
  expect.soft(api.session.get()).toBe(current)
  expect.soft(api.application.get()).toMatchObject(selected)
  expect.soft(http.requests).toHaveLength(2)
  expect(target.rows.find(r=>target.getPkKey(r)===id)).toMatchObject({outcome:'registered',message:expect.stringContaining('登录状态已变化')})
})

it.each(registrationCases)('does not resume automatic login after logout while $table is pending',async({table,input})=>{
  const http=new RegistrationHttp(), api=registrationApi(http)
  let release!:()=>void
  const response=new Promise<void>(resolve=>{release=resolve})
  const registrationReceipt = table === 'EnterpriseRegistrationRequest' ? 1 : {accepted:true}
  http.replies.push(response.then(()=>({Code:200,Result:registrationReceipt})),loginReply('older'))
  const {target,id,save}=await fixture(undefined,api).add(table,input)
  const pending=save()
  await vi.waitFor(()=>expect(http.requests).toHaveLength(1))
  await api.platform.logout()
  release()
  expect((await pending).success).toBe(true)
  expect(api.session.get()).toBeNull()
  expect(http.requests).toHaveLength(1)
  expect(target.rows.find(r=>target.getPkKey(r)===id)).toMatchObject({outcome:'registered'})
})

it.each([{EntId:'other'}, {EntId:' E2 '}, {EntId:42}])('rejects incompatible membership $EntId before replacing the current application',async membership=>{
  const http=new RegistrationHttp(), api=registrationApi(http)
  http.replies.push(loginReply('next',{}),loginReply('invalid',membership))
  const current=await api.platform.login(nextLogin)
  api.application.save(selected)
  expect(api.application.get()).toMatchObject(selected)
  await expect(api.platform.login({...nextLogin,account:'invalid'})).rejects.toThrow(/企业|EntId/)
  expect(api.session.get()).toBe(current)
  expect(api.application.get()).toMatchObject(selected)
})

it.each(registrationCases)('keeps missing or negative $table receipts pending without automatic login',async({table,input})=>{
  for(const raw of [false,null,undefined,'  ',{},[]]){
    const http=new RegistrationHttp(), api=registrationApi(http)
    http.replies.push({Code:200,Result:raw},loginReply('unexpected'))
    const {target,id,save}=await fixture(undefined,api).add(table,input)
    await expect(save()).rejects.toThrow('结果未知')
    expect(target.hasUnconfirmedSaveFor([id])).toBe(true)
    await expect(save()).rejects.toThrow('仍未确认')
    expect(http.requests).toHaveLength(1)
    expect(api.session.get()).toBeNull()
  }
})

it.each(registrationCases)('does not resend $table on an overflowed response code',async({table,input})=>{
  const http=new RegistrationHttp(), api=registrationApi(http)
  http.replies.push(JSON.parse('{"Code":1e400,"Message":"rejected"}'))
  const {target,id,save}=await fixture(undefined,api).add(table,input)
  await expect(save()).rejects.toThrow('结果未知')
  expect(target.hasUnconfirmedSaveFor([id])).toBe(true)
  await expect(save()).rejects.toThrow('仍未确认')
  expect(http.requests).toHaveLength(1)
  expect(api.session.get()).toBeNull()
})
