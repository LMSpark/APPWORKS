/**
 * @module app:views/features/application/application-function-management/ui/blueprint-state/dev-state-node-form
 * 职责：项目蓝图页选中节点的表单读写门面：以正式节点 DataView 为读取/覆盖来源，提供 blueprintDraft 代理、字段读写许可、已持久化数据空间 ID 与场景绑定待提交状态。
 * 边界：不持有节点数据，不保存、不绕过 BlueprintWorkspaceDataView；字段许可只转述当前 DataView 的 canRead/canWrite 结果。
 * AI用途：排查蓝图节点表单读不到、字段不可写、conid 绑定待保存或 blueprintDraft 代理行为时，用本模块定位。
 */
import { computed, reactive } from 'vue'
import type { ComputedRef, Ref, ShallowRef } from 'vue'
import type * as ProjectBlueprintDomain from '@spark-appworks/spark-project-model'
import type { BlueprintWorkspaceDataView } from '@/platform-adapters/project/blueprint-workspace-dataview'
import type { BlueprintNodeFormData } from '@/platform-adapters/project/blueprint-node-form'
import { NODE_FORM_GROUP_FIELDS, nodeFormGroup } from './dev-state-node-form-fields'

export type DevStateNodeFormOptions = Readonly<{
  projectId: ComputedRef<string>
  selectedNode: ComputedRef<ProjectBlueprintDomain.ProjectBlueprintTreeNodeData | null>
  blueprintWorkspaceDataView: ShallowRef<BlueprintWorkspaceDataView | undefined>
  blueprintDraftRevision: Ref<number>
  externalDataViewRevision: Ref<number>
  refreshBlueprintTreeProjection: () => void
}>

export function createDevStateNodeForm(options: DevStateNodeFormOptions) {
  const { projectId, selectedNode, blueprintWorkspaceDataView, blueprintDraftRevision, externalDataViewRevision, refreshBlueprintTreeProjection } = options
  const emptyDraft: BlueprintNodeFormData = { nodeId: '', parentNodeId: '', projectId: projectId.value, kind: 'unknown', capability: {}, source: {} }

  function readNodeFormTarget():BlueprintNodeFormData{
    void blueprintDraftRevision.value
    const session=blueprintWorkspaceDataView.value
    if(session?.nodeId&&session.nodeId===selectedNode.value?.nodeId){try{return session.nodeData()}catch{/* no node form values until the selected DataView row is valid */}}
    return emptyDraft
  }
  function writeNodeFormSection(section:string,value:unknown):void{
    const session=blueprintWorkspaceDataView.value,node=readNodeFormTarget()
    if(!session?.nodeId||session.nodeId!==node.nodeId||session.projectId!==projectId.value)throw new Error('当前节点 DataView 尚未就绪，不能编辑蓝图字段')
    const next={...node}
    Object.defineProperty(next,section,{value,configurable:true,enumerable:true,writable:true})
    session.updateNodeData(next)
    blueprintDraftRevision.value++;externalDataViewRevision.value++
    refreshBlueprintTreeProjection()
  }
  const nestedFormProxies=new Map<string,object>()
  function nodeFormSectionProxy(section:string):object{
    const existing=nestedFormProxies.get(section);if(existing)return existing
    const proxy=new Proxy({}, {
      get(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);if(group===undefined)return undefined;const value:unknown=Object.getOwnPropertyDescriptor(group,property)?.value;return value},
      set(_target:object,property:PropertyKey,value:unknown){const group=nodeFormGroup(readNodeFormTarget(),section);if(!group)throw new Error(`当前蓝图节点没有 ${section} 配置`);const next=Object.assign({},group,{[property]:value});writeNodeFormSection(section,next);return true},
      deleteProperty(){throw new Error('蓝图节点字段不能直接删除')},
      has(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);return group!==undefined&&Reflect.has(group,property)},
      ownKeys(){const group=nodeFormGroup(readNodeFormTarget(),section);return group===undefined?[]:Reflect.ownKeys(group)},
      getOwnPropertyDescriptor(_target,property){const group=nodeFormGroup(readNodeFormTarget(),section);const descriptor=group===undefined?undefined:Reflect.getOwnPropertyDescriptor(group,property);return descriptor?{...descriptor,configurable:true}:undefined},
    })
    nestedFormProxies.set(section,proxy);return proxy
  }
  const blueprintDraft=reactive(new Proxy(emptyDraft,{
    get(_target,property){const node=readNodeFormTarget(),value:unknown=Reflect.get(node,property,node);return typeof property==='string'&&['capability','navigation','dataSpace','prototype'].includes(property)&&value!==undefined?nodeFormSectionProxy(property):value},
    set(_target,property,value){if(typeof property!=='string'||!['kind','capability','navigation','dataSpace','prototype'].includes(property))throw new Error('蓝图节点身份字段只读');writeNodeFormSection(property,value);return true},
    deleteProperty(_target,property){if(typeof property!=='string'||!['navigation','dataSpace','prototype'].includes(property))throw new Error('蓝图节点身份字段不能删除');writeNodeFormSection(property,undefined);return true},
    has(_target,property){return property in readNodeFormTarget()},
    ownKeys(){return Reflect.ownKeys(readNodeFormTarget())},
    getOwnPropertyDescriptor(_target,property){const node=readNodeFormTarget();const descriptor=Reflect.getOwnPropertyDescriptor(node,property);return descriptor?{...descriptor,configurable:true}:undefined},
  }))
  function blueprintNodeFieldAccess(field:string):Readonly<{read:boolean;write:boolean}>{
    const session=blueprintWorkspaceDataView.value
    if(session!==undefined&&session.nodeId===selectedNode.value?.nodeId)return {read:session.canRead(field),write:session.canWrite(field)}
    return {read:false,write:false}
  }
  /** The designer target is the raw value returned by the formal DataView query. */
  const persistedDataSpaceId = computed(() => {
    void externalDataViewRevision.value
    const session=blueprintWorkspaceDataView.value
    const node=selectedNode.value
    const row=session?.row
    if(!node||!row||session.nodeId!==node.nodeId||session.projectId!==projectId.value
      ||!session.canRead('conid'))return ''
    const raw=row['conid']
    return typeof raw==='string'?raw.trim():''
  })
  /** A staged conid edit fences every designer operation until top-level save/readback. */
  const sceneBindingPending = computed(() => {
    void externalDataViewRevision.value
    const session=blueprintWorkspaceDataView.value
    const node=selectedNode.value
    const row=session?.row
    if(!node||!row||session.nodeId!==node.nodeId||session.projectId!==projectId.value
      ||!session.canRead('conid'))return false
    const raw=row['conid']
    const overlay=session.value('conid')
    const current=overlay===undefined?raw:overlay
    return String(current??'').trim()!==String(raw??'').trim()
  })
  function blueprintNodeFieldsWritable(fields:readonly string[]):boolean{
    const session=blueprintWorkspaceDataView.value
    return session!==undefined&&session.nodeId===selectedNode.value?.nodeId?session.canWriteFields(fields):false
  }
  function blueprintNodeSectionWritable(section:string):boolean{return blueprintNodeFieldsWritable(NODE_FORM_GROUP_FIELDS[section]??[])}

  return {
    blueprintDraft,
    blueprintNodeFieldAccess,
    persistedDataSpaceId,
    sceneBindingPending,
    blueprintNodeFieldsWritable,
    blueprintNodeSectionWritable,
  }
}
