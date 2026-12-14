/**
 * @module @spark-appworks/spark-component:components/fields/data-components/composables/state/useHtmlEditorState
 * 职责：提供 useHtmlEditorState（未注册组件类型）相关的组合式状态或行为封装，复用字段值、选项、权限、动作和交互控制逻辑。
 * 边界：只服务 field-level/data-field 的 setup/runtime 组合，不直接声明页面配置，也不替代组件 props。
 * AI用途：需要理解 use html editor state 的响应式状态来源、值转换或事件副作用时，使用本模块定位实际运行规则。
 */
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import type { DataRow } from '@spark-appworks/spark-data'
import type { Ref } from 'vue'
import type { ValueRef } from '../../../../shared-types.js'
import { sanitizeRichTextHtml } from '../value/richTextHtmlPolicy.js'

/** Use Html Editor State Options 的调用配置。 */
type UseHtmlEditorStateOptions = {
    /** editor Ref 字段。 */
editorRef: Ref<HTMLElement | null>
    /** 捕获视图、行和字段的当前绑定代次。 */
captureBindingGuard: () => () => boolean
    /** field Value 字段。 */
fieldValue: ValueRef<unknown>
    /** 是否 is Current Field Editable。 */
isCurrentFieldEditable: ValueRef<boolean>
    /** sync Value 回调。 */
syncValue: (value: string) => void
    /** emit Update 回调。 */
emitUpdate: (value: string) => void
    /** get Row Raw Value 回调。 */
getRowRawValue: (row: DataRow) => unknown
    /** 读取当前宿主图片上传器（随 props 变化）；上传器返回已持久化的图片地址，缺省时不提供图片插入。 */
readImageUploader?: () => ((file: File) => Promise<string>) | undefined
    /** 图片上传进行数与最近错误的变化通知。 */
onImageUploadState?: ((state: RichTextImageUploadState) => void) | undefined}

/** 富文本图片上传状态：pending 为进行中的上传数，error 为最近一次失败原因（成功开始新上传时清空）。 */
export type RichTextImageUploadState = Readonly<{pending: number; error: string}>

