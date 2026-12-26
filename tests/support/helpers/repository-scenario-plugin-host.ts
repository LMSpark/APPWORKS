/**
 * 场景中间件进程内宿主。只提供监听地址、对端、请求头和原始字节流，不绑定套接字。
 */
import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import type { Plugin } from 'vite'

const DEFAULT_PORT = 4173

type MiddlewareHandler = (request: IncomingMessage, response: MemoryServerResponse, next: () => void) => void

/** 进程内请求输入。body 保持原始字节，不预解析 JSON。 */
export type RepositoryScenarioPluginRequest = {
  method?: string
  path: string
  headers?: Record<string, string>
  body?: string | Uint8Array
}

/** 进程内响应。等待 end 后再读状态和正文。 */
export type RepositoryScenarioPluginResponse = {
  status: number
  headers: Record<string, string>
  text: string
  json: () => unknown
}

/** 进程内插件宿主。origin 只用于 Host / Origin 输入，不表示真实监听。 */
export type RepositoryScenarioPluginHost = {
  origin: string
  port: number
  request: (input: RepositoryScenarioPluginRequest) => Promise<RepositoryScenarioPluginResponse>
}

type StartPluginHostOptions = {
  host?: string
  port?: number
  remoteAddress?: string
  beforePlugins?: (request: IncomingMessage) => void
}

type RepositoryScenarioPluginServer = {
  httpServer: {
    address: () => { address: string; family: string; port: number }
  }
  middlewares: {
    use: (handler: MiddlewareHandler) => void
  }
}

class MemoryServerResponse {
  statusCode = 200
  headersSent = false
  destroyed = false
  private readonly headers = new Map<string, string>()
  private readonly chunks: Buffer[] = []
  private readonly listeners = new Map<string, Array<(error?: unknown) => void>>()

  setHeader(name: string, value: string | number | readonly string[]): this {
    this.headers.set(name.toLowerCase(), Array.isArray(value) ? value.join(', ') : String(value))
    return this
  }

  write(chunk: unknown): boolean {
    this.chunks.push(encodeChunk(chunk))
    return true
  }

  end(chunk?: unknown): this {
    if (chunk !== undefined) this.chunks.push(encodeChunk(chunk))
    this.headersSent = true
    this.emit('finish')
    this.emit('close')
    return this
  }

  once(event: string, listener: (error?: unknown) => void): this {
    const current = this.listeners.get(event) ?? []
    current.push(listener)
    this.listeners.set(event, current)
    return this
  }

  emit(event: string, error?: unknown): void {
    const current = this.listeners.get(event) ?? []
    this.listeners.delete(event)
    for (const listener of current) listener(error)
  }

  readText(): string {
    return Buffer.concat(this.chunks).toString('utf8')
  }

  readHeaders(): Record<string, string> {
    return Object.fromEntries(this.headers)
  }
}

function encodeChunk(chunk: unknown): Buffer {
  if (typeof chunk === 'string') return Buffer.from(chunk)
  if (chunk instanceof Uint8Array) return Buffer.from(chunk)
  throw new TypeError('repository scenario response chunk must be bytes or string')
}

function normalizeHeaders(headers: Record<string, string> | undefined): IncomingMessage['headers'] {
  const normalized: IncomingMessage['headers'] = {}
  for (const [name, value] of Object.entries(headers ?? {})) {
    normalized[name.toLowerCase()] = value
  }
  return normalized
}

function createIncomingRequest(input: {
  method: string
  url: string
  headers: IncomingMessage['headers']
  body: Uint8Array
  remoteAddress: string
  localPort: number
}): IncomingMessage {
  const socket = new Socket()
  Object.defineProperty(socket, 'remoteAddress', { configurable: true, value: input.remoteAddress })
  Object.defineProperty(socket, 'localPort', { configurable: true, value: input.localPort })
  const request = new IncomingMessage(socket)
  request.method = input.method
  request.url = input.url
  request.headers = input.headers
  if (input.body.byteLength > 0) request.push(Buffer.from(input.body))
  request.push(null)
  return request
}

function encodeBody(body: string | Uint8Array | undefined): Uint8Array {
  if (body === undefined) return new Uint8Array()
  return typeof body === 'string' ? new TextEncoder().encode(body) : body
}

function configureRepositoryScenarioPlugin(plugin: Plugin, server: RepositoryScenarioPluginServer): void {
  const hook = plugin.configureServer
  if (typeof hook === 'function') {
    Reflect.apply(hook, undefined, [server])
    return
  }
  if (hook && typeof hook === 'object' && typeof hook.handler === 'function') {
    Reflect.apply(hook.handler, undefined, [server])
    return
  }
  throw new Error('repository scenario plugin configureServer is missing')
}

/** 调用真实插件 configureServer，在进程内派发请求。 */
export function startRepositoryScenarioPluginHost(
  plugin: Plugin,
  options: StartPluginHostOptions = {},
): RepositoryScenarioPluginHost {
  const host = options.host ?? '127.0.0.1'
  const port = options.port ?? DEFAULT_PORT
  const remoteAddress = options.remoteAddress ?? '127.0.0.1'
  const handlers: MiddlewareHandler[] = []
  const server: RepositoryScenarioPluginServer = {
    httpServer: {
      address: () => ({ address: host, family: 'IPv4', port }),
    },
    middlewares: {
      use: (handler: MiddlewareHandler) => {
        handlers.push((request, response, next) => {
          Reflect.apply(handler, undefined, [request, response, next])
        })
      },
    },
  }
  configureRepositoryScenarioPlugin(plugin, server)

  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    async request(input) {
      const body = encodeBody(input.body)
      const headers = normalizeHeaders({
        host: `127.0.0.1:${port}`,
        ...(body.byteLength === 0 ? {} : { 'content-length': String(body.byteLength) }),
        ...input.headers,
      })
      const request = createIncomingRequest({
        method: input.method ?? 'GET',
        url: input.path,
        headers,
        body,
        remoteAddress,
        localPort: port,
      })
      options.beforePlugins?.(request)
      const response = new MemoryServerResponse()
      await new Promise<void>((resolve, reject) => {
        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          resolve()
        }
        response.once('finish', finish)
        response.once('close', finish)
        response.once('error', reject)
        let index = 0
        const next = () => {
          const handler = handlers[index++]
          if (handler) handler(request, response, next)
          else {
            response.statusCode = 404
            response.end()
          }
        }
        try {
          next()
        } catch (error) {
          reject(error)
        }
      })
      request.socket.destroy()
      const text = response.readText()
      return {
        status: response.statusCode,
        headers: response.readHeaders(),
        text,
        json: () => JSON.parse(text),
      }
    },
  }
}
