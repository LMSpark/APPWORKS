<!--
@module app:views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page
职责：按方案装配 Excel 导入树、布局、字段映射和增强规则。
边界：分表处理编辑及未确认结果，结构变更由原命令协调。
AI用途：按目标方案定位映射和布局，先处理原表未提交输入再切换节点。
-->
<template>
  <section class="structured-editor-page">
    <p v-if="loading" role="status">正在读取设计…</p>
    <p v-if="!removal && (error || queryError)" role="alert">{{ error || queryError }}</p>
    <p v-if="missing" role="alert">当前方案不存在</p>
    <p v-if="unconfirmed" role="status">存在尚未确认的保存结果，请通过原保存入口核验。</p>
    <p v-if="recoveryNotice" role="status">{{ recoveryNotice }}</p>
    <RendererButton v-if="importOrder && treeHost?.canSubmit()" label="按原方案正式导入" :disabled="busy" @click="treeHost?.submit()" />
    <SparkPageRenderer v-if="ready && validTarget && treeRuntime && treeHost" :page-runtime="treeRuntime"
      :route-snapshot="routeSnapshot" :host="treeHost" />
  </section>
</template>

<script setup lang="ts">
import {capturePageRoute} from '@spark-appworks/spark-component'
import {computed, onBeforeUnmount, ref, shallowRef, watch} from 'vue'
import {onBeforeRouteLeave, onBeforeRouteUpdate, useRoute} from 'vue-router'
import {buildDataViewKey, RequestState, type DataSet, settleViewSave} from '@spark-appworks/spark-data'
import {NativePageRuntimeSession, useSystemPageDirtySource} from '@spark-appworks/spark-app'
import {parseJsonDocument} from '@spark-appworks/spark-json-document'
import {validateJson} from '@/views/features/data-platform/json-text-shared'
import {PageTool,type PageRuntime} from '@spark-appworks/spark-project-model'
import treeRule from './design-tool/rule.json?raw'
import treeScript from './design-tool/script.js?raw'
import treeStyle from './design-tool/style.css?raw'
import * as SparkComponent from '@spark-appworks/spark-component'
import type {ExcelImportInput} from '@spark-appworks/spark-batch'
import {submitExcelImport,type ExcelImportOrder} from '@/platform-adapters/resources/semi-structured/excel-import/import-command'
import {captureExcelInputScope, reviewExcelInput} from '@/platform-adapters/resources/semi-structured/excel-import/input-review'
import {LowcodeExcelImport} from '@/platform-adapters/resources/semi-structured/excel-import/resource'
import {resolveExecutionProjectId} from '@/platform-adapters/application-access/application-scope'
import {ExcelConfigurationEdit} from '@/platform-adapters/resources/semi-structured/excel-import/configuration-edit'
import {ExcelConfigurationRemoval} from '@/platform-adapters/resources/semi-structured/excel-import/configuration-removal'
import {assertExcelFieldRemoval} from '@/platform-adapters/resources/semi-structured/excel-import/edit-references'
import {readExcelSortFields} from '@/platform-adapters/resources/semi-structured/excel-import/transform/sort-fields'
import {definitionTargetDraftSignature} from '@/platform-adapters/data-space/model-source/data-space-definition-save'
import {ExcelAssociationFields} from '@/platform-adapters/resources/semi-structured/excel-import/association-fields'
import {ExcelFieldReference} from '@/platform-adapters/resources/semi-structured/excel-import/field-reference'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import ExcelTargetDialog from './excel-import-target-dialog.vue'
import ExcelReferenceDialog from './excel-import-reference-dialog.vue'
import ExcelTransformRulesPane from './excel-import-transform-rules-pane.vue'

