/**
 * @module app:lowcode/resources/structured-config/data-code/design-ops
 * 职责：编译编码主定义与分段描述，限定分类、顺序号和设计各自的提交范围。
 * 边界：查询、草稿、权限及提交由原 DataSet 与 DataView 管理。
 * AI用途：选择分类或顺序号时核对目标节点，保存未结清时先处理原批次。
 */
import {codeSegmentReferenceFilter, codeNodeTypeLabel, resolveCodeNodeType, takeCodeSegmentNumber} from '@spark-appworks/spark-numbering'
import { parseJsonValue } from '@spark-appworks/spark-json-document'
import {withQueryView, captureSaveReceiptCheck, hasConsistentSaveTotals, type CrudResult, type DataRow, type DataSet, type DataSetSaveChangesResult, type DataView} from '@spark-appworks/spark-data'

import {inspectCodeUsage} from './allocation-readback'

const SCENE = '868E62F90DB8118C74CDC9F6BCA61157'
const text = (value: unknown): string => String(value ?? '').trim()
function editableRow(view: DataView, row: DataRow): DataRow {
  const key = view.getPkKey(row)
  return key === undefined ? row : view.getEditingRow(key) ?? row
}

async function settleCodeSave(dataSet: DataSet, views: readonly DataView[]): Promise<CrudResult<DataSetSaveChangesResult>> {
  const original = dataSet.saveJournal
  const {batchId, currentRecoverableAction: action} = original
  if (batchId && !original.completed) {
    if (original.views.some(item => !views.some(view => view.tableName === item.tableName && view.viewId === item.viewId))) {
      throw new Error('请从原编码保存入口处理未完成的批次')
    }
    if (action === 'verify-original-receipt') {
      const result = await dataSet.verifySaveJournalAndRead({batchId, receiptViews: views, readbackViews: []})
      if (result.settlement === 'confirmed') return {success: true}
      if (result.settlement === 'pending') throw new Error('原回执已核验，仍有待提交项，请再次确认保存')
      const error = result.verificationError ?? result.journal.originalError ?? new Error('原编码保存结果尚未完整确认')
      if (result.settlement === 'unknown') throw error
      dataSet.releaseSettledSaveJournal(batchId)
      throw new Error(result.settlement === 'partial' ? `部分变更已确认：${error.message}` : `原保存明确未生效：${error.message}`, {cause: error})
    }
    if (action !== 'continue-phase') throw new Error('请先处理原编码保存批次')
  }

  const continuing = batchId !== null && action === 'continue-phase'
  const check = continuing ? undefined : captureSaveReceiptCheck(views.map(view => ({view})))
  let attemptId: string | null = null
  let result: CrudResult<DataSetSaveChangesResult> | undefined
  try {
    if (continuing) {
      attemptId = batchId
      result = (await dataSet.continueSaveJournal()).results.at(-1)
    } else {
      const saving = dataSet.saveChanges({views: views.map(({tableName, viewId}) => ({tableName, viewId}))})
      const next = dataSet.saveJournal.batchId
      if (next !== batchId) attemptId = next
      result = await saving
    }
  } catch (cause) {
    const journal = dataSet.saveJournal
    if (attemptId && journal.batchId === attemptId) {
      const message = cause instanceof Error ? cause.message : String(cause)
      if (journal.currentRecoverableAction === 'discard-not-applied') {
        if (journal.views.some(view => view.state === 'pending')) dataSet.abandonPreparedSaveJournal(attemptId)
        else dataSet.releaseSettledSaveJournal(attemptId)
      } else if (journal.currentRecoverableAction === 'continue-phase' && message.startsWith('DATA_SET_SAVE_JOURNAL_CHANGED:')) {
        dataSet.abandonPreparedSaveJournal(attemptId)
        throw new Error('原待提交草稿已变化，请重新确认保存', {cause})
      }
      if (journal.views.some(view => view.state === 'applied')) {
        throw new Error(`部分变更已确认：${message}`, {cause})
      }
    }
    throw cause
  }
  if (!result) throw new Error('原编码保存未取得提交回执')
  const journal = dataSet.saveJournal
  if (attemptId && journal.batchId === attemptId && journal.currentRecoverableAction === 'discard-not-applied'
    && !journal.views.some(view => view.state === 'pending')) dataSet.releaseSettledSaveJournal(attemptId)
  return confirmCodeSave(result, check)
}

