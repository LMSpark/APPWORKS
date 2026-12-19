/**
 * @module app:views/features/application/smart-bid/domain/content/references/response/original-form-mapping
 * 职责：动作33核原表版本、填写方与业务字段到行栏的映射。
 * 边界：不按显示名称或行号猜测字段。
 * AI用途：检查填写方、单位和目标单元格语义。
 */
import {snapshotReferenceIdentity as identity} from '../snapshot-reference-values'
import {canonicalSnapshotValue} from '../../revision-snapshot-hash'

/** 原表行栏、填写方、单位及展示语义。 */
type Cell=Readonly<{
  /** 定位原始表单中的目标单元格。 */
  cellRef:string;
  /** 追溯单元格所在的原始行。 */
  rowRef:string;
  /** 追溯单元格对应的原始列。 */
  columnRef:string;
  /** 指向字段业务含义的原始声明。 */
  meaningRef:string;
  /** 标识承担该项填写工作的主体。 */
  fillerRef:string;
  /** 解释业务数值时采用的计量单位。 */
  unit:string|null;
  /** 锁定核对时实际展示的内容。 */
  displayRef:string
}>
/** 业务字段与原单元格共享的含义及对应关系。 */
type Mapping=Readonly<{
  /** 关联所填值对应的字段声明。 */
  fieldRef:string;
  /** 定位原始表单中的目标单元格。 */
  cellRef:string;
  /** 指向字段业务含义的原始声明。 */
  meaningRef:string
}>
/** 可再次确认版本的项目原表及单元格清单。 */
type Original=Readonly<{
  /** 定位本次投标业务项目，独立于承载页面的应用标识。 */
  projectId:string;
    /** 定位本次填报使用的原表单。 */
    formRef:string;
    /** 锁定当前表单所采用的模板版本。 */
    formVersion:string;
    /** 组成当前表单内容的单元格集合。 */
    cells:readonly Cell[];
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

/** 按已核原表版和业务栏意匹配，映射只传显示规则和单位。 */
export function mapOriginalForm(original:Original,input:Readonly<{
 projectId:string;formRef:string;formVersion:string;fillerRef:string;mappings:readonly Mapping[]
}>){
 original.assertCurrent()
 if(![input.projectId,input.formRef,input.formVersion,input.fillerRef].every(identity)||
  input.projectId!==original.projectId||input.formRef!==original.formRef||input.formVersion!==original.formVersion)
  throw Error('BID_ORIGINAL_FORM_SCOPE')
 const cells=new Map(original.cells.map(cell=>[cell.cellRef,cell]))
 if(cells.size!==original.cells.length||new Set(original.cells.map(cell=>JSON.stringify([cell.rowRef,cell.columnRef]))).size!==cells.size||
  original.cells.some(cell=>![cell.cellRef,cell.rowRef,cell.columnRef,cell.meaningRef,cell.fillerRef,cell.displayRef].every(identity)||
   (cell.unit!==null&&!identity(cell.unit))))throw Error('BID_ORIGINAL_FORM_CELLS')
 const usedFields=new Set<string>(),usedCells=new Set<string>()
 const mappings=Object.freeze(input.mappings.map(item=>{
  const cell=cells.get(item.cellRef)
  if(cell?.fillerRef!==input.fillerRef||cell.meaningRef!==item.meaningRef||!identity(item.fieldRef)||
   usedFields.has(item.fieldRef)||usedCells.has(item.cellRef))throw Error('BID_ORIGINAL_FORM_MAPPING')
  usedFields.add(item.fieldRef);usedCells.add(item.cellRef)
  return Object.freeze({fieldRef:item.fieldRef,cell:Object.freeze({...cell})})
 }))
 if(!mappings.length)throw Error('BID_ORIGINAL_FORM_MAPPING')
 return Object.freeze({projectId:original.projectId,formRef:original.formRef,formVersion:original.formVersion,mappings,
  assertCurrent:original.assertCurrent})
}

/** 版本更换后逐项找缺栏和语义差异，坐标相同不免重新匹配。 */
export function findChangedOriginalFormFields(before:ReturnType<typeof mapOriginalForm>,after:ReturnType<typeof mapOriginalForm>){
 before.assertCurrent();after.assertCurrent()
 if(before.projectId!==after.projectId||before.formRef!==after.formRef)throw Error('BID_ORIGINAL_FORM_SCOPE')
 const current=new Map(after.mappings.map(item=>[item.fieldRef,canonicalSnapshotValue(item.cell)]))
 return Object.freeze(before.mappings.filter(item=>current.get(item.fieldRef)!==canonicalSnapshotValue(item.cell))
  .map(item=>item.fieldRef).sort())
}
