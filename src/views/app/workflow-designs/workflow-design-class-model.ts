/**
 * @module app:views/app/workflow-designs/workflow-design-class-model
 * 职责：WorkflowDesigns 按根类读取 ClassModel 知识，整理为类、构造器、属性与方法的参考选项。
 * 边界：只读知识并整理文本，不修改设计稿。
 * AI用途：排查设计页 ClassModel 参考面板的查询或文档内容时，从本模块定位。
 */
import {onBeforeUnmount, ref, watch, type Ref} from 'vue'
import type {DataView} from '@spark-appworks/spark-data'
import {WorkerClassModelKnowledgeProvider} from '@spark-appworks/spark-ai/class-model'
import {classModelKnowledgeWorkerUrl, getDtsClassModelManifestUrl} from '@/services/class-model-artifacts/artifact-urls'

/** 一段可读文档：JSDoc 原文优先，其次摘要。 */
type ClassModelDoc = {
  /** 从当前声明读取的完整说明原文，供工作流设计器展示成员用法。 */
  jsdoc: string
  /** 摘要。 */
  summary: string
}

/** 类的方法。 */
type ClassModelMethodOption = ClassModelDoc & {
  /** 方法名。 */
  name: string
  /** 签名。 */
  signature: string
}

/** 类的属性。 */
type ClassModelAttributeOption = ClassModelDoc & {
  /** 属性名。 */
  name: string
  /** 类型文本。 */
  typeText: string
}

/** 类的构造器。 */
type ClassModelConstructorOption = ClassModelDoc & {
  /** 签名。 */
  signature: string
}

/** 一个类及其构造器、属性与方法。 */
export type ClassModelOption = ClassModelDoc & {
  /** 类名。 */
  kind: string
  /** 构造器，null 表示未声明。 */
  constructorSignature: ClassModelConstructorOption | null
  /** 属性。 */
  attributes: ClassModelAttributeOption[]
  /** 方法。 */
  methods: ClassModelMethodOption[]
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null
}

function textOf(value: Record<string, unknown>, field: string): string {
  const text = value[field]
  return typeof text === 'string' ? text.trim() : ''
}

function records(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.flatMap(item => {const found = record(item); return found ? [found] : []}) : []
}

function doc(value: Record<string, unknown>): ClassModelDoc {
  return {jsdoc: textOf(value, 'jsdoc'), summary: textOf(value, 'summary')}
}

/** 按设计实例隔离知识面板，根类输入只影响查询，不写入工作稿。 */
export function useWorkflowClassModel(workflowId: Readonly<Ref<string>>, workflow: () => DataView | undefined) {
  const classModelRoot = ref('')
  const classModelOptions = ref<ClassModelOption[]>([])
  const classModelActive = ref<ClassModelOption | null>(null)
  const classModelLoading = ref(false)
  const classModelError = ref('')
  let active = true
  let knowledgeQuery: AbortController | undefined

  /** 即使两个工作流根类相同，前次详情与未返回的结果也只属于原设计。 */
  function clearClassModel(): void {
    knowledgeQuery?.abort()
    knowledgeQuery = undefined
    classModelActive.value = null
    classModelOptions.value = []
    classModelLoading.value = false
    classModelError.value = ''
  }

  watch([workflowId, classModelRoot, workflow], clearClassModel, {flush: 'sync'})

  function selectClassModel(option: ClassModelOption): void {
    if (active && classModelOptions.value.includes(option)) classModelActive.value = option
  }

  async function queryClassModel(): Promise<void> {
    if (!active || !workflow()) return
    clearClassModel()
    const root = classModelRoot.value.trim()
    if (!root) {classModelError.value = 'Root Class 不能为空'; return}
    const request = new AbortController()
    knowledgeQuery = request
    classModelLoading.value = true
    try {
      const options = await queryWorkflowClassModel(root, request.signal)
      if (knowledgeQuery === request) classModelOptions.value = options
    } catch (error) {
      if (knowledgeQuery === request) classModelError.value = `ClassModel 读取失败: ${error instanceof Error ? error.message : String(error)}`
    } finally {
      if (knowledgeQuery === request) {
        knowledgeQuery = undefined
        classModelLoading.value = false
      }
    }
  }

  onBeforeUnmount(() => {
    active = false
    clearClassModel()
  })
  return {classModelRoot, classModelOptions, classModelActive, classModelLoading, classModelError, queryClassModel, selectClassModel}
}

/** 每次查询独占 Worker。设计切换、脚本装载失败和查询结束都释放本次资源。 */
async function queryWorkflowClassModel(rootClassName: string, signal: AbortSignal): Promise<ClassModelOption[]> {
  signal.throwIfAborted()
  const dtsClassModelManifestUrl = getDtsClassModelManifestUrl()
  const worker = new Worker(classModelKnowledgeWorkerUrl, {type: 'module'})
  try {
    const provider = new WorkerClassModelKnowledgeProvider(worker, {rootClassName, dtsClassModelManifestUrl})
    return await new Promise<ClassModelOption[]>((resolve, reject) => {
      const cancel = () => reject(new Error('已取消 ClassModel 查询'))
      const failed = () => reject(new Error('ClassModel 工作线程加载失败'))
      signal.addEventListener('abort', cancel, {once: true})
      worker.addEventListener('error', failed, {once: true})
      void provider.query({includeMembers: true}).then(readClassModelOptions).then(resolve, reject)
    })
  } finally {
    worker.terminate()
  }
}

/** 整理知识查询结果；缺名称的类和成员不列出。 */
export function readClassModelOptions(value: unknown): ClassModelOption[] {
  return records(record(value)?.['models']).flatMap(model => {
    const kind = textOf(model, 'kind') || textOf(model, 'name')
    if (!kind) return []
    const constructor = record(model['constructorSignature'])
    const signature = constructor ? textOf(constructor, 'signature') : ''
    return [{kind, ...doc(model),
      constructorSignature: constructor && signature ? {...doc(constructor), signature} : null,
      attributes: records(model['attributes']).flatMap(item => textOf(item, 'name')
        ? [{name: textOf(item, 'name'), typeText: textOf(item, 'typeText'), ...doc(item)}] : []),
      methods: records(model['methods']).flatMap(item => textOf(item, 'name')
        ? [{name: textOf(item, 'name'), signature: textOf(item, 'signature'), ...doc(item)}] : [])}]
  })
}

/** 文档文本：JSDoc 原文优先，其次摘要，都没有时提示无文档。 */
export function classModelDocText(item: Readonly<Partial<ClassModelDoc>>): string {
  return [item.jsdoc, item.summary].map(text => text?.trim() ?? '').find(text => text !== '') ?? 'No JSDoc.'
}
