/**
 * @module @spark-appworks/spark-project-model:page/page-tool
 * 职责：把正式 ProjectToolFile DataView 投影为页面工具定义，并将工具编辑直接写入绑定视图。
 * 边界：不持有独立正文草稿、保存基线或撤销历史；未绑定视图时只读。
 * AI用途：编辑工具定义时定位到当前 pageId 的正式文件 DataView。
 */
import {getSparkNodeChildren, SparkNodeTree} from '@spark-appworks/spark-data'
import type {DataRow, DataView, SparkNode} from '@spark-appworks/spark-data'
import {ProjectToolResource} from '../page-tool/project-tool-resource'
import {parseRuleText, serializeRuleTree} from './page-file'
import {PAGE_TOOL_FILE_NAMES, type PageToolFileName} from './page-file'

/** 创建独立页面工具的稳定 pageId；不包含蓝图节点身份或运行数据。 */
export type PageToolOptions=Readonly<{
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  pageId:string
}>
/** 内置工具的三份原始文本。空脚本和空样式须由页面显式提供。 */
type BundledPageFiles = Readonly<{
  /** rule.json 的原文，按页面节点规则解析。 */
  rule: string
  /** script.js 的原文，装载时不执行。 */
  script: string
  /** style.css 的原文，样式作用域由调用实例隔离。 */
  style: string
}>
/** 三文件编译输出，供一次页面调用物化；场景视图配置由场景文件独立提供。 */
export type PageToolDefinition=Readonly<{
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  pageId:string;
  /** 描述组件、绑定和动作的规则树。 */
  rule:SparkNode[];
  /** 仅编排该工具所需的业务逻辑。 */
  script:string|undefined;
  /** 当前工具的样式文本。 */
  css:string|undefined
}>
/** 绑定一个文件视图时注入的宿主有效性检查与编辑通知，写入前仍核对原行和字段许可。 */
export type PageToolFileBindingOptions=Readonly<{
  /** 检查调用仍属于原实例和执行域，失效即中止。 */
  assertCurrent?:()=>void;
  /** 文件内容变化后通知绑定方。 */
  onChanged?:()=>void
}>
type FileBinding=Readonly<{view:DataView;signature:string;source:symbol;assertCurrent:()=>void;onChanged:()=>void}>
/** 脚本或样式的只读访问面，文本和未保存状态取自同一工具文件。 */
type PageTextProjection=Readonly<{
  /** 对应本次编辑、预览或写入的文件正文。 */
  readonly text:string;
  /** 检查当前内容是否含尚未确认的修改。 */
  readonly isDirty:boolean;
  /** 取得当前编辑版本的完整文本。 */
  getText():string
}>
/** 规则文件的只读节点投影，提供根、子节点、树和对应文件的编辑状态。 */
type PageRuleProjection=Readonly<{
  /** 规则树的根节点。 */
  readonly root:SparkNode;
  /** 规则树根节点下的直接组件。 */
  readonly children:SparkNode[];
  /** 检查当前内容是否含尚未确认的修改。 */
  readonly isDirty:boolean;
  /** 读取当前页面的组件规则树。 */
  getTree():SparkNodeTree
}>

/** 页面工具只投影正文；编辑状态与提交状态均由正式 ProjectToolFile DataView 持有。 */
export class PageTool{
  /** 定位页面工具及其文件的标识，独立于调用实例。 */
  readonly pageId:string
  /** 页面工具的组件规则投影。 */
  readonly rule:PageRuleProjection
  /** 页面工具的编排脚本文本投影。 */
  readonly script:PageTextProjection
  /** 当前工具按实例加载的样式内容。 */
  readonly style:PageTextProjection
  readonly #projections=new Map<PageToolFileName,string>()
  readonly #unreadableProjections=new Set<PageToolFileName>()
  readonly #bindings=new Map<PageToolFileName,FileBinding>()
  #loaded=false
  #ruleProjection:{text:string;tree:SparkNodeTree}|undefined

