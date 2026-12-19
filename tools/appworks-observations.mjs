/**
 * 对照发布记录与获准会话的脱敏观察，不联网、不读取凭据、不签发权限。
 * 同一处原键须使用同一个脱敏标签。标签仅用于相等性比较。
 */
const scope = {tenant:'', person:'', session:''}
const page = {...scope, record:'', project:'', release:'', node:'', scene:''}
const opening = {
  ...scope, project:'', release:'', node:'', scene:'',
  menu:{...page, target:'', allowed:null},
  page:{...page, target:'', loaded:null},
  query:{...page, success:null},
}
const party = {
  ...opening,
  grant:{record:'', tenant:'', project:'', release:'', active:null},
  enablement:{record:'',tenant:'',project:'',release:'',enterpriseConfig:'',applicationConfig:'',componentVersion:'',enabled:null},
  binding:{record:'', tenant:'', project:'', release:'', scene:'', source:''},
  row:{...scope, queryRecord:'', key:'', source:'', readable:null, readOnly:null, canDispatch:null},
}
const response = {deployment:'', file:'', requested:'', final:'', status:0, mime:'', use:'', sha256:''}
const sections = {
  deployment:{
    record:'', deployment:'', revision:'', build:'', site:'', approvedOrigins:[''],
    project:'', servedProject:'', entry:'', landed:'', resources:[response],
  },
  defaultApplication:{
    ...opening, member:{record:'',tenant:'',person:'',ordinary:null,approved:null}, cold:null,
    config:{...scope, record:'', view:'', enterpriseKey:'', defaultApplicationId:'', readable:null},
    catalog:{...scope, record:'', project:'', visible:null, available:null},
  },
  workOrder:{
    project:'', release:'', creator:'', demandTenant:'', requirement:'',
    adoption:{record:'',creator:'',demandTenant:'',project:'',requirement:''},
    publication:{record:'',adoptionRecord:'',project:'',release:'',componentVersion:'',queryNode:'',queryScene:'',dispatchNode:'',vueVersion:''},
    queryNode:'', queryScene:'', dispatchNode:'', vueVersion:'', A:party, B:party,
    dispatch:{...scope, record:'', project:'', release:'', node:'', vueVersion:'', allowed:null},
  },
}

/** 可独立填写的空白结构。没有通过值、授权默认值或样本数据。 */
export function blankObservations() {
  return JSON.parse(JSON.stringify(sections))
}

class ObservationIssue extends Error {
  constructor(message, status='blocked') {
    super(message)
    this.status = status
  }
}

function requireMatch(condition, message) {
  if (!condition) throw new ObservationIssue(message)
}

function missing(path) {
  throw new ObservationIssue(path+' 缺少依据', 'incomplete')
}

// 只打印已知字段路径，不回显原值、任意扩展字段或底层文件异常。
function checkShape(shape, value, path) {
  if (value === undefined || value === null || value === '') missing(path)
  if (Array.isArray(shape)) {
    requireMatch(Array.isArray(value), path+' 应为数组')
    if (!value.length) missing(path)
    value.forEach((item,i)=>checkShape(shape[0],item,path+'['+i+']'))
  } else if (shape === null) {
    requireMatch(typeof value === 'boolean',path+' 需明确的是或否')
  } else if (typeof shape === 'object') {
    requireMatch(typeof value === 'object' && !Array.isArray(value),path+' 应为记录')
    requireMatch(Object.keys(value).every(key=>Object.hasOwn(shape,key)),path+' 含未约定字段，请仅交脱敏摘要')
    for (const [key,field] of Object.entries(shape)) {
      if (path === 'workOrder' && ['A','B','dispatch'].includes(key)) continue
      checkShape(field,value[key],path+'.'+key)
    }
  } else if (typeof shape === 'number') {
    requireMatch(Number.isSafeInteger(value),path+' 应为整数')
  } else {
    requireMatch(typeof value === 'string' && value.trim()===value && !/[\p{Cc}]/u.test(value),path+' 标签无效')
  }
}

function same(source, received, fields) {
  for (const key of fields) requireMatch(source[key] === received[key], '交接不一致，核对 '+key)
}