function confirmCodeSave(result: CrudResult<DataSetSaveChangesResult>, check?: ReturnType<typeof captureSaveReceiptCheck>): CrudResult<DataSetSaveChangesResult> {
  const receipt = result.data
  const confirmed = receipt?.viewResults.some(view => view.createdCount + view.savedCount + view.deletedCount > 0)
  if (!result.success || !receipt || receipt.failedCount || receipt.failedEditingRows) {
    const error = result.error ?? new Error(result.message ?? '编码保存未完整确认')
    if (confirmed) throw new Error(`部分变更已确认：${error.message}`, {cause: error})
    throw error
  }
  if (!confirmed && hasConsistentSaveTotals(receipt)) throw new Error('本次未提交变更')
  if (!confirmed || (check && !check(receipt))) throw Error('编码保存分项与原提交范围不一致，请核验原提交')
  if (receipt.followUpError) throw new Error(`保存已确认，后续处理失败：${receipt.followUpError.message}`, {cause: receipt.followUpError})
  return result
}
const sequenceFields = {Name: '名称', Incre: '增量', StartNo: '开始段', EndNo: '结束段', Format: '起始值-最大值'}
type CodeNodeRulePatch = Readonly<{view:DataView;row:DataRow;id:string|number;rule:Readonly<Record<string,string>>;parameterName:string}>

function applyCodeNodeRule(input:CodeNodeRulePatch):void{
  const {view,row,id,rule,parameterName}=input
  for(const field of ['CodeNodeDesignJson','ParameterName']){
    const access=view.fieldAccess(row,field)
    if(access.read!=='visible'||access.write!=='allowed')throw new Error('当前编码段规则不可读写')
  }
  const raw=editableRow(view,row)['CodeNodeDesignJson']
  let original:unknown={}
  try{if(raw!==undefined&&raw!==null&&raw!=='')original=typeof raw==='string'?parseJsonValue(raw):null}
  catch{throw new Error('编码节点规则JSON无效，请先纠正')}
  if(original===null||typeof original!=='object'||Array.isArray(original))throw new Error('编码节点规则必须是JSON对象')
  const checkpoint=view.createEditingCheckpoint(id,['CodeNodeDesignJson','ParameterName'])
  try{
    view.updateEditingValue(id,'CodeNodeDesignJson',JSON.stringify({...original,...rule}))
    view.updateEditingValue(id,'ParameterName',parameterName)
    checkpoint.release()
  }catch(cause){checkpoint.restore();checkpoint.release();throw cause}
}

/**
 * 仅提交分类目录本次变更，未知结果由原DataView核验，不夹带主设计或节点。
 * @param dataSet 当前编码设计实例。 @returns 原分类视图的保存结果。
 */
export async function saveCodeClasses(dataSet: DataSet) {
  if (dataSet.scenarioId !== SCENE) throw new Error('编码设计场景身份不匹配')
  const view = dataSet.getView('Base_CodeClassTable')
  if (!view) throw new Error('分类目录视图缺失')
  if (!view.hasUnconfirmedSave) for (const row of view.rows) {
    const id = view.getPkKey(row)
    if (id === undefined || !view.hasEditingChanges(id) && !view.dirtyTracking.hasPendingChanges(id)) continue
    const effective = editableRow(view, row)
    for (const [field, label] of Object.entries({Name: '分类名称', BusTableName: '业务表名', BusFilterField: '业务表过滤字段',
      TableRowid: '引用表', TableName: '引用表名', TextFieldName: '引用字段', ValueFieldName: '引用表过滤字段'})) {
      if (view.fieldAccess(row, field).read !== 'visible') throw new Error('分类规则字段不可读')
      const value = effective[field]
      if (typeof value !== 'string' || !value.trim()) throw new Error(`${label}不能为空`)
    }
  }
  return settleCodeSave(dataSet, [view])
}

