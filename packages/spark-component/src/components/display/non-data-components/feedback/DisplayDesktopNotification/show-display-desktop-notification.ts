/**
 * @module @spark-appworks/spark-component:components/display/non-data-components/feedback/DisplayDesktopNotification/show-display-desktop-notification
 * 职责：由标准桌面通知组件持有默认 Notification 实现，供页面服务默认路径调用。
 * 边界：只读取/申请授权并弹出已核对通知，不处理宿主覆盖，也不把拒绝收成成功。
 * AI用途：排查默认桌面通知是否仍绕过标准组件、由页面直调 Notification 时，用本模块确认唯一封装点。
 */

/** 浏览器系统通知授权状态；unsupported 表示当前环境没有 Notification API。 */
export type DisplayDesktopNotificationPermission = NotificationPermission | 'unsupported'

/** 弹出桌面通知的已核对输入。 */
export type DisplayDesktopNotificationOptions = {
  /** 通知标题 */
  title: string
  /** 通知正文 */
  body: string
  /** 同一业务键合并通知 */
  tag?: string
  /** 用户点击通知后回送 */
  onClick?: () => void
}

function attachDesktopNotificationMarker(): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  const marker = document.createElement('span')
  marker.className = 'r-desktop-notification'
  marker.hidden = true
  document.body.appendChild(marker)
  return marker
}

function hasNotificationApi(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && typeof Notification === 'function'
}

/** 读取当前桌面通知授权。环境不支持时返回 unsupported。 */
export function readDisplayDesktopNotificationPermission(): DisplayDesktopNotificationPermission {
  return hasNotificationApi() ? Notification.permission : 'unsupported'
}

/** 申请桌面通知授权。环境不支持时返回 unsupported。 */
export async function requestDisplayDesktopNotificationPermission(): Promise<DisplayDesktopNotificationPermission> {
  if (!hasNotificationApi() || typeof Notification.requestPermission !== 'function') return 'unsupported'
  const marker = attachDesktopNotificationMarker()
  try {
    return await Notification.requestPermission()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}

/** 通过标准桌面通知组件弹出通知。标题缺失、未授权或环境不支持时抛出。 */
export async function showDisplayDesktopNotification(options: DisplayDesktopNotificationOptions): Promise<void> {
  const title = options.title.trim()
  if (!title) throw new Error('桌面通知缺少正式标题')
  if (!hasNotificationApi()) throw new Error('当前环境不支持桌面通知')
  if (Notification.permission !== 'granted') throw new Error('桌面通知未获授权')
  const marker = attachDesktopNotificationMarker()
  try {
    const desktop = new Notification(title, {
      body: options.body,
      ...(options.tag === undefined || options.tag === '' ? {} : { tag: options.tag }),
    })
    if (typeof options.onClick === 'function') {
      desktop.onclick = () => {
        options.onClick?.()
      }
    }
    await Promise.resolve()
  } finally {
    window.setTimeout(() => marker?.remove(), 1000)
  }
}
