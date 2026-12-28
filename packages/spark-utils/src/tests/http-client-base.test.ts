import { describe, expect, it, vi } from 'vitest'

import { requestAjaxResult } from '../http/ajax-result'
import { HttpClientBase } from '../http/HttpClientBase'
import type { HttpResponse, RequestConfig, RequestError } from '../http/types'

class CapturingHttpClient extends HttpClientBase {
  public captured: RequestConfig | null = null
  public responseData: unknown = null
  public transportError: Error | null = null

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.captured = config
    if (this.transportError !== null) throw this.transportError
    return { data: this.responseData, status: 200, statusText: 'OK', headers: {} }
  }
}

describe('HttpClientBase request URL ownership', () => {
  it('does not rewrite an endpoint that repeats the configured baseURL', async () => {
    const client = new CapturingHttpClient({ baseURL: '/api' })

    await client.get('/api/users')

    expect(client.captured).toMatchObject({ baseURL: '/api', url: '/api/users' })
  })

  it('unwraps only the current v4 envelope contract', async () => {
    const client = new CapturingHttpClient()
    client.responseData = {
      protocolVersion: 4,
      ok: true,
      data: { id: 'current' },
      context: { requestId: 'request-current' },
    }

    await expect(client.get('/current')).resolves.toEqual({ id: 'current' })
  })

  it('does not reinterpret a root-requestId payload as a current envelope', async () => {
    const client = new CapturingHttpClient()
    client.responseData = {
      ok: true,
      data: { id: 'removed-shape' },
      requestId: 'request-removed',
    }

    await expect(client.get('/removed-shape')).resolves.toEqual(client.responseData)
  })

  it.each(['preparation', 'dispatch check', 'adapter'] as const)('records whether the request reached transport: %s', async failureAt => {
    const dispatched = failureAt === 'adapter'
    const client = new CapturingHttpClient()
    client.transportError = new Error('adapter failure')
    const prepared = { url: '/failure', meta: { fixture: true } }
    const onTransportAttempt = vi.fn<(started: boolean) => void>()
    const onResponseError = vi.fn((error: RequestError) => error)
    client.interceptors.request.use({
      onRequest: () => {
        if (failureAt === 'preparation') throw new Error('request refused')
        return prepared
      },
      beforeDispatch: () => {
        if (failureAt === 'dispatch check') throw new Error('scope changed before transport')
      },
    })
    client.interceptors.response.use({ onResponseError })

    await expect(client.get('/failure', undefined, { onTransportAttempt })).rejects.toThrow(
      failureAt === 'preparation' ? 'request refused' : dispatched ? 'adapter failure' : 'scope changed before transport',
    )
    expect(client.captured).toBe(dispatched ? prepared : null)
    expect(onTransportAttempt.mock.calls).toEqual(dispatched ? [[false], [true]] : [[false]])
    const failure = onResponseError.mock.calls[0]?.[0]
    expect(failure?.name).toBe('RequestError')
    expect(onResponseError).toHaveBeenCalledExactlyOnceWith(failure, dispatched ? prepared : undefined)
  })
})

describe('AjaxResult outcome classification', () => {
  const config = {url: '/command', method: 'POST', retry: 0, meta: {silentHttpError: true}} as const

  it('按声明先取原文再解包，拒绝提前转数值的消息和非成功 Code',async()=>{
    const client=new CapturingHttpClient()
    const parseText=vi.fn((raw:string)=>({Code:raw==='refusal'?403:200,Result:raw}))
    client.responseData='9007199254740993'
    await expect(requestAjaxResult(client,config,{parseText})).resolves.toBe(client.responseData)
    expect(client.captured?.responseType).toBe('text')
    client.responseData='refusal'
    await expect(requestAjaxResult(client,config,{parseText})).rejects.toMatchObject({code:403})
    client.responseData={Code:200,Result:1}
    await expect(requestAjaxResult(client,config,{parseText})).rejects.toMatchObject({code:0})
    expect(parseText).toHaveBeenCalledTimes(2)
  })

  it.each([Number.NaN, Infinity, -Infinity])('keeps invalid Code %s distinct from a service refusal', async Code => {
    const client = new CapturingHttpClient()
    client.responseData = {Code, Message: 'rejected'}
    await expect(requestAjaxResult(client, config)).rejects.toMatchObject({name: 'AjaxResultError', code: 0})
  })

  it('classifies an HTTP error body by the same rule unless the caller needs the original error', async () => {
    const client = new CapturingHttpClient()
    const failure = Object.assign(new Error('transport'), {
      name: 'RequestError', config, status: 500, response: JSON.parse('{"Code":1e400}'),
    })
    client.transportError = failure
    await expect(requestAjaxResult(client, config)).rejects.toMatchObject({code: 0})
    await expect(requestAjaxResult(client, config, {preserveHttpError: true})).rejects.toBe(failure)
  })

  it('preserves a finite refusal and successful falsy payloads', async () => {
    const client = new CapturingHttpClient()
    client.responseData = {Code: 409, Message: 'conflict'}
    await expect(requestAjaxResult(client, config)).rejects.toMatchObject({code: 409, message: 'conflict'})
    for (const Result of [false, 0, null]) {
      client.responseData = {Code: 200, Result}
      await expect(requestAjaxResult(client, config)).resolves.toBe(Result)
    }
  })
})