/**
 * 将已保存分类的引用映射复制到当前编码段，不提交目录或设计。
 * @param dataSet 当前编码设计实例。 @param nodeId 原节点主键。 @param classId 已保存分类主键。
 */
export function selectCodeClass(dataSet: DataSet, nodeId: string | number, classId: string | number): void {
  if (dataSet.scenarioId !== SCENE) throw new Error('编码设计场景身份不匹配')
  const nodes = dataSet.getView('Base_CodeNodeDesign'), catalog = dataSet.getView('Base_CodeClassTable'), main = dataSet.getView('Base_CodeDesign')
  const row = nodes?.currentRow, owner = main?.rows[0]
  if (!nodes || !catalog || main?.rows.length !== 1 || !owner || !row || nodes.getPkKey(row) !== nodeId) throw new Error('编码段目标已改变，请重新打开')
  if (nodes.hasUnconfirmedSave || main.hasUnconfirmedSave) throw new Error('请先核验设计保存结果')
  catalog.assertResultReplacementAllowed()
  if (nodes.fieldAccess(row, 'CodeDesignID').read !== 'visible' || row['CodeDesignID'] !== main.getPkKey(owner)) throw new Error('编码节点不属于当前设计')
  if (nodes.fieldAccess(row, 'NodeType').read !== 'visible' || codeNodeTypeLabel(dataSet, editableRow(nodes, row)['NodeType']) !== '分类字符串') throw new Error('当前编码段不是分类字符串')
  const selected = catalog.rows.find(item => catalog.getPkKey(item) === classId)
  if (!selected) throw new Error('请选择已保存的分类规则')
  const read = (field: string): string => {
    if (catalog.fieldAccess(selected, field).read !== 'visible') throw new Error('分类规则字段不可读')
    const value = selected[field]
    if (typeof value !== 'string' || !value.trim()) throw new Error('分类规则缺少名称、引用表或字段映射，请先维护目录')
    return value.trim()
  }
  const name = read('Name'), mapping = {BusFilterField: read('BusFilterField'), RefTableId: read('TableRowid'), RefTableName: read('TableName'),
    RefTableValueField: read('TextFieldName'), RefTableFilterField: read('ValueFieldName')}
  applyCodeNodeRule({view:nodes,row,id:nodeId,rule:mapping,parameterName:name})
}

function sequenceValues(view: DataView, row: DataRow): Record<keyof typeof sequenceFields, string> {
  const value = (field: keyof typeof sequenceFields): string => {
    if (view.fieldAccess(row, field).read !== 'visible') throw new Error('顺序号规则字段不可读')
    const raw = row[field]
    if (typeof raw !== 'string' || !raw.trim()) throw new Error(`${sequenceFields[field]}不能为空`)
    return raw.trim()
  }
  return {Name: value('Name'), Incre: value('Incre'), StartNo: value('StartNo'), EndNo: value('EndNo'), Format: value('Format')}
}

/** @param dataSet 本次编码实例。 @returns 仅独立顺序号目录的保存回执；未知提交只沿原入口核验。 */
export async function saveCodingSequences(dataSet: DataSet) {
  if (dataSet.scenarioId !== SCENE) throw new Error('编码设计场景身份不匹配')
  const view = dataSet.getView('Base_CodingSequence')
  if (!view) throw new Error('顺序号目录视图缺失')
  if (!view.hasUnconfirmedSave) for (const row of view.rows) {
    const id = view.getPkKey(row)
    if (id !== undefined && (view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id))) sequenceValues(view, editableRow(view, row))
  }
  return settleCodeSave(dataSet, [view])
}

/**
 * 从已保存目录选择规则，原子更新当前节点的规则及参数名称；不提交目录或主设计。
 * @param dataSet 本次真实编码实例。 @param nodeId 当前节点主键。 @param sequenceId 当前目录行主键。
 */
