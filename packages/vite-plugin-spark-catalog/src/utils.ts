/**
 * SPARK 组件系统共享工具函数
 *
 */

/* --------------------------------------------------------------------------
 * 命名转换
 * ----------------------------------------------------------------------- */

export function toKebabCase(str: string): string {
  return str
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
}

export function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, '/')
}

/* --------------------------------------------------------------------------
 * 日志
 * ----------------------------------------------------------------------- */

export function createLogger(namespace: string) {
  const prefix = `[${namespace}]`
  return {
    info: (...args: unknown[]) => { console.info(prefix, ...args) },
    warn: (...args: unknown[]) => { console.warn(prefix, ...args) },
    error: (...args: unknown[]) => { console.error(prefix, ...args) },
    debug: (...args: unknown[]) => {
      if (process.env['DEBUG'] !== undefined) console.info(prefix, '(debug)', ...args)
    },
  }
}