import ExcelImportSheetLayoutPane from './excel-import-sheet-layout-pane.vue'
import {ExcelPhysicalFieldDirectory} from '@/platform-adapters/resources/semi-structured/excel-import/metadata/physical-fields'
const {PAGE_RUNTIME, RendererButton, SparkPageRenderer, SparkComponentRenderer, useSparkComponent} = SparkComponent
const props = defineProps<{schemeRowid?: string;importOrder?:ExcelImportOrder|undefined}>(), route = useRoute()
const routeSnapshot = computed(() => capturePageRoute(route))
const treeRuntime=shallowRef<PageRuntime>()
const treeHost=shallowRef<ReturnType<typeof makeTreeHost>>()
const rulePane=shallowRef<InstanceType<typeof ExcelTransformRulesPane>>()
const referencePicker=shallowRef<InstanceType<typeof ExcelReferenceDialog>>()
const sourcePicker=shallowRef<InstanceType<typeof ExcelTargetDialog>>()
const layoutPane=shallowRef<InstanceType<typeof ExcelImportSheetLayoutPane>>()
const importConfigId = computed(() => props.schemeRowid ?? (typeof route.query['importConfigId'] === 'string' ? route.query['importConfigId'] : ''))
const navigationProjectId=computed(()=>resolveExecutionProjectId(route.path))
const scene = LowcodeExcelImport.designScenarioId, catalogScene = LowcodeExcelImport.navigationScenarioId
const nodesTable = 'Base_ImportData_Config', fieldsTable = 'Base_ImportData_Field', rulesTable = 'Base_Import_Transform_Rule'
const schemeTable = 'Base_Import_solution'
const key = (table: string) => buildDataViewKey(table, 'default', scene)
const nodesKey = key(nodesTable), fieldsKey = key(fieldsTable), rulesKey = key(rulesTable)
const ruleFieldOptionsKey=buildDataViewKey(fieldsTable,'foreignKeyFields',scene)
const {sparkProvide, sparkRemove, sparkConsume} = useSparkComponent({type: 'excel-import-editor-page'})
const session = new NativePageRuntimeSession({
  provide: () => undefined,
  remove: () => sparkRemove(PAGE_RUNTIME),
})
const dataSet = shallowRef<DataSet>(), catalog = shallowRef<DataSet>(), opening = ref(false), ready = ref(false), acting = ref(false), error = ref(''), revision = ref(0)
const inputs = ref(new Set<string>())
const activeTopTab=ref<string|number>('basic'),activeBottomTab=ref<string|number>('fields')
const sortMode=ref<'rows'|'text'>('rows'),sortDirectory=shallowRef<ExcelPhysicalFieldDirectory>()
const sourceTargetId = ref(''), targetChange = shallowRef<ExcelConfigurationEdit>()
const recoveryNotice = ref('')
const association = shallowRef<ExcelAssociationFields>()
const fieldReference=shallowRef<ExcelFieldReference>()
const targetState = computed(() => {revision.value; return targetChange.value?.getState()})
const targetSaveLabel = computed(() => {
  const state=targetState.value,part=state?.kind==='source'?'目标及字段':state?.kind===fieldsTable?'字段':'配置'
  return state?.dispatched?`核验${part}保存结果`:state?.applyStarted?`重新保存${part}`:`保存${part}`
})
const removal = shallowRef<ExcelConfigurationRemoval>(), removalState = computed(() => {revision.value; return removal.value?.getState()})
let unsubscribers: Array<() => void> = [], generation = 0, active = true
const view = (table: string) => table === schemeTable ? catalog.value?.getView(table, 'editorTarget') : dataSet.value?.getView(table)
const views = computed(() => [...Object.values(dataSet.value?.tables ?? {}).flatMap(table => table.viewList), ...[view(schemeTable)].filter(item => item !== undefined)])
const validTarget = computed(() => {revision.value; const target=view(schemeTable), row=target?.rows[0]; return target?.rows.length === 1 && row !== undefined && target.getPkKey(row) === importConfigId.value})
const loading = computed(() => {revision.value; return opening.value || views.value.some(item => item.requestState === RequestState.Preparing || item.requestState === RequestState.Loading)})
const missing = computed(() => ready.value && !validTarget.value)
const busy = computed(() => acting.value || loading.value)
const unconfirmed = computed(() => {revision.value; return views.value.some(item => item.hasUnconfirmedSave)})
const locked = computed(() => busy.value || unconfirmed.value || !!removal.value || !!fieldReference.value || targetState.value?.applyStarted === true)
const hasPending = computed(() => acting.value || draftPending.value)
const draftPending = computed(() => {revision.value; return !!targetChange.value || !!removal.value || !!fieldReference.value || inputs.value.size > 0 || views.value.some(item => item.hasUnconfirmedSave || item.hasEditingChanges() || item.dirtyTracking.hasPendingChanges())})
useSystemPageDirtySource({get isDirty() {return opening.value || hasPending.value}})
const selectedNode = computed(() => {revision.value; return view(nodesTable)?.currentRow ?? null})
const sortState=computed(()=>{revision.value;return {ready:sortDirectory.value?.ready===true,error:sortDirectory.value?.error??''}})
watch([()=>sortDirectory.value,()=>selectedNode.value,()=>{
  revision.value
  try{
  const nodes=view(nodesTable),row=nodes?.currentRow,id=row?nodes?.getPkKey(row):undefined,editing=id===undefined?undefined:nodes?.getEditingRow(id)
  return JSON.stringify([nodes?.queryContext,nodes?.requestState,...['rowid','schemeid','relatedappid','table'].map(field=>[row?.[field],editing?.[field],row?nodes?.fieldAccess(row,field).read:undefined])])
  }catch{return '排序来源不可读'}
}],()=>{
  const directory=sortDirectory.value
  if(!directory)return
  void directory.load().finally(()=>{if(active&&sortDirectory.value===directory)revision.value++})
  revision.value++
},{flush:'sync'})
const filterTable=computed(()=>{
  revision.value
  const source=view(nodesTable),row=source?.currentRow
  if(!row||source?.fieldAccess(row,'sheetName').read!=='visible')return null
  const id=source.getPkKey(row),name=id===undefined?undefined:source.getEditingRow(id)?.['sheetName']
  if(typeof name!=='string')return null
  return {name:name||'CurrentImportConfig',label:name||'当前列配置'}
})
const currentMapping=computed(()=>{revision.value;return view(fieldsTable)?.currentRow??null})
// 执行模式由根节点决定；子节点的孤立版式不能改变整树的过滤输入范围。
const filterReadOnly=computed(()=>{
  revision.value
  const nodes=view(nodesTable)
  let row=nodes?.currentRow
  if(!nodes||!row)return true
  const seen=new Set<unknown>()
  while(row['pid']!==importConfigId.value){
    if(nodes.fieldAccess(row,'pid').read!=='visible'||seen.has(row['rowid']))return true
    seen.add(row['rowid'])
    row=nodes.rows.find(parent=>parent['rowid']===row?.['pid'])??null
    if(!row)return true
  }
  if(nodes.fieldAccess(row,'pid').read!=='visible'||nodes.fieldAccess(row,'sheet_layout_json').read!=='visible')return true
  const id=nodes.getPkKey(row)
  const enabled=(value:unknown):boolean=>{
    if(value===null||value===undefined||value==='')return false
    if(typeof value!=='string')return true
    try{const layout=parseJsonDocument(value);return Array.isArray(layout)||Boolean(layout['enabled'])}catch{return true}
  }
  return enabled(row['sheet_layout_json'])||enabled(id===undefined?undefined:nodes.getEditingRow(id)?.['sheet_layout_json'])
})
const layoutEnabled = computed(() => {
  revision.value
  const nodes=view(nodesTable),row=nodes?.currentRow,id=row?nodes?.getPkKey(row):undefined
  if(!nodes||!row||id===undefined||nodes.fieldAccess(row,'sheet_layout_json').read!=='visible')return false
  return activeLayout(nodes.getEditingRow(id)?.['sheet_layout_json'])
})
const associationHandlers = computed(() => {
  const owner=association.value,nodeId=selectedNode.value?.['rowid']
  return {parent:(value:unknown,previous:unknown,control:unknown)=>changeAssociation({owner,nodeId,kind:'parentField',value},control),
    foreign:(value:unknown,previous:unknown,control:unknown)=>changeAssociation({owner,nodeId,kind:'foreignKeyField',value},control)}
})
const targetAllowed = computed(() => {revision.value; const nodes=view(nodesTable), row=nodes?.currentRow, id=row?nodes?.getPkKey(row):undefined; return !layoutEnabled.value && id!==undefined && !nodes?.dirtyTracking.isPendingCreate(id) && nodes?.editActionState(row??null)==='enabled'})
const queryError = computed(() => {revision.value; return views.value.find(item => item.tableName !== 'ExcelLayoutPreview' && item.loadingError)?.loadingError?.message ?? ''})
function pending(id: string, editing: boolean): void {if (editing) inputs.value.add(id); else inputs.value.delete(id)}
function pendingPart(prefix: string): boolean {return [...inputs.value].some(id => id.startsWith(prefix + '.'))}
function isUnconfirmed(table: string): boolean {revision.value; return view(table)?.hasUnconfirmedSave === true}
function validateSorted(value:unknown):void{readExcelSortFields(value)}
function activeLayout(value:unknown):boolean {
  if(typeof value!=='string'||!value.trim())return false
  try{const layout=parseJsonDocument(value);return !Array.isArray(layout)&&Boolean(layout['enabled'])}catch{return false}
}
function changeLayout(value:unknown,previous:unknown,control:unknown):void {
  if(control===null||typeof control!=='object'||!('cancel' in control))throw new Error('缺少字段交互控制')
  try{
    validateJson(value)
    const fields=view(fieldsTable)
    if(activeLayout(value)!==activeLayout(previous)&&(fields?.hasEditingChanges()||fields?.dirtyTracking.hasPendingChanges()))throw new Error('请先保存或取消字段修改，再切换相对版式')
    error.value=''
  }catch(cause){control.cancel=true;error.value=cause instanceof Error?cause.message:String(cause)}
}
onBeforeRouteLeave(() => !hasPending.value)
onBeforeRouteUpdate(() => !hasPending.value)
defineExpose({hasPending,busy,unconfirmed,discardChanges:discardAll})
function makeTreeHost(runtime:PageRuntime){
  const assertCurrent=()=>{if(!active||!session.isCurrent(runtime))throw new Error('Excel 设计运行实例已失效')}
  const assertInputScope = captureExcelInputScope()
  const baseline = shallowRef<ExcelImportInput>()
  const summary = ref(''), result = ref(''), changed = ref(false)
  const showIssues = ref(false)
  const previewTarget = shallowRef<typeof selectedNode.value>(null)
  const reviewState = () => ({
    fixed: !!baseline.value, busy: busy.value, preview: layoutEnabled.value,
    issues: showIssues.value && !!baseline.value && !draftPending.value && !queryError.value && previewTarget.value===selectedNode.value,
    disabled: locked.value || draftPending.value || !!queryError.value,
    warning: changed.value && !draftPending.value && (!previewTarget.value || previewTarget.value === selectedNode.value),
    title: draftPending.value ? '请先保存或取消修改，再核对导入输入' : ((!previewTarget.value || previewTarget.value === selectedNode.value) && result.value) || summary.value || '尚未固定待导入工作簿',
    description: (result.value && summary.value ? summary.value + '。' : '') + '固定和复核仅在本地比较工作簿。预检和试算会上传工作簿。试算另发送解析明细与规则，不含引用替换、父键注入和过滤，不执行导入。',
  })
  const submitted = ref(false)
  let fixedOrder: ExcelImportOrder | undefined
  const canSubmit = () => !!baseline.value && !!fixedOrder && fixedOrder === props.importOrder && !submitted.value && !reviewState().disabled
  async function reviewInput(compare: boolean, mode: 'review'|'preview'|'trial'|'submit' = 'review') {
    const trial = mode === 'trial', preview = mode === 'preview' || trial, submit = mode === 'submit'
    const order = props.importOrder
    if (submit && !canSubmit()) return
    if (reviewState().disabled || compare !== !!baseline.value) return
    const selected = selectedNode.value, node = selected?.['rowid']
    if (preview && (!layoutEnabled.value || typeof node !== 'string' || !node)) return
    showIssues.value = false
    previewTarget.value = preview ? selected : null
    const original = baseline.value, schemeId = importConfigId.value
    result.value = ''
    changed.value = false
    await act(schemeTable, async target => {
      const directory = catalog.value, design = dataSet.value, row = target.rows[0]
      if (!directory || !design || !row || !validTarget.value) throw Error('当前导入方案已失效')
      const assertRow = target.captureReadRow(row, ['rowid','templatePath'])
      const check = () => {
        assertCurrent()
        assertInputScope()
        if (order !== props.importOrder || (original && fixedOrder !== order) || (order && order.schemeId !== schemeId)) throw Error('原导入任务已变化')
        order?.assertCurrent()
        if (design.destroyed || directory.destroyed || importConfigId.value !== schemeId || target !== view(schemeTable)
          || (preview && selectedNode.value !== selected) || draftPending.value || queryError.value || baseline.value !== original) throw Error('导入配置已变化，请重新核对')
        assertRow()
      }
      check()
      const service = SparkComponent.consumeRequiredPageService(sparkConsume, 'excel-import-editor-page')
      if (!service.browseFiles) throw Error('当前设计器不支持选择文件')
      const files = await service.browseFiles({title:submit ? '确认选择原工作簿后将正式导入业务数据' : trial ? '上传工作簿并发送当前节点的解析明细与规则试算' : preview ? '上传工作簿并预检当前节点版式' : compare ? '重选工作簿进行复核' : '选择待导入工作簿',accept:'.xls,.xlsx',multiple:false})
      check()
      if (!files.length) return
      const file = files[0]?.file
      if (!file || files.length !== 1) throw Error('请只选择一个工作簿')
      const review = await reviewExcelInput({catalog:directory,design,schemeId,file,original,check,submit,...(order ? {runtime:order} : {}),...(preview && typeof node === 'string' ? {preview:{kind:trial?'trial':'layout',node}} : {})})
      check()
      if (submit) {
        if (!order || !review.prepared) throw Error('未准备原导入命令')
        submitted.value = true
        const reply = await submitExcelImport(order,review.prepared,{scenarioId:scene,uploadName:review.prepared.file.name,check})
        check()
        changed.value = reply.receipt==='failed'
        result.value = reply.message+'，批次未定位，逐行结果待核，禁止重发'
      } else if (!original) {
        fixedOrder = order
        baseline.value = review.baseline
        summary.value = `已固定 ${file.name}，${review.nodes} 个节点、${review.fields} 条映射、${review.rules} 条规则`
      } else if (review.preview) {
        showIssues.value = review.preview.issues
        changed.value = review.preview.warning
        result.value = '版式预检，' + review.preview.summary + '，未执行导入'
      } else {
        changed.value = review.changes.length > 0
        result.value = changed.value ? '发现变化：' + review.changes.join('、') : '上次复核一致'
      }
    })
  }
  return {runtime,assertCurrent,canSubmit,submit:()=>reviewInput(true,'submit'),async invoke(command:string,input:unknown){
    assertCurrent()
    if(command==='excel.design.connect')return {
      reviewState,
      locked:()=>locked.value,selected:()=>!!selectedNode.value,
      treeInert:()=>acting.value||unconfirmed.value||!!targetChange.value||!!removal.value||!!fieldReference.value
        ||pendingPart('nodes')||pendingPart('rules'),
      topTab:()=>activeTopTab.value,
      controls:{
        node:SparkComponentRenderer,transform:ExcelTransformRulesPane,layout:ExcelImportSheetLayoutPane,
        source:ExcelTargetDialog,reference:ExcelReferenceDialog,
      },
      transformProps:()=>({
        ref:rulePane,dataViewKey:rulesKey,fieldOptionsKey:ruleFieldOptionsKey,hasNode:!!selectedNode.value,disabled:locked.value,
        onSessionChange:(value:boolean)=>pending('rules.dialog',value),
      }),
      layoutProps:()=>selectedNode.value ? {
        ref:layoutPane,dataViewKey:nodesKey,disabled:locked.value,beforeChange:changeLayout,
        onSessionChange:(value:boolean)=>pending('nodes.layout',value),
      } : null,
      sourceProps:()=>sourceTargetId.value ? {
        ref:sourcePicker,dataViewKey:nodesKey,recordId:sourceTargetId.value,busy:acting.value,validateTarget:validateSourceTarget,
        onClose:()=>{sourceTargetId.value=''},onConfirm:applyTarget,
      } : null,
      referenceProps:()=>fieldReference.value ? {
        ref:referencePicker,dataViewKey:fieldsKey,reference:fieldReference.value,busy:acting.value,
        onClose:()=>{fieldReference.value=undefined},
      } : null,
      association:()=>association.value ? associationHandlers.value : undefined,
      filter:()=>({readOnly:filterReadOnly.value,table:filterTable.value}),
      setFilterPending:(editing:boolean)=>{if(active&&session.isCurrent(runtime))pending('nodes.filters',editing)},
      sort:()=>({mode:sortMode.value,...sortState.value,options:sortDirectory.value?.dataViewKey,blocked:busy.value||pendingPart('nodes')}),
      setSortPending:(editing:boolean)=>{if(active&&session.isCurrent(runtime))pending('nodes.sorted',editing)},
      removal:()=>({
        open:!!removal.value,fields:removalState.value?.fields,rules:removalState.value?.rules,
        databaseConfirmed:removalState.value?.databaseConfirmed===true,canCancel:removalState.value?.canCancel===true,
        canAccept:removalState.value?.canAcceptCurrent===true,busy:busy.value,unconfirmed:unconfirmed.value,error:error.value||queryError.value,
      }),
      fieldWorkspace:()=>({selected:!!selectedNode.value,layoutEnabled:layoutEnabled.value,activeTab:activeBottomTab.value}),
      mapping:()=>({
        referenceDisabled:locked.value||!!targetChange.value||!currentMapping.value,
        deleteDisabled:locked.value||!!targetChange.value,
        saveLabel:targetChange.value?targetSaveLabel.value:isUnconfirmed(fieldsTable)?'核验字段保存结果':'保存字段',
        saveDisabled:busy.value||!!targetChange.value&&(!targetChange.value.owns(fieldsTable)||targetChange.value.owns(nodesTable)&&pendingPart('nodes')),
        cancelDisabled:busy.value||unconfirmed.value||!!targetChange.value&&(!targetState.value?.canCancel||!targetChange.value.owns(fieldsTable)),
      }),
      nodeCommands:()=>({
        source:targetState.value?.kind==='source',busy:busy.value,
        saveLabel:targetChange.value?targetSaveLabel.value : isUnconfirmed(nodesTable)?'核验配置保存结果':'保存配置',
        saveDisabled:busy.value||!!targetChange.value&&!targetChange.value.owns(nodesTable)||pendingPart('nodes'),
        cancelDisabled:busy.value||unconfirmed.value||!!targetChange.value&&(!targetState.value?.canCancel||!targetChange.value.owns(nodesTable)),
        retry:targetState.value?.canRetry===true,accept:targetState.value?.canAcceptCurrent===true,
        discard:!!targetChange.value&&targetState.value?.applyStarted===true&&targetState.value.canDiscard,
      }),
      validateSorted,
      ruleList:()=>rulePane.value?.state(),
      ruleOperation:()=>rulePane.value?.operation()?.state(),
      ruleEditor:()=>rulePane.value?.editor(),
      layout:()=>layoutPane.value?.state(),
      layoutDocument:()=>layoutPane.value,
      ruleDirection:(value:unknown)=>rulePane.value?.scopeLabel(value)??'',
      ruleRowClick:(row:Parameters<InstanceType<typeof ExcelTransformRulesPane>['rowClick']>[0],column:unknown,event?:Event)=>{
        if(active&&session.isCurrent(runtime))rulePane.value?.rowClick(row,column,event)
      },
      referencePicker:()=>referencePicker.value,
      sourcePicker:()=>sourcePicker.value,
      canOpenTarget:()=>!locked.value&&!targetChange.value&&targetAllowed.value,
      transformSwitch:()=>({
        pending:pendingPart('rules'),busy:busy.value,unconfirmed:unconfirmed.value,
        switchUnconfirmed:isUnconfirmed(schemeTable),
      }),
    }
    if (command === 'excel.design.captureInput' || command === 'excel.design.compareInput') {
      await reviewInput(command === 'excel.design.compareInput')
      return undefined
    }
    if (command === 'excel.design.previewInput' || command === 'excel.design.trialInput') {
      await reviewInput(true, command === 'excel.design.trialInput' ? 'trial' : 'preview')
      return undefined
    }
    if (command === 'excel.design.releaseInput') {
      if (!busy.value) {
        baseline.value = undefined
        showIssues.value = false
        summary.value = result.value = ''
        changed.value = false
      }
      return undefined
    }
    if(command==='excel.design.closeReferencePicker'){referencePicker.value?.close();return undefined}
    if(command==='excel.design.confirmReferencePicker'){await referencePicker.value?.confirm();return undefined}
    if(command==='excel.design.restoreReference'){await referencePicker.value?.restoreCurrent();return undefined}
    if(command==='excel.design.browseReference'){
      if(input==='Table'||input==='View'||input==='Dict')await referencePicker.value?.browse(input)
      return undefined
    }
    if(command==='excel.design.closeSourcePicker'){sourcePicker.value?.close();return undefined}
    if(command==='excel.design.confirmSourcePicker'){sourcePicker.value?.confirm();return undefined}
    if(command==='excel.design.selectTopTab'){
      if(input==='basic'||input==='transform'||input==='layout')activeTopTab.value=input
      return undefined
    }
    if(command==='excel.design.selectFieldTab'){
      if(input==='fields'||input==='dynamicDict')activeBottomTab.value=input
      return undefined
    }
    if(command==='excel.design.diagnoseLayout'){
      if(layoutPane.value?.documentState().canDiagnose)layoutPane.value.diagnose()
      return undefined
    }
    if(command==='excel.design.clearLayout'){
      if(layoutPane.value?.state().canClear)layoutPane.value.clear()
      return undefined
    }
    if(command==='excel.design.createLayout'){
      if(layoutPane.value?.state().canCreate)layoutPane.value.create()
      return undefined
    }
    if(command==='excel.design.saveRuleEditor'){await rulePane.value?.editor()?.save();return undefined}
    if(command==='excel.design.cancelRuleEditor'){rulePane.value?.editor()?.cancel();return undefined}
    if(command==='excel.design.saveRuleOperation'){await rulePane.value?.operation()?.save();return undefined}
    if(command==='excel.design.cancelRuleOperation'){rulePane.value?.operation()?.cancel();return undefined}
    if(command==='excel.design.discardRuleOperation'){rulePane.value?.operation()?.discard();return undefined}
    if(command==='excel.design.refreshRules'){await rulePane.value?.refresh();return undefined}
    if(command==='excel.design.addRule'){await rulePane.value?.add();return undefined}
    if(command==='excel.design.verifyRule'){await rulePane.value?.verifyOriginal();return undefined}
    if(command==='excel.design.editRule'){rulePane.value?.openEdit(input);return undefined}
    if(command==='excel.design.deleteRule'){rulePane.value?.openDelete(input);return undefined}
    if(command==='excel.design.openTarget'){
      openTarget()
      return undefined
    }
    if(command==='excel.design.saveTransformSwitch'){
      if(!busy.value&&!pendingPart('rules'))await save(schemeTable)
      return undefined
    }
    if(command==='excel.design.cancelTransformSwitch'){
      if(!pendingPart('rules'))cancel(schemeTable)
      return undefined
    }
    if(command==='excel.design.cancelRemoval'&&removalState.value?.canCancel){cancelRemoval();return undefined}
    if(command==='excel.design.acceptRemoval'&&removalState.value?.canAcceptCurrent){await acceptRemovalCurrent();return undefined}
    if(command==='excel.design.saveRemoval'&&removal.value){await saveRemoval();return undefined}
    if(command==='excel.design.setReference'){editReference(false);return undefined}
    if(command==='excel.design.clearReference'){editReference(true);return undefined}
    if(command==='excel.design.deleteField'){
      if(!locked.value&&!targetChange.value)await remove(fieldsTable)
      return undefined
    }
    if(command==='excel.design.saveFields'){await save(fieldsTable);return undefined}
    if(command==='excel.design.cancelFields'){cancel(fieldsTable);return undefined}
    if(command==='excel.design.saveNode'&&selectedNode.value){await save(nodesTable);return undefined}
    if(command==='excel.design.cancelNode'&&selectedNode.value){cancel(nodesTable);return undefined}
    if(command==='excel.design.retryNode'&&targetState.value?.canRetry){await retryTarget();return undefined}
    if(command==='excel.design.acceptNode'&&targetState.value?.canAcceptCurrent){await acceptTargetCurrent();return undefined}
    if(command==='excel.design.discardNode'&&targetState.value?.applyStarted&&targetState.value.canDiscard){discardTarget();return undefined}
    if(command==='excel.design.toggleSort'){
      if(!busy.value&&!pendingPart('nodes'))sortMode.value=sortMode.value==='rows'?'text':'rows'
      return undefined
    }
    if(locked.value)return undefined
    if(command==='excel.design.addRoot')await addNode('root')
    if(command==='excel.design.addSibling')await addNode('sibling')
    if(command==='excel.design.addChild'&&selectedNode.value)await addNode('child')
    if(command==='excel.design.remove'&&selectedNode.value)await openRemoval()
    return undefined
  }}
}
watch([importConfigId,navigationProjectId], async ([id,project]) => {
  const own = ++generation
  sourceTargetId.value = ''; targetChange.value = undefined; removal.value = undefined; fieldReference.value=undefined
  unsubscribers.forEach(off=>off()); unsubscribers=[]; association.value=undefined; sortDirectory.value?.dispose();sortDirectory.value=undefined; dataSet.value=undefined; catalog.value=undefined; treeRuntime.value=undefined;treeHost.value=undefined;session.dispose()
  ready.value=false; opening.value=true; error.value=''; recoveryNotice.value=''; inputs.value.clear()
  try {
    if (!id.trim()) throw new Error('缺少 importConfigId 参数')
    const capturedProject=LowcodeExcelImport.designProject(project)
    const tool = PageTool.fromBundledFiles('excel-import-editor-page', {rule: treeRule, script: treeScript, style: treeStyle})
    const current = session.acquire({tool,scenarioIds:[catalogScene,scene,LowcodeExcelImport.referenceScenarioId,LowcodeDictionary.editorScenarioId],deferredScenarioIds:[LowcodeExcelImport.referenceScenarioId,LowcodeDictionary.editorScenarioId],targetId:`${capturedProject}:${id}`,scenarioInputs:{[catalogScene]:{importConfigId:id},[scene]:{importConfigId:id}},
      loadScenario: async space => {
        LowcodeExcelImport.designProject(capturedProject)
        if(space===scene)return LowcodeExcelImport.loadEditor(scene,()=>current)
        if(space===catalogScene){
          const directory=await LowcodeExcelImport.loadCatalog(catalogScene,capturedProject)
          for(const table of Object.values(directory.tables))for(const view of Object.values(table.views))view.autoLoad=false
          return directory
        }
        if(space===LowcodeExcelImport.referenceScenarioId)return LowcodeExcelImport.loadReferenceSources()
        if(space===LowcodeDictionary.editorScenarioId)return LowcodeDictionary.loadEditor().then(result=>result.dataSet)
        throw new Error('Excel页面未声明该来源空间')
      }})
    await current.load()
    if (!active || own!==generation || !session.isCurrent(current)) return
    catalog.value=current.getDataSet(catalogScene); dataSet.value=current.getDataSet(scene)
    const target=catalog.value?.getView('Base_Import_solution','editorTarget'), nodes=view(nodesTable)
    if (!target || !nodes) throw new Error('Excel正式设计视图缺失')
    if ([nodesTable,fieldsTable,rulesTable].some(name=>view(name)?.commitMode!=='staged')) throw new Error('Excel设计必须使用正式暂存视图')
    association.value = new ExcelAssociationFields(dataSet.value!)
    sortDirectory.value = new ExcelPhysicalFieldDirectory({dataSet:dataSet.value!,getPage:()=>current,viewId:'excelSortFields',recordId:()=>{const nodes=view(nodesTable),row=nodes?.currentRow;return row?nodes?.getPkKey(row):undefined},allowView:true},()=>{if(active)revision.value++})
    const changed=()=>revision.value++
    unsubscribers=[catalog.value!,dataSet.value!].map(ds=>ds.onAnyViewChange({rowsChanged:changed,currentRowChanged:changed,selectedRowsChanged:changed,editingChanged:changed,requestStateChanged:changed,mutatingChanged:changed}))
    await target.refresh(); if (target.loadingError) throw target.loadingError
    if (!active || own!==generation) return
    if (target.rows.length>1) throw new Error('方案身份不唯一')
    if (target.rows.length===1) {
      if (target.getPkKey(target.rows[0]!) !== id) throw new Error('方案身份与调用参数不一致')
      nodes.setTreeConfig({idField:'rowid',parentIdField:'pid',textField:'sheetName',rootParentValue:id,lazy:false})
      if (active && own===generation && session.isCurrent(current)){
        sparkProvide(PAGE_RUNTIME,current)
        treeHost.value=makeTreeHost(current)
        treeRuntime.value=current
      }
    }
    ready.value=true
  } catch(cause) {if(active && own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
  finally {if(active && own===generation)opening.value=false}
},{immediate:true})
async function act(table: string, command: (target: NonNullable<ReturnType<typeof view>>) => unknown): Promise<void> {
  if (busy.value) return
  const target=view(table); if(!target)return
  const own=generation;acting.value=true;error.value=''
  try {await command(target)} catch(cause) {if(active && own===generation)error.value=cause instanceof Error?cause.message:String(cause)}
  finally {if(active && own===generation){acting.value=false;revision.value++}}
}
async function save(table: string): Promise<void> {await act(table,async target=>{
  if (targetChange.value && [nodesTable, fieldsTable].includes(table)) {
    if (!targetChange.value.owns(table)) throw new Error('请先处理原结构保存，不能扩大提交范围')
    if (targetChange.value.owns(nodesTable) && pendingPart('nodes')) return
    await targetChange.value.save(); if (targetChange.value.getState().done){targetChange.value = undefined;await refreshFilterDirectory(target)}
    return
  }
  if (pendingPart(table===schemeTable?'scheme':table===nodesTable?'nodes':table===rulesTable?'rules':'fields')) return
  const structural=ExcelConfigurationEdit.hasStructuralChanges(target)
  if(structural && !target.hasUnconfirmedSave && (table===nodesTable||table===fieldsTable)){
    const own=generation,page=session.runtime,ds=dataSet.value,id=view(nodesTable)?.currentRow?.['rowid']
    if(!ds||typeof id!=='string')throw new Error('Excel结构保存缺少原节点')
    targetChange.value=ExcelConfigurationEdit.pending({dataSet:ds,nodeId:id,tableName:table,assertCurrent:()=>{
      if(!active||own!==generation||session.runtime!==page||dataSet.value!==ds||view(nodesTable)?.currentRow?.['rowid']!==id)throw new Error('Excel结构保存上下文已变化')
    }})
    await targetChange.value.save();if(targetChange.value.getState().done){targetChange.value=undefined;await refreshFilterDirectory(target)}
    return
  }
  const owner=table===schemeTable?catalog.value:dataSet.value
  if(table===schemeTable && !validTarget.value)throw new Error('方案身份与调用参数不一致')
  if(!owner||target.dataSet!==owner)throw new Error('导入设计保存上下文已变化')
  const result=await settleViewSave(target,table===schemeTable?{id:importConfigId.value,operation:'update'}:undefined)
  if(result.followUpError)throw new Error(`保存已确认，后续处理失败：${result.followUpError.message}`,{cause:result.followUpError})
  if(table===fieldsTable)await refreshFilterDirectory(target)
})}
async function refreshFilterDirectory(target:NonNullable<ReturnType<typeof view>>):Promise<void>{
  const ds=target.dataSet
  if(!ds||ds.destroyed)return
  const directory=ds.getView(fieldsTable,'foreignKeyFields')
  if(!directory)throw Error('字段已保存，但过滤字段目录视图不存在')
  const result=await directory.requestRefresh({defer:false})
  if(result.refreshStatus!=='read')throw Error(`字段已保存，但过滤字段目录读取失败：${result.message??'本次读取未完成'}`)
}
function cancel(table: string): void {if(!busy.value&&!unconfirmed.value){try{if(targetChange.value && [nodesTable,fieldsTable].includes(table)){if(!targetChange.value.owns(table))throw new Error('请从原入口取消结构修改');targetChange.value.cancel();targetChange.value=undefined}else view(table)?.discardPendingChanges();error.value='';revision.value++}catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}}}
function discardAll(): boolean {if(busy.value||unconfirmed.value)return false;fieldReference.value=undefined;if(removal.value){try{removal.value.cancel();removal.value=undefined}catch{return false}}if(targetChange.value){try{targetChange.value.cancel();targetChange.value=undefined}catch{return false}}for(const target of views.value)target.discardPendingChanges();revision.value++;return !hasPending.value}
async function openRemoval(): Promise<void> {
  if (locked.value || targetChange.value) return
  await act(nodesTable, async nodes => {
    const id = nodes.currentRow ? nodes.getPkKey(nodes.currentRow) : undefined
    if (typeof id !== 'string') throw new Error('请先选择配置')
    const own = generation, page = session.runtime, schemeId = importConfigId.value
    removal.value = await ExcelConfigurationRemoval.open({dataSet: dataSet.value!, schemeId, nodeId: id,
      assertCurrent: () => {if(!active || own!==generation || session.runtime!==page || importConfigId.value!==schemeId)throw new Error('Excel删除上下文已变化')}})
  })
}
async function saveRemoval(): Promise<void> {await act(nodesTable,async()=>{await removal.value?.save();if(removal.value?.getState().done)removal.value=undefined})}
function cancelRemoval(): void {if(busy.value)return;try{removal.value?.cancel();removal.value=undefined;error.value='';revision.value++}catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}}
function validateSourceTarget(): void {
  const nodes = view(nodesTable), row = nodes?.currentRow
  if (!active || !ready.value || !session.runtime || !sourceTargetId.value || !row || nodes?.getPkKey(row) !== sourceTargetId.value || row['schemeid'] !== importConfigId.value || !!targetChange.value) throw new Error('Excel来源目标已变化')
}
function openTarget(): void {
  if (locked.value || targetChange.value || !targetAllowed.value) return
  const nodes = view(nodesTable), id = nodes?.currentRow ? nodes.getPkKey(nodes.currentRow) : undefined
  if (typeof id !== 'string') return
  sourceTargetId.value = id
}
async function applyTarget(source: DataSet): Promise<void> {
  await act(nodesTable, async () => {
    validateSourceTarget()
    const own = generation, page = session.runtime, id = sourceTargetId.value
    const assertCurrent = () => {if(!active || own !== generation || session.runtime !== page || view(nodesTable)?.currentRow?.['rowid'] !== id)throw new Error('Excel目标替换上下文已变化')}
    const command = await ExcelConfigurationEdit.stage({dataSet: dataSet.value!, nodeId: id, source, assertCurrent})
    assertCurrent(); targetChange.value = command; sourceTargetId.value = ''
  })
}
async function retryTarget(): Promise<void> {await act(nodesTable,async()=>{await targetChange.value?.retry();if(targetChange.value?.getState().done)targetChange.value=undefined})}
async function acceptTargetCurrent(): Promise<void> {await act(nodesTable,async()=>{const source=targetChange.value?.getState().kind==='source';await targetChange.value?.acceptCurrent();if(targetChange.value?.getState().done){targetChange.value=undefined;recoveryNotice.value=source?'已读取并采用当前正式结果，未确认原换源成功。':'已读取并采用当前正式结果，未确认原保存成功。'}})}
async function acceptRemovalCurrent(): Promise<void> {await act(nodesTable,async()=>{await removal.value?.acceptCurrent();if(removal.value?.getState().done){removal.value=undefined;recoveryNotice.value='已读取并采用当前正式结果，未确认原删除成功。'}})}
function discardTarget(): void {if(busy.value)return;try{targetChange.value?.discardLocalChanges();targetChange.value=undefined;error.value='';revision.value++}catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}}
function changeAssociation(input: Readonly<{owner: ExcelAssociationFields | undefined; nodeId: unknown; kind: 'parentField' | 'foreignKeyField'; value: unknown}>, control: unknown): void {
  if (control === null || typeof control !== 'object' || !('cancel' in control)) throw new Error('缺少字段交互控制')
  control.cancel = true
  try {if(locked.value || !input.owner || input.owner!==association.value)throw new Error('关联编辑尚未就绪');input.owner.select(input);error.value=''}
  catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
}
function editReference(clear:boolean):void{
  if(locked.value||targetChange.value)return
  try{
    const ds=dataSet.value,nodeId=selectedNode.value?.['rowid'],row=currentMapping.value,fieldId=row?view(fieldsTable)?.getPkKey(row):undefined,own=generation,page=session.runtime
    if(!ds||typeof nodeId!=='string'||typeof fieldId!=='string')throw new Error('请先选择当前配置的字段映射')
    let command:ExcelFieldReference|undefined
    command=new ExcelFieldReference({dataSet:ds,nodeId,fieldId,resolveSource:id=>page?.getDataSet(id),assertCurrent:()=>{if(!active||generation!==own||session.runtime!==page||dataSet.value!==ds||!clear&&command!==undefined&&fieldReference.value!==command)throw new Error('原引用映射宿主已失效')}})
    if(clear)command.clear();else fieldReference.value=command
    error.value='';revision.value++
  }catch(cause){error.value=cause instanceof Error?cause.message:String(cause)}
}
async function addNode(mode: 'root' | 'sibling' | 'child'): Promise<void> {
  if (unconfirmed.value) return
  await act(nodesTable, async target => {
    if ([fieldsTable, rulesTable].some(name => {const child = view(name); return child?.hasEditingChanges() || child?.dirtyTracking.hasPendingChanges()})) throw new Error('请先保存或取消当前配置的字段和规则修改')
    const current = target.currentRow, id = current ? target.getPkKey(current) : undefined
    if (mode === 'child' && id === undefined) throw new Error('请先选择父配置')
    if (current && (target.fieldAccess(current, 'schemeid').read !== 'visible' || current['schemeid'] !== importConfigId.value)) throw new Error('当前配置不属于本方案')
    if (mode === 'sibling' && current && target.fieldAccess(current, 'pid').read !== 'visible') throw new Error('当前配置父级不可读')
    const pid = mode === 'child' ? id : mode === 'sibling' && current ? current['pid'] || importConfigId.value : importConfigId.value
    target.setCurrentRow(await target.addRow({pid, sheet: 0, sheetName: '', titleIndex: 1, dataIndex: 2, exportType: 'tree',relatedappid:'',table:'',sorted:'',sheet_layout_json:''}))
  })
}
async function remove(table: string): Promise<void> {if(unconfirmed.value)return;await act(table,async target=>{
  const row=target.currentRow,id=row?target.getPkKey(row):undefined
  if(id===undefined)return
  if(table===fieldsTable){
    const ds=dataSet.value,nodeId=view(nodesTable)?.currentRow?.['rowid'],signature=definitionTargetDraftSignature(target,[String(id)]),own=generation,page=session.runtime
    if(!ds||typeof nodeId!=='string'||typeof id!=='string')throw new Error('删除映射缺少原节点身份')
    await assertExcelFieldRemoval({dataSet:ds,nodeId,ids:[id],assertCurrent:()=>{
      if(!active||own!==generation||session.runtime!==page||dataSet.value!==ds||target.currentRow!==row||view(nodesTable)?.currentRow?.['rowid']!==nodeId||definitionTargetDraftSignature(target,[id])!==signature)throw new Error('删除映射期间原目标或草稿已变化')
    }})
  }
  await target.removeRow(id)
})}
onBeforeUnmount(()=>{active=false;generation++;unsubscribers.forEach(off=>off());sortDirectory.value?.dispose();session.dispose()})
</script>

<style scoped>
.structured-editor-page { display: grid; gap: 12px; padding: 24px; }
</style>