export function selectCodingSequence(dataSet: DataSet, nodeId: string | number, sequenceId: string | number): void {
  if (dataSet.scenarioId !== SCENE) throw new Error('编码设计场景身份不匹配')
  const nodes = dataSet.getView('Base_CodeNodeDesign'), sequences = dataSet.getView('Base_CodingSequence'), row = nodes?.currentRow
  if (!nodes || !sequences || !row || nodes.getPkKey(row) !== nodeId) throw new Error('编码段目标已改变，请重新打开')
  sequences.assertResultReplacementAllowed()
  if (nodes.hasUnconfirmedSave || dataSet.getView('Base_CodeDesign')?.hasUnconfirmedSave) throw new Error('请先核验设计保存结果')
  if (nodes.fieldAccess(row, 'NodeType').read !== 'visible' || codeNodeTypeLabel(dataSet, editableRow(nodes, row)['NodeType']) !== '顺序号串') throw new Error('当前编码段不是顺序号串')
  const selected = sequences.rows.find(item => sequences.getPkKey(item) === sequenceId)
  if (!selected) throw new Error('请选择已保存的顺序号规则')
  const values = sequenceValues(sequences, selected)
  applyCodeNodeRule({view:nodes,row,id:nodeId,
    rule:{Format:values.Format,StartNo:values.StartNo,EndNo:values.EndNo,Incre:values.Incre},
    parameterName:`${values.Name}(开始段:${values.StartNo},结束段:${values.EndNo})`})
}

/**
 * 只对节点变更执行领域编译；名称等主记录单独修改不重写已有编码描述。
 * @param dataSet 含正式主定义、节点及类型视图的本次实例。
 * @returns 主定义与节点的正式保存回执；不提交独立规则目录。
 */
