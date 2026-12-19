/**
 * @module @spark-appworks/spark-data:strategies/dataset/dataset-link-state
 * 职责：持有单个 DataSet 的级联与资源关系索引、字段级联运行时、选项回填运行时及字段级联监听登记；由 DataSetLinkDelegate 独占。
 * 边界：只维护状态与运行时生命周期，不校验定义、不改写 `viewCascades`/`resourceRelations`；字段为真私有，仅经下列窄方法读写。
 * AI用途：识别字段监听、关系索引及选项回填运行时归属的数据集实例。
 */

import type { DataResourceRelation, DataViewCascade, DataViewFieldCascadeAddress, DataViewFieldCascadeState, DataViewQueryCascade } from '../../types'
import type { DataViewFieldCascadeRuntime } from '../cascade/field-cascade-runtime'
import type { DataViewOptionFillRuntime } from '../cascade/option-fill-runtime'

/** 字段级联状态监听函数。 */
export type DataSetFieldCascadeListener = (address: DataViewFieldCascadeAddress, state: DataViewFieldCascadeState) => void

/** DataSet 关系索引与级联运行时状态对象。 */
export class DataSetLinkState {
  /** @internal DataView 级联索引：parentTable:parentViewId → target cascades */
  #childCascadeIdx = new Map<string, DataViewQueryCascade[]>()
  /** @internal DataView 级联索引：childTable:childViewId → source cascades */
  #parentCascadeIdx = new Map<string, DataViewQueryCascade[]>()
  /** @internal 资源关系索引：parentTable → DataResourceRelation[]（聚合函数消费） */
  #resourceChildRelationIdx = new Map<string, DataResourceRelation[]>()
  /** @internal 资源关系索引：childTable → DataResourceRelation[] */
  #resourceParentRelationIdx = new Map<string, DataResourceRelation[]>()
  #fieldCascadeRuntime: DataViewFieldCascadeRuntime | undefined
  #optionFillRuntime: DataViewOptionFillRuntime | undefined
  #fieldCascadeListeners = new Map<DataSetFieldCascadeListener, () => void>()

  /** 按父视图查找受其驱动的查询级联。 */
  childCascades(parentTable: string, parentViewId: string): DataViewQueryCascade[] {
    return this.#childCascadeIdx.get(`${parentTable}:${parentViewId}`) ?? []
  }

  /** 按子视图查找提供条件的上游级联。 */
  parentCascades(childTable: string, childViewId: string): DataViewQueryCascade[] {
    return this.#parentCascadeIdx.get(`${childTable}:${childViewId}`) ?? []
  }

  /** 查找以当前资源为父项的关系。 */
  resourceChildRelations(parentTable: string): DataResourceRelation[] {
    return this.#resourceChildRelationIdx.get(parentTable) ?? []
  }

  /** 查询当前资源依赖的父级关系。 */
  resourceParentRelations(childTable: string): DataResourceRelation[] {
    return this.#resourceParentRelationIdx.get(childTable) ?? []
  }

  /** 仅清空 DataView 输入级联双向索引（整体替换定义前使用）。 */
  clearCascadeIndex(): void {
    this.#childCascadeIdx.clear()
    this.#parentCascadeIdx.clear()
  }

  /** 构建 DataView 输入级联双向索引；字段级联不入索引。 */
  rebuildCascadeIndex(cascades: readonly DataViewCascade[]): void {
    this.#childCascadeIdx.clear()
    this.#parentCascadeIdx.clear()
    for (const r of cascades) {
      if (r.kind === 'field') continue
      const cKey = `${r.childTable}:${r.childViewId}`
      let cArr = this.#parentCascadeIdx.get(cKey)
      if (!cArr) { cArr = []; this.#parentCascadeIdx.set(cKey, cArr) }
      cArr.push(r)

      const pKey = `${r.parentTable}:${r.parentViewId}`
      let pArr = this.#childCascadeIdx.get(pKey)
      if (!pArr) { pArr = []; this.#childCascadeIdx.set(pKey, pArr) }
      pArr.push(r)
    }
  }

  /** 构建数据资源关系双向索引。 */
  rebuildResourceIndex(relations: readonly DataResourceRelation[]): void {
    this.#resourceChildRelationIdx.clear()
    this.#resourceParentRelationIdx.clear()
    for (const tr of relations) {
      let pArr = this.#resourceChildRelationIdx.get(tr.parentTable)
      if (!pArr) { pArr = []; this.#resourceChildRelationIdx.set(tr.parentTable, pArr) }
      pArr.push(tr)
      let cArr = this.#resourceParentRelationIdx.get(tr.childTable)
      if (!cArr) { cArr = []; this.#resourceParentRelationIdx.set(tr.childTable, cArr) }
      cArr.push(tr)
    }
  }

  /** 按字段地址管理候选项联动。 */
  get fieldCascade(): DataViewFieldCascadeRuntime | undefined { return this.#fieldCascadeRuntime }

  /** 选择候选后按映射回填目标列的运行实例。 */
  get optionFill(): DataViewOptionFillRuntime | undefined { return this.#optionFillRuntime }

  /** 逐个调用既有监听的取消函数，不清空登记（重建运行时前使用）。 */
  unsubscribeListeners(): void {
    for (const unsubscribe of this.#fieldCascadeListeners.values()) unsubscribe()
  }

  /** 销毁当前运行时但保留引用，直到新运行时装入；重建运行时前使用。 */
  destroyRuntimes(): void {
    this.#fieldCascadeRuntime?.destroy()
    this.#optionFillRuntime?.destroy()
  }

  /** 销毁并清除两个运行时引用。 */
  releaseRuntimes(): void {
    this.#fieldCascadeRuntime?.destroy()
    this.#fieldCascadeRuntime = undefined
    this.#optionFillRuntime?.destroy()
    this.#optionFillRuntime = undefined
  }

  /** 装入新字段级联运行时；选项回填运行时随后构造时即可见它，与重建前的装入次序一致。 */
  installFieldCascade(runtime: DataViewFieldCascadeRuntime): void {
    this.#fieldCascadeRuntime = runtime
  }

  /** 接入当前空间使用的候选回填实例。 */
  installOptionFill(runtime: DataViewOptionFillRuntime): void {
    this.#optionFillRuntime = runtime
  }

  /** 让所有已登记监听重新订阅到新字段级联运行时。 */
  rebindListeners(runtime: DataViewFieldCascadeRuntime): void {
    for (const listener of this.#fieldCascadeListeners.keys()) {
      this.#fieldCascadeListeners.set(listener, runtime.onChange(listener))
    }
  }

  /** 登记监听；同一监听重复登记时先取消旧订阅。 */
  subscribeListener(runtime: DataViewFieldCascadeRuntime, listener: DataSetFieldCascadeListener): void {
    this.#fieldCascadeListeners.get(listener)?.()
    this.#fieldCascadeListeners.set(listener, runtime.onChange(listener))
  }

  /** 取消此前注册的联动监听。 */
  unsubscribeListener(listener: DataSetFieldCascadeListener): void {
    this.#fieldCascadeListeners.get(listener)?.()
    this.#fieldCascadeListeners.delete(listener)
  }

  /** 仅清空监听登记，不调用取消函数（DataSet 释放时随运行时销毁）。 */
  forgetListeners(): void {
    this.#fieldCascadeListeners.clear()
  }
}