/** 配置、菜单、实际装载及第一次成功的业务读取分别取证，不能用同名标题配对。 */
function checkOpening(item) {
  requireMatch(item.project !== 'homepage','应用目录不能替代业务项目')
  for (const step of [item.menu,item.page,item.query]) {
    same(item,step,['tenant','person','session','project','release','node','scene'])
  }
  requireMatch(item.menu.allowed && item.page.loaded && item.query.success,'个人入口、实际页面或首笔查询未确认')
  same(item.menu,item.page,['target'])
}

function checkDefault(item) {
  same(item,item.member,['tenant','person'])
  requireMatch(item.member.ordinary && item.member.approved && item.cold,'需要普通成员独立冷登录')
  same(item,item.config,Object.keys(scope))
  same(item,item.catalog,Object.keys(scope))
  requireMatch(item.config.view === 'tenantEnterprise' && item.config.enterpriseKey === item.tenant &&
    item.config.readable,'配置须来自本人可读的本企业原行')
  requireMatch(item.config.defaultApplicationId === item.project && item.catalog.project === item.project &&
    item.catalog.visible && item.catalog.available,'默认项目与本人可用目录不一致')
  checkOpening(item)
}

function inspect(check) {
  try {
    return {status:'consistent',...check()}
  } catch (error) {
    if (error instanceof ObservationIssue) return {status:error.status,reason:error.message}
    return {status:'blocked',reason:'地址格式或可信构建未通过复核'}
  }
}

function checkParty(item, name) {
  const side = item[name]
  checkShape(party,side,'workOrder.'+name)
  const isA = name === 'A'
  requireMatch(side.tenant === (isA ? item.creator : item.demandTenant),'启用企业与运行企业不一致')
  same(item,side,['project','release'])
  requireMatch(side.node === item.queryNode && side.scene === item.queryScene,'未进入同版原查询节点和场景')
  for (const evidence of [side.grant,side.enablement,side.binding]) same(side,evidence,['tenant','project','release'])
  requireMatch(side.grant.active && side.enablement.enabled && side.binding.scene === side.scene,
    '缺少有效使用授权、企业启用或场景绑定')
  same(item.publication,side.enablement,['componentVersion'])
  checkOpening(side)
  same(side,side.row,Object.keys(scope))
  requireMatch(side.row.queryRecord === side.query.record && side.row.source === side.binding.source &&
    side.row.readable,'同键样本缺少原查询、来源或可读结果')
  requireMatch(side.row.readOnly === isA && side.row.canDispatch !== isA,'本次查询的分派权限不符合对照要求')
}

/** 分开保留单方启用及查询结果。两边均具备样本才对照原键及分派。 */
function checkWorkOrder(item) {
  const {A,B,dispatch,adoption,publication} = item
  same(item,adoption,['creator','demandTenant','project','requirement'])
  same(item,publication,['project','release','queryNode','queryScene','dispatchNode','vueVersion'])
  requireMatch(publication.adoptionRecord === adoption.record,'发布依据与原需求采纳记录不一致')
  requireMatch(item.creator !== item.demandTenant,'创建企业与需求企业须独立')
  const parties = {}
  for (const name of ['A','B']) {
    parties[name] = Object.hasOwn(item,name) ? inspect(()=>checkParty(item,name)) : {status:'absent'}
  }
  const sides = Object.values(parties)
  if (sides.some(side=>side.status !== 'consistent')) {
    return {parties,status:sides.some(side=>side.status === 'blocked') ? 'blocked' : 'incomplete',
      reason:'两企业尚未同时通过单方核对'}
  }
  const joint = inspect(()=>{
    requireMatch(A.session !== B.session && A.query.record !== B.query.record,'两企业须分别登录并独立查询')
    requireMatch(A.menu.target === B.menu.target && A.row.key === B.row.key && A.row.source !== B.row.source,
      '须在同一目标分别读取两企业独立来源的同键行')
    checkShape(sections.workOrder.dispatch,dispatch,'workOrder.dispatch')
    same(B,dispatch,['tenant','person','session','project','release'])
    requireMatch(item.dispatchNode !== item.queryNode && dispatch.node === item.dispatchNode &&
      dispatch.vueVersion === item.vueVersion && dispatch.allowed,'独立 Vue 分派页或本人入口未对上')
  })
  return {parties,...joint}
}