export function stripHtml(value: unknown): string {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function useHtmlEditorState(options: UseHtmlEditorStateOptions) {
  const sourceMode = ref(false)
  /** 展示与编辑面一律使用白名单清洗后的 HTML，存储值中的脚本/事件属性不进入 DOM。 */
  const htmlValue = computed(() => sanitizeRichTextHtml(options.fieldValue.value))
  const plainValue = computed(() => stripHtml(htmlValue.value))
  /** 源码模式的本地输入缓冲：未闭合标签在输入过程中不被清洗改写，回写值始终为清洗结果。 */
  const sourceDraft = ref(htmlValue.value)
  let lastEmitted: string | undefined

  function syncEditorSurface(): void {
    if (sourceMode.value) return
    if (options.editorRef.value && options.editorRef.value.innerHTML !== htmlValue.value) {
      options.editorRef.value.innerHTML = htmlValue.value
    }
  }

  function updateValue(value: string): void {
    const current = options.captureBindingGuard()
    if (!current() || !options.isCurrentFieldEditable.value) return
    const sanitized = sanitizeRichTextHtml(value)
    lastEmitted = sanitized
    options.emitUpdate(sanitized)
    // 宿主更新回调可以切行或释放字段，不能把本次输入续写给新目标。
    if (current()) options.syncValue(sanitized)
  }

  function handleSourceChange(value: string): void {
    if (!sourceMode.value || !options.isCurrentFieldEditable.value) return
    sourceDraft.value = value
    updateValue(value)
  }

  let formatting = false
  function handleSurfaceInput(event: Event): void {
    const surface = options.editorRef.value
    if (formatting || !surface || sourceMode.value || event.currentTarget !== surface) return
    if (!options.isCurrentFieldEditable.value) {
      syncEditorSurface()
      return
    }
    updateValue(surface.innerHTML)
  }

  function applyCommand(command: string): void {
    const surface = options.editorRef.value
    if (!surface || formatting || sourceMode.value || !options.isCurrentFieldEditable.value) return
    const owner = surface.ownerDocument
    const current = options.captureBindingGuard()
    const editable = () => current() && options.editorRef.value === surface && !sourceMode.value && options.isCurrentFieldEditable.value
    surface.focus()
    // 文档命令作用于当前选区；聚焦回调可能已经切换字段或将焦点交给另一实例。
    const selection = owner.getSelection()
    if (!editable() || owner.activeElement !== surface || selection?.rangeCount !== 1
      || !surface.contains(selection.getRangeAt(0).commonAncestorContainer) || typeof owner.execCommand !== 'function') return
    const before = surface.innerHTML
    // 浏览器可能在命令返回前同步发送 input，统一按最终编辑面回写一次。
    formatting = true
    try {
      owner.execCommand(command, false)
    } finally {
      formatting = false
    }
    if (editable() && surface.innerHTML !== before) updateValue(surface.innerHTML)
  }

  function toggleSourceMode(): void {
    sourceMode.value = !sourceMode.value
    if (sourceMode.value) sourceDraft.value = htmlValue.value
    void nextTick(() => syncEditorSurface())
  }

  /**
   * 选择图片后经宿主上传器取得持久地址再插入；上传期间与失败状态通过 imageUploadState 呈现，宿主据此阻止保存。
   * 上传返回前字段已切换或不可编辑时丢弃结果，不插入到其他值。
   */
  const imageUploadPending = ref(0)
  const imageUploadError = ref('')
  type ImageInsertion = Readonly<{isCurrent: () => boolean; file: File; baseline: string; surface: HTMLElement}>
  const failedImage = shallowRef<ImageInsertion>()
  const canRetryImage = computed(() => failedImage.value !== undefined)
  function reportImageState(): void {
    options.onImageUploadState?.({pending: imageUploadPending.value, error: imageUploadError.value})
  }
  // 即使两次绑定的 HTML 完全一致，也要释放前一次编辑的草稿、重试与保存限制。
  watch(options.captureBindingGuard, () => {
    lastEmitted = undefined
    sourceDraft.value = htmlValue.value
    syncEditorSurface()
    failedImage.value = undefined
    if (!imageUploadPending.value && !imageUploadError.value) return
    imageUploadPending.value = 0
    imageUploadError.value = ''
    reportImageState()
  })
  function assertImageTarget(insertion: ImageInsertion): void {
    if (!insertion.isCurrent() || options.editorRef.value !== insertion.surface || sourceMode.value || !options.isCurrentFieldEditable.value
      || (htmlValue.value !== insertion.baseline && lastEmitted !== htmlValue.value)) throw new Error('原编辑字段已变化，图片未插入')
  }
  async function uploadImage(insertion: ImageInsertion): Promise<void> {
    const upload = options.readImageUploader?.()
    if (!insertion.isCurrent() || !upload || imageUploadPending.value > 0) return
    imageUploadPending.value++
    imageUploadError.value = ''
    reportImageState()
    let confirmed = false
    try {
      assertImageTarget(insertion)
      const src = await upload(insertion.file)
      confirmed = true
      assertImageTarget(insertion)
      const image = document.createElement('img')
      image.setAttribute('src', src)
      image.setAttribute('alt', insertion.file.name)
      const safeImage = sanitizeRichTextHtml(image.outerHTML)
      if (!safeImage.includes('<img')) throw new Error('图片地址未通过富文本安全策略')
      updateValue(insertion.surface.innerHTML + safeImage)
      failedImage.value = undefined
    } catch (error) {
      if (insertion.isCurrent()) {
        if (confirmed && failedImage.value === insertion) failedImage.value = undefined
        if (!confirmed) failedImage.value ??= insertion
        imageUploadError.value = error instanceof Error ? error.message : String(error)
      }
    } finally {
      if (insertion.isCurrent()) {
        imageUploadPending.value--
        reportImageState()
      }
    }
  }

  async function insertImage(file: File): Promise<void> {
    const surface = options.editorRef.value
    if (!surface || sourceMode.value || !options.isCurrentFieldEditable.value) return
    if (!/^image\/(?:gif|jpeg|png|webp)$/i.test(file.type) && !/\.(?:gif|jpe?g|png|webp)$/i.test(file.name)) {
      imageUploadError.value = '仅支持 png/jpg/gif/webp 图片'
      reportImageState()
      return
    }
    await uploadImage({file, isCurrent: options.captureBindingGuard(), baseline: htmlValue.value, surface})
  }

  function retryImage(): void {
    if (failedImage.value) void uploadImage(failedImage.value)
  }

  function handleImageSelect(event: Event): void {
    const input = event.target
    if (!(input instanceof HTMLInputElement)) return
    const file = input.files?.[0]
    input.value = ''
    if (file) void insertImage(file)
  }

  function getPlainTableValue(row: DataRow): string {
    return stripHtml(options.getRowRawValue(row))
  }

  // 只读时仅保留当前许可下可展示的值，不继续显示编辑期间未闭合的源码。
  watch(() => options.isCurrentFieldEditable.value, editable => {
    if (editable) return
    lastEmitted = undefined
    sourceDraft.value = htmlValue.value
    syncEditorSurface()
  })

  watch(htmlValue, value => {
    if (value !== lastEmitted) sourceDraft.value = value
    syncEditorSurface()
  })

  onMounted(() => {
    syncEditorSurface()
  })

  return {
    sourceMode,
    sourceDraft,
    htmlValue,
    plainValue,
    imageUploadPending,
    imageUploadError,
    canRetryImage,
    retryImage,
    handleSourceChange,
    handleSurfaceInput,
    handleImageSelect,
    insertImage,
    applyCommand,
    toggleSourceMode,
    getPlainTableValue,
  }
}