  /** 校验工具 ID 并初始化空白三文件投影，只有绑定文件 DataView 后才能编辑。 */
  constructor(options:PageToolOptions){
    const id=options.pageId.trim()
    if(!id)throw new Error('页面工具缺少 pageId')
    this.pageId=id
    this.#projections.set('rule.json','[]')
    this.#projections.set('script.js','')
    this.#projections.set('style.css','')
    this.rule={
      get root(){return thisTool.ruleRoot()},
      get children(){return getSparkNodeChildren(structuredClone(thisTool.ruleRoot().children))},
      get isDirty(){return thisTool.isFileDirty('rule.json')},
      getTree(){return thisTool.getNodeTree()},
    }
    const thisTool=this
    this.script=this.createTextProjection('script.js')
    this.style=this.createTextProjection('style.css')
  }

  /** 只为宿主随包提供的三文件创建独立投影。缺件或规则损坏时不交付工具，不替代配置页发布核验。 */
  static fromBundledFiles(pageId: string, files: BundledPageFiles): PageTool {
    const tool = new PageTool({pageId})
    const texts: Record<PageToolFileName, string> = {
      'rule.json': files.rule, 'script.js': files.script, 'style.css': files.style,
    }
    for (const name of PAGE_TOOL_FILE_NAMES) {
      const text = texts[name]
      if (typeof text !== 'string') throw new Error(`页面工具 ${tool.pageId} 缺少 ${name} 正文`)
      tool.hydrateFileText(name, text)
    }
    tool.markLoaded()
    return tool
  }