function resourceUrl(raw) {
  const url = new URL(raw)
  requireMatch(['https:','http:'].includes(url.protocol) && !url.search && !url.hash &&
    !url.username && !url.password,'仅接受去掉账号、查询串和片段的 HTTP(S) 地址')
  return url
}

/** 从已核对的整包取入口所需文件，不预填响应值。 */
export function deploymentFiles({main,references}) {
  return [...new Set(['index.html',main,'dts-class-model/manifest.json',
    ...references.filter(file=>/\.(js|css)$/u.test(file))])]
}

function checkDeployment(item, getBuild) {
  requireMatch(/^[a-f0-9]{40}$/u.test(item.revision),'必须按完整产品提交定位构建')
  const {main,files,references} = getBuild(item.revision)
  const site = resourceUrl(item.site)
  const entry = resourceUrl(item.entry)
  requireMatch(site.origin === item.site && entry.origin === item.site && item.servedProject === item.project &&
    item.project !== 'homepage','生效站点、发布映射或实际项目不一致')
  const approved = new Set([site.origin])
  for (const origin of item.approvedOrigins) {
    requireMatch(resourceUrl(origin).origin === origin,'须明确获准资源源站')
    approved.add(origin)
  }
  const manifest = 'dts-class-model/manifest.json'
  const seen = new Set()
  let probeOnly = false
  for (const observed of item.resources) {
    const {file,sha256,status,use} = observed
    requireMatch(!seen.has(file) && files.has(file),'资源重复或不属于登记构建')
    seen.add(file)
    requireMatch(observed.deployment === item.deployment && status === 200 &&
      sha256 === files.get(file),'资源部署、响应状态或解压后的字节摘要不符')
    const from = resourceUrl(observed.requested)
    const to = resourceUrl(observed.final)
    requireMatch(approved.has(from.origin) && approved.has(to.origin),'资源来源未在发布清单中')
    const mime = observed.mime.split(';',1)[0].trim().toLowerCase()
    if (file === 'index.html') {
      const project = /^\/apps\/([^/]+)(?:\/|$)/u.exec(to.pathname)?.[1]
      requireMatch(from.href === entry.href && to.origin === site.origin && project !== undefined &&
        project === item.project && mime === 'text/html','入口地址、实际项目键或 HTML 类型不符')
    } else {
      requireMatch(from.pathname === '/'+file && to.pathname === '/'+file,'资源地址与登记路径不符，改写需单独核定')
      const compatible = file.endsWith('.js') ? ['application/javascript','text/javascript'].includes(mime)
        : file.endsWith('.css') ? mime === 'text/css'
        : file.endsWith('.json') && mime === 'application/json'
      requireMatch(compatible,'资源类型不符或不在本次检查范围')
    }
    if (file === manifest && use === 'probe') probeOnly = true
    else requireMatch(use === 'loaded','浏览器未实际接纳所报资源')
  }
  for (const name of deploymentFiles({main,references})) {
    if (!seen.has(name)) missing('部署入口或资源 '+name)
  }
  // 入口文档可命中原项目，SPA 守卫仍可能将会话送回平台首页。
  const landed = resourceUrl(item.landed)
  const details = {probeOnly, checked:seen.size}
  if (landed.origin !== site.origin || /^\/apps\/([^/]+)(?:\/|$)/u.exec(landed.pathname)?.[1] !== item.project) {
    return {...details,status:'blocked',reason:'所报资源匹配，浏览器最终未停留在获准原项目'}
  }
  return details
}

/** 各组不互相授信。这里只比较交来的记录，记录的真实性及完整性仍须由原责任方确认。 */
export function checkObservations(evidence, getBuild) {
  requireMatch(evidence && typeof evidence === 'object' && !Array.isArray(evidence) &&
    Object.keys(evidence).every(key=>Object.hasOwn(sections,key)),'请按模板提供脱敏记录')
  const checks = {deployment:checkDeployment,defaultApplication:checkDefault,workOrder:checkWorkOrder}
  return Object.entries(checks).map(([name,check])=>{
    if (!Object.hasOwn(evidence,name)) return {name,status:'absent'}
    const report = inspect(()=>{
      checkShape(sections[name],evidence[name],name)
      return check(evidence[name],getBuild)
    })
    return {name,...report}
  })
}
