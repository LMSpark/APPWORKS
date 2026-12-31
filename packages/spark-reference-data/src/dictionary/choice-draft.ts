/**
 * @module @spark-appworks/spark-reference-data:dictionary/choice-draft
 * 职责：在业务字段真正改选时记录本人看见的条目，选项刷新不重新认领。
 * 边界：仅跟随原 DataView 和当前编辑。实际写入由业务 owner 处理，恢复只读原提交。
 * AI用途：为标量字段绑定正式选项视图。文档中的选值另提供读取函数。
 */
import type {DataView,DataViewEditingFieldChangeEvent} from '@spark-appworks/spark-data'
import {DictionaryConsumer,type DictionaryChoiceCheck} from './consumer'

/** 业务字段与候选所在的正式命名视图。 */
export type DictionaryChoiceField = Readonly<{
  /** 原业务列名。 */
  field: string
  /** 每次使用均由当前场景定位；失效时不得换用别的视图。 */
  options: () => DataView | undefined
  /** 复合列只取实际引用值，其余属性变化不重新选用。 */
  read?: (raw: unknown) => unknown
}>

/** 被编辑业务行在原 DataView 内的正式标识，和字典条目键分开核对。 */
type Id = string | number
/** 本次选用的原条目身份，不含查询凭据与业务行。 */
type Choice = ReturnType<typeof DictionaryConsumer.captureChoice>

function empty(value: unknown): boolean {
  return value === undefined || value === null || value === ''
}

function readValue(binding: DictionaryChoiceField, raw: unknown): unknown {
  return binding.read ? binding.read(raw) : raw
}

/** 本次选择的身份与已提交回执分开。只在字段改选时捕获；不缓存原查询权限。 */
export class DictionaryChoiceDraft {
  readonly #selections = new Map<Id,Map<string,Choice>>()
  readonly #fields = new Map<string,DictionaryChoiceField>()
  readonly #source: DataView
  #released = false
  #revision = 0

  /** 在第一笔选择之前绑定。取消、重新查询和释放均丢弃未提交的选择。 */
  constructor(source: DataView, fields: readonly DictionaryChoiceField[]) {
    this.#source = source
    if (source.destroyed || !fields.length) throw Error('字典选用缺少业务视图或字段')
    for (const binding of fields) {
      if (!binding.field.trim() || this.#fields.has(binding.field)) throw Error('字典选用字段缺失或重复')
      this.#fields.set(binding.field,binding)
    }
    source.events.on('editingFieldChanged',this.#select)
    source.events.on('editingDiscarded',this.#discard)
    source.events.on('requestCompleted',this.#clear)
    source.events.on('cleared',this.#clear)
    source.events.on('disposing',this.dispose)
  }

  readonly #discard = (ids: readonly Id[] | undefined) => {
    this.#revision++
    if (!ids) this.#clear()
    else for (const id of ids) this.#selections.delete(id)
  }

  readonly #clear = () => {this.#revision++;this.#selections.clear()}

  readonly #select = ({field,rowId,nextValue,previousValue}: DataViewEditingFieldChangeEvent) => {
    this.#revision++
    const binding = this.#fields.get(field)
    if (!binding) return
    const choices = this.#selections.get(rowId) ?? new Map<string,Choice>()
    try {
      const value = readValue(binding,nextValue)
      // 宿主只改属性名时不能借刷新后的同值条目覆盖原选择。
      try {
        if (Object.is(value,readValue(binding,previousValue))) return
      } catch {
        // 上次复合列格式有误，本次改正后从当前查询重新取正式键。
      }
      choices.delete(field)
      if (empty(value)) return
      const view = binding.options()
      if (!view || (typeof value !== 'number' && typeof value !== 'string')) return
      choices.set(field,DictionaryConsumer.captureChoice({view,value,rowId,field}))
      this.#selections.set(rowId,choices)
    } catch {
      // 输入中间态不打断字段事件。保存前仍需原引用，不能事后用新查询补认。
      choices.delete(field)
    }
  }

  /** 按正式行键只核本次变更，同时覆盖编辑中和已暂存的选值。 */
  verify(ids: readonly Id[], guard: () => void): Promise<DictionaryChoiceCheck> | undefined {
    const revision = this.#revision
    const view = this.#source
    const assertScope = () => {
      guard()
      if (this.#released || view.destroyed) throw Error('原字典选用窗口已释放')
    }
    const collect = () => {
      if (revision!==this.#revision) throw Error('字典核验期间业务草稿已变化，请重新确认')
      const result: Choice[] = []
      for (const id of ids) {
        const edit = view.getEditingPatch(id)
        const staged = view.dirtyTracking.isDirty(id) ? view.getDirtyChanges(id) : undefined
        const created = view.dirtyTracking.isPendingCreate(id)
        const added = created ? view.rows.find(row=>view.getPkKey(row)===id) : undefined
        if (!edit && !staged && !added) continue
        for (const [field,binding] of this.#fields) {
          const patched = edit && Object.hasOwn(edit,field)
          const diff = staged?.[field]
          if (!patched && !diff && !added) continue
          const raw = patched ? edit[field] : diff ? diff.to : added?.[field]
          const value = readValue(binding,raw)
          if (empty(value)) continue
          if (!created) {
            const row = view.rows.find(candidate=>view.getPkKey(candidate)===id)
            if (!row || view.fieldAccess(row,field).read!=='visible') throw Error('原字典业务字段不可读')
            if (Object.is(readValue(binding,diff ? diff.from : row[field]),value)) continue
          }
          const choice = this.#selections.get(id)?.get(field)
          if (!choice || !Object.is(choice.value,value) || choice.view!==binding.options()) {
            throw Error('原字典选值已变化，请重新选择')
          }
          result.push(choice)
        }
      }
      return result
    }
    assertScope()
    const original = collect()
    if (!original.length) return undefined
    return DictionaryConsumer.verifyChoices(original,assertScope,()=>{
      const latest = collect()
      if (latest.length!==original.length || latest.some((choice,i)=>choice!==original[i])) throw Error('原字典选值已变化，请重新选择')
    })
  }

  /** 解除原业务视图监听。提交已捕获的只读核对不再依赖本编辑器。 */
  readonly dispose = (): void => {
    if (this.#released) return
    this.#released=true
    this.#clear()
    const source = this.#source
    source.events.off('editingFieldChanged',this.#select)
    source.events.off('editingDiscarded',this.#discard)
    source.events.off('requestCompleted',this.#clear)
    source.events.off('cleared',this.#clear)
    source.events.off('disposing',this.dispose)
  }
}