  /** 检查本次调用所需内容是否已装入。 */
  get isLoaded():boolean{return this.#loaded}
  /** 将工具标记为已完成加载。 */
  markLoaded():void{this.#loaded=true}
  /** 撤销当前工具的加载标记。 */
  markUnloaded():void{this.#loaded=false}

  /** 装载只读投影文本；绑定视图时所有读取仍以 DataView 当前行及编辑覆盖为准。 */
  hydrateFileText(name:PageToolFileName,text:string):void{
    if(name==='rule.json')parseRuleText(text)
    this.#projections.set(name,text)
    this.#unreadableProjections.delete(name)
    if(name==='rule.json')this.#ruleProjection=undefined
  }

  /** 将明确 page/file 的已查询 DataView 绑定为唯一编辑入口。 */
  bindFileDataView(name:PageToolFileName,view:DataView,options:PageToolFileBindingOptions={}):void{
    const signature=this.bindingSignature(view,name)
    const current=this.#bindings.get(name)
    // 同源重读可以更新宿主回调，真正解绑后再装配必须产生新来源。
    const source=current?.view===view && current.signature===signature ? current.source : Symbol()
    const binding:FileBinding={view,signature,source,assertCurrent:options.assertCurrent??(()=>undefined),onChanged:options.onChanged??(()=>undefined)}
    const located=this.locate(binding,name)

    if(current!==undefined&&current.view!==view&&!current.view.destroyed){
      if(current.view.hasUnconfirmedSave||current.view.hasEditingChanges()||current.view.dirtyTracking.hasPendingChanges())
        throw new Error('PAGE_TOOL_FILE_BINDING_PENDING: 旧文件视图仍有未确认修改')
    }
    const baseline=view.dirtyTracking.getOriginal(located.id)??located.row
    if(view.fieldAccess(located.row,'text').read!=='visible'||typeof baseline['text']!=='string')
      throw new Error('PAGE_TOOL_FILE_FIELD_HIDDEN: 正式文件文本字段当前不可读')
    this.#bindings.set(name,binding)
    this.#projections.set(name,baseline['text'])
    this.#unreadableProjections.delete(name)
    if(name==='rule.json')this.#ruleProjection=undefined
  }

  /** 卸载已清洁的 DataView owner；保留最后正文作为只读投影。 */
  unbindCleanFileDataViews():void{
    for(const [name,binding]of this.#bindings){
      if(binding.view.destroyed)throw new Error('PAGE_TOOL_FILE_VIEW_DESTROYED: 已销毁视图不能证明文件编辑状态清洁')
      if(!binding.view.hasUnconfirmedSave&&!binding.view.hasEditingChanges()&&!binding.view.dirtyTracking.hasPendingChanges()){
        // 已确认无待办时，即便原查询失效也要解除绑定。无法证明来源时清除旧正文。
        let text:string|undefined
        try{
          binding.assertCurrent()
          binding.view.captureReadResult()
          const {row,id}=this.locate(binding,name)
          if(['fileKey','pageId','fileName','versionId','text'].every(field=>binding.view.fieldAccess(row,field).read==='visible')){
            const baseline=binding.view.dirtyTracking.getOriginal(id)??row
            if(typeof baseline['text']==='string')text=baseline['text']
          }
        }catch{ /* 宿主、原查询或工作行已失效，禁止保留投影。 */ }
        if(text===undefined){
          this.#projections.delete(name)
          this.#unreadableProjections.add(name)
        }else{
          this.#projections.set(name,text)
          this.#unreadableProjections.delete(name)
        }
        this.#bindings.delete(name)
      }
    }
    this.#ruleProjection=undefined
  }

  /** 按文件名取得对应的工具内容。 */
  getFileText(name:PageToolFileName):string{
    const binding=this.#bindings.get(name)
    if(binding!==undefined){
      if(binding.view.destroyed)throw new Error('PAGE_TOOL_FILE_VIEW_DESTROYED: 文件 DataView 已释放，不能读取旧编辑态')
      const located=this.tryLocate(binding,name)
      if(located){
        if(binding.view.fieldAccess(located.row,'text').read!=='visible')throw new Error('PAGE_TOOL_FILE_FIELD_HIDDEN: 正式文件文本字段当前不可读')
        const text=(binding.view.getEditingRow(located.id)??located.row)['text']
        if(typeof text!=='string')throw new Error('PAGE_TOOL_FILE_VIEW_TEXT: 正式文件行缺少有效文本字段')
        return text
      }
      throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 绑定文件目标已不再位于其查询结果中')
    }
    if(this.#unreadableProjections.has(name))throw new Error('PAGE_TOOL_FILE_FIELD_HIDDEN: 正式文件文本字段当前不可读')
    return this.#projections.get(name)??''
  }

  /** 每次编辑同步写入 DataView editing overlay；未绑定的 PageTool 只读。 */
  setFileText(name:PageToolFileName,text:string):void{
    if(name==='rule.json')parseRuleText(text)
    const binding=this.#requireBinding(name),located=this.locate(binding,name)
    binding.assertCurrent()
    if(typeof located.row['text']!=='string')throw new Error('PAGE_TOOL_FILE_VIEW_TEXT: 正式文件行缺少文本字段')
    this.assertFileEditable(binding.view,located.row)
    binding.view.updateEditingValue(located.id,'text',text)
    if(name==='rule.json')this.#ruleProjection=undefined
    binding.onChanged()
  }

  private assertFileEditable(view:DataView,row:DataRow):void{
    const access=view.fieldAccess(row,'text')
    if(access.read!=='visible'||access.write!=='allowed'||view.editActionState(row)!=='enabled')
      throw new Error('PAGE_TOOL_FILE_FIELD_DENIED: 正式文件文本字段或编辑动作当前不可用')
  }

  /** 固定审查所用文件视图和原行，允许同一来源上的人工修改和宿主回调更新。读写许可由调用时另验。 */
  captureFileReviewSource(name:PageToolFileName,view:DataView):()=>boolean{
    const binding=this.#bindings.get(name)
    if(binding?.view!==view)return ()=>false
    const {row}=this.locate(binding,name)
    return ()=>this.#bindings.get(name)?.source===binding.source && !view.destroyed && view.rows.includes(row)
  }

  /** 在异步编辑前固定原查询、绑定和草稿。只读投影与待核提交不能在等待期间转为本次编辑来源。 */
  captureFileEditSource(name:PageToolFileName):()=>boolean{
    const binding=this.#bindings.get(name)
    if(!binding||binding.view.hasUnconfirmedSave)return ()=>false
    const dirty=this.isFileDirty(name)
    const matches=this.captureFileDelivery(name)
    return ()=>this.#bindings.get(name)===binding && !binding.view.hasUnconfirmedSave
      && matches() && this.isFileDirty(name)===dirty
  }

  /** 新提交固定原查询和待交付草稿，派发前复核写权。草稿撤回或替换返回 false，待核回执只核原次。 */
  captureFileDelivery(name:PageToolFileName):()=>boolean{
    const binding=this.#requireBinding(name)
    const {row,id}=this.locate(binding,name)
    const assertQuery=binding.view.captureReadResult()
    const view=binding.view
    const pending=!view.hasUnconfirmedSave && (view.hasEditingChanges(id)||view.dirtyTracking.hasPendingChanges(id))
    const matches=pending ? view.dataSet?.capturePendingRowDraft(view,id) : undefined
    return ()=>{
      binding.assertCurrent()
      assertQuery()
      const current=this.locate(binding,name)
      if(this.#bindings.get(name)!==binding||current.row!==row||current.id!==id)
        throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 交付文件绑定或原查询行已变化')
      if(pending){
        if(!matches?.())return false
        this.assertFileEditable(view,row)
      }
      return true
    }
  }

  /** 仅列出有本地修改的文件。 */
  getDirtyFileNames():PageToolFileName[]{return PAGE_TOOL_FILE_NAMES.filter(name=>this.isFileDirty(name))}
  /** 检查指定文件是否有待保存修改。 */
  isFileDirty(name:PageToolFileName):boolean{
    const binding=this.#bindings.get(name)
    if(binding===undefined)return false
    if(binding.view.destroyed)throw new Error('PAGE_TOOL_FILE_VIEW_DESTROYED: 文件 DataView 已释放，不能读取旧编辑态')
    const located=this.locate(binding,name)
    return binding.view.hasUnconfirmedSave||binding.view.hasEditingChanges(located.id)
      ||binding.view.dirtyTracking.hasPendingChanges(located.id)
  }
  /** 检查当前内容是否含尚未确认的修改。 */
  isDirty():boolean{return this.getDirtyFileNames().length>0}

  /** 当前工具持有的组件节点树。 */
  get nodeTree():SparkNodeTree{return this.getNodeTree()}
  /** 返回从 DataView 当前文本解析的独立快照；修改快照不会改写视图。 */
  getNodeTree():SparkNodeTree{
    const text=this.getFileText('rule.json')
    if(this.#ruleProjection?.text!==text)this.#ruleProjection={text,tree:SparkNodeTree.fromJson(parseRuleText(text))}
    return SparkNodeTree.fromJson(structuredClone(this.#ruleProjection.tree.root))
  }

  /** 在临时树上完成一次结构编辑，仅在原查询、草稿和规则正文仍一致时写回同一 DataView。 */
  async editNodeTree(run:(tree:SparkNodeTree)=>void|Promise<void>):Promise<void>{
    const binding=this.#requireBinding('rule.json')
    const matchesSource=this.captureFileEditSource('rule.json')
    if(!matchesSource())throw new Error('PAGE_TOOL_FILE_TREE_STALE: 规则文件缺少可编辑的原稿')
    const before=this.getFileText('rule.json')
    const tree=this.getNodeTree()
    const originalTreeShape=JSON.stringify(tree.root)
    await run(tree)
    binding.assertCurrent()
    if(!matchesSource()||this.getFileText('rule.json')!==before)
      throw new Error('PAGE_TOOL_FILE_TREE_STALE: 规则文件在树编辑期间已变化')
    if(JSON.stringify(tree.root)===originalTreeShape)return
    const editedTreeText=serializeRuleTree(tree.root)
    this.setFileText('rule.json',editedTreeText)
  }

  /** 未装载时拒绝输出定义；返回 DataView 投影，不附带独立文件状态。 */
  toDefinition():PageToolDefinition{
    if(!this.#loaded)throw new Error(`页面工具 ${this.pageId} 尚未加载`)
    const rule=this.rule.children,script=this.getFileText('script.js'),style=this.getFileText('style.css')
    return {pageId:this.pageId,rule,script:script.trim()?script:undefined,css:style.trim()?style:undefined}
  }

  private ruleRoot():SparkNode{
    const text=this.getFileText('rule.json')
    if(this.#ruleProjection?.text!==text)this.#ruleProjection={text,tree:SparkNodeTree.fromJson(parseRuleText(text))}
    return structuredClone(this.#ruleProjection.tree.root)
  }
  private createTextProjection(name:'script.js'|'style.css'):PageTextProjection{
    const tool=this
    return {get text(){return tool.getFileText(name)},get isDirty(){return tool.isFileDirty(name)},getText(){return tool.getFileText(name)}}
  }
  #requireBinding(name:PageToolFileName):FileBinding{
    const binding=this.#bindings.get(name)
    if(binding===undefined||binding.view.destroyed)throw new Error('PAGE_TOOL_FILE_VIEW_REQUIRED: 文件编辑必须绑定正式 DataView')
    return binding
  }
  private bindingSignature(view:DataView,name:PageToolFileName):string{
    const context=view.queryContext
    if(view.destroyed||view.tableName!=='ProjectToolFile'||view.dataTable?.resourceType!=='file'
      ||view.dataTable.resourceId!==ProjectToolResource.resources.ProjectToolFile||view.dataTable.modelBinding
      ||view.dataSet?.destroyed||!view.dataSet?.scenarioId)throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 只能绑定存活的正式 ProjectToolFile DataView')
    if(context['pageId']!==this.pageId||context['fileName']!==name||context['versionId']!==''
      ||typeof context['appId']!=='string'||!context['appId'].trim())throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 文件视图必须绑定明确工作文件 app/page/file')
    return JSON.stringify([view.dataSet.scenarioId,view.tableName,view.viewId,context['appId'],context['pageId'],context['fileName'],context['versionId']])
  }
  private locate(binding:FileBinding,name:PageToolFileName):{row:DataRow;id:string|number}{
    if(binding.view.destroyed||this.bindingSignature(binding.view,name)!==binding.signature)throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 文件视图目标或生命周期已变化')
    const matches=binding.view.rows.filter(row=>row['pageId']===this.pageId&&row['fileName']===name)
    if(matches.length!==1)throw new Error(`PAGE_TOOL_FILE_VIEW_IDENTITY: ${this.pageId}/${name} 未唯一绑定到正式文件行`)
    const row=matches[0]
    if(!row)throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 文件DataView行不存在')
    const id=binding.view.getPkKey(row)
    if(row['versionId']!=='')throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: PageTool 只能绑定工作文件版本')
    if(typeof row['text']!=='string')throw new Error('PAGE_TOOL_FILE_VIEW_TEXT: 正式文件行缺少有效文本字段')
    if(id===undefined)throw new Error('PAGE_TOOL_FILE_VIEW_IDENTITY: 文件DataView行缺少稳定身份')
    return {row,id}
  }
  private tryLocate(binding:FileBinding,name:PageToolFileName):{row:DataRow;id:string|number}|undefined{
    try{return this.locate(binding,name)}catch{return undefined}
  }

  /** 校验 AI 工作文件仍可从本工具的三个正式视图读取。预览文本不能替代工作文件。 */
  checkPageFileInventory():true|string{
    if(!this.isLoaded)return '页面工具尚未加载'
    for(const name of PAGE_TOOL_FILE_NAMES){
      const binding=this.#bindings.get(name)
      if(!binding||binding.view.destroyed)return `${name} 缺少有效工作文件视图`
      if(binding.view.mutating||binding.view.hasUnconfirmedSave)return `${name} 仍有写入待确认`
      binding.assertCurrent()
      this.getFileText(name)
    }
    return true
  }

  /** 在当前三文件上解析候选，允许未提交编辑。引用核验、人工接受和正式发布由宿主分别办理。 */
  checkPageCandidate():true|string{
    const files=this.checkPageFileInventory()
    if(files!==true)return files
    this.toDefinition()
    return true
  }
}
