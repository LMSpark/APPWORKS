import type { HttpResponse, RequestConfig } from '@spark-appworks/spark-utils'
import { HttpClientBase } from '@spark-appworks/spark-utils'
import { describe, expect, it } from 'vitest'

import { createNavigationAuthorizationReader } from '@/platform-adapters/resources/shared/navigation-authorization-wire'

class AuthorizationFixtureHttpClient extends HttpClientBase {
  public requestConfig: RequestConfig | null = null
  public businessCode = 200
  public httpStatus = 200

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requestConfig = config
    if (this.httpStatus !== 200) throw this.buildRequestError('fixture transport', config, {status: this.httpStatus})
    return {
      data: {
        Code: this.businessCode,
        Result: {
          TopMenus: [{
            id: 'MODULE',
            items: [{ id: 'PAGE', NavigationUrl: 'vue:payroll/audit', conId: 'FORM-1', items: [] }],
          }],
          LeftMenus: [],
          Relations: [{ rowid: 'REL-1', prowid: 'PAGE', childrowid: 'CONTEXT-1', title: '期间' }],
        },
      },
      status: 200,
      statusText: 'OK',
      headers: {},
    }
  }
}

describe('navigation authorization wire', () => {
  it.each(['http', 'business'])('attributes %s denial to the project of the formal menu request', async mode => {
    const http = new AuthorizationFixtureHttpClient()
    if (mode === 'http') http.httpStatus = 403
    else http.businessCode = 403
    await expect(createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT-1', 'ROOT'))
      .rejects.toMatchObject({deniedNavigationProjectId: 'PROJECT-1'})
  })

  it('keeps transport failure and former credentials distinguishable from formal menu denial', async () => {
    const http = new AuthorizationFixtureHttpClient()
    const reader = createNavigationAuthorizationReader(http)
    http.httpStatus = 401
    await expect(reader.readNavigationAuthorization('PROJECT-1', 'ROOT')).rejects.toMatchObject({status: 401})
    http.httpStatus = 200
    http.businessCode = 500
    await expect(reader.readNavigationAuthorization('PROJECT-1', 'ROOT')).rejects.not.toHaveProperty('deniedNavigationProjectId')
  })

  it('returns normalized backend authorization evidence without projecting a runtime menu', async () => {
    const http = new AuthorizationFixtureHttpClient()
    const evidence = await createNavigationAuthorizationReader(http)
      .readNavigationAuthorization('PROJECT-1', 'ROOT')

    expect(http.requestConfig).toMatchObject({
      method: 'GET',
      url: '/api/FormDesign/GetNavigationMenus/PROJECT-1/ROOT',
    })
    expect(evidence.items).toEqual([{
      id: 'MODULE',
      target: '',
      targetKind: 'empty',
      formKey: null,
      children: [{
        id: 'PAGE',
        target: 'vue:payroll/audit',
        targetKind: 'vue',
        formKey: 'FORM-1',
        children: [],
      }],
    }])
    expect(evidence.contexts).toEqual([expect.objectContaining({ navigationId: 'PAGE' })])
  })
})