export async function saveDataCodeDesign(dataSet: DataSet) {
  if (dataSet.scenarioId !== SCENE) throw new Error('编码设计场景身份不匹配')
  const main = dataSet.getView('Base_CodeDesign'), nodes = dataSet.getView('Base_CodeNodeDesign')
  if (!main || !nodes) throw new Error('编码设计缺少正式主记录或节点视图')
  const mainRow = main.rows[0]
  if (main.rows.length !== 1 || mainRow === undefined) throw new Error('当前应用下未找到唯一编码设计')
  const mainKey = main.getPkKey(mainRow)
  if (mainKey === undefined) throw new Error('编码设计缺少正式主键')
  const views = [main, nodes]
  const journal = dataSet.saveJournal
  if (journal.batchId && !journal.completed) return settleCodeSave(dataSet, views)
  if (nodes.dirtyTracking.pendingDeleteIds.size) {
    const source = dataSet.getView('Base_CodeSerialPerform')
    if (source?.dataTable?.modelBinding?.modelName !== 'Base_CodeSerialPerform' || source.primaryKey !== 'rowid') {
      throw Error('缺少分段流水核验视图')
    }
    const target = {views:views.map(({tableName,viewId})=>({tableName,viewId}))}
    const same = dataSet.captureSaveTarget(target)
    const [first,...others] = nodes.dirtyTracking.pendingDeleteIds
    if (typeof mainKey !== 'string' || typeof first !== 'string' || !others.every(key=>typeof key==='string')) {
      throw Error('编码分段删除缺少正式文本键')
    }
    const filter = codeSegmentReferenceFilter(mainKey, [first,...others])
    await withQueryView(source,'segmentCounters',async probe=>{
      if (probe.scopeFilter) throw Error('流水核验范围已收窄')
      probe.filterExpression = filter.toJSON()
      probe.queryConfig = {fields:['rowid'], cacheType:'none', allPages:false}
      probe.pageSize = 1
      await probe.refresh()
      if (probe.loadingError) throw probe.loadingError
      if (probe.rows.length) throw Error('存在待删分段流水或未明确归属的方案流水，保留原分段并核对历史')
      if (!probe.isCompleteResult(0)) throw Error('分段流水引用未能核实')
      probe.captureReadResult()()
    })
    if (main.rows[0] !== mainRow || !same(target)) throw Error('流水核验期间编码设计已变化，请重新确认')
    // 分配以规则为粒度，没有逐段归属。存量分配不能因当前段无流水而被忽略。
    const usage=await inspectCodeUsage(dataSet)
    if (main.rows[0] !== mainRow || !same(target)) throw Error('核对分配期间编码设计已变化，请重新确认')
    if (usage) throw Error(`原规则仍有业务分配 ${usage.allocationId}，请保留原分段并核对业务行 ${usage.rowId}`)
  }
  if (nodes.hasEditingChanges() || nodes.dirtyTracking.hasPendingChanges()) {
    if (!main.isCompleteEditScope() || !nodes.isCompleteEditScope()) throw new Error('编码主定义或分段未完整读取，不能编译描述')
    const numbers = new Set<number>()
    const parts: Array<{number: number; description: string}> = []
    const writes: Array<{id: string | number; value: string}> = []
    for (const originalRow of nodes.rows) {
      const key = nodes.getPkKey(originalRow)
      if (key === undefined) throw new Error('编码节点缺少正式主键')
      for (const field of ['CodeDesignID', 'NodeNo', 'NodeType', 'ParameterName']) {
        if (nodes.fieldAccess(originalRow, field).read !== 'visible') throw new Error('当前编码节点字段不可读，不能编译描述')
      }
      const row = editableRow(nodes, originalRow)
      if (row['CodeDesignID'] !== mainKey) throw new Error('编码节点不属于当前设计')
      const number = takeCodeSegmentNumber(row['NodeNo'], numbers)
      const type = resolveCodeNodeType(dataSet, row['NodeType'])
      if (!type) throw new Error('编码节点类型未在当前字典中唯一解析')
      parts.push({number, description: `${type.label}(${text(row['ParameterName'])})`})
      if (!type.fixed || !nodes.hasEditingChanges(key)) continue
      if (nodes.fieldAccess(originalRow, 'CodeNodeDesignJson').read !== 'visible') throw new Error('编码节点规则不可读')
      const original = text(row['CodeNodeDesignJson'])
      let parsed: unknown
      try {parsed = original ? parseJsonValue(original) : {}}
      catch {throw new Error('编码节点规则JSON无效，请先纠正')}
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('编码节点规则必须是JSON对象')
      if (nodes.fieldAccess(originalRow, 'CodeNodeDesignJson').write !== 'allowed') throw new Error('编码节点规则不可写')
      writes.push({id: key, value: JSON.stringify({...parsed, ConstString: text(row['ParameterName'])})})
    }
    const description = parts.sort((a, b) => a.number - b.number).map(part => part.description).join('+')
    if (main.fieldAccess(mainRow, 'CodeDescription').write !== 'allowed') throw new Error('编码描述不可写')
    for (const write of writes) nodes.updateEditingValue(write.id, 'CodeNodeDesignJson', write.value)
    main.updateEditingValue(mainKey, 'CodeDescription', description)
  }
  return settleCodeSave(dataSet, views)
}

/** 删除确认仅适用于打开对话框时选中的原查询行或原新增草稿，不能跨刷新复用同键。 */
export function captureCodeRemoval(view: DataView, ids: ReadonlyArray<string | number>) {
  const expected = [...ids]
  if (!expected.length || new Set(expected).size !== expected.length) throw Error('删除目标为空或重复，请重新选择')
  const checks = expected.map(id => {
    const row = view.rows.find(item => view.getPkKey(item) === id)
    if (!row) throw Error('待删除记录已变化，请重新选择')
    const added = view.dirtyTracking.isPendingCreate(id)
    const check = added ? undefined : view.captureReadRow(row, [view.primaryKey])
    return () => {
      if (!view.rows.includes(row) || view.getPkKey(row) !== id || added !== view.dirtyTracking.isPendingCreate(id)) {
        throw Error('待删除记录已变化，请重新选择')
      }
      check?.()
    }
  })
  return (current: DataView, selected: ReadonlyArray<string | number>) => {
    if (current !== view || current.destroyed || expected.length !== selected.length || expected.some(id => !selected.includes(id))) {
      throw Error('删除目标已改变，请重新选择')
    }
    for (const check of checks) check()
  }
}
