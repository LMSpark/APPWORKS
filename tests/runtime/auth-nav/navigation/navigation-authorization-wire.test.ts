import type { HttpResponse, RequestConfig } from '@spark-appworks/spark-utils'
import { HttpClientBase } from '@spark-appworks/spark-utils'
import { describe, expect, it } from 'vitest'

import { createNavigationAuthorizationReader } from '@/platform-adapters/resources/shared/navigation-authorization-wire'

class AuthorizationFixtureHttpClient extends HttpClientBase {
  public requestConfig: RequestConfig | null = null
  public businessCode = 200
  public result?: Record<string, unknown>
  public httpStatus = 200

  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requestConfig = config
    if (this.httpStatus !== 200) throw this.buildRequestError('fixture transport', config, {status: this.httpStatus})
    return {
      data: {
        Code: this.businessCode,
        Result: this.result ?? {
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
  it.each([{}, {Relations: []}, {TopMenus: null, LeftMenus: null}])('rejects incomplete menus %j', async result => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = result
    await expect(createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT'))
      .rejects.toThrow(/TopMenus.*LeftMenus/)
  })

  it.each([{TopMenus: []}, {LeftMenus: []}])('keeps explicit empty menus %j', async result => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = result
    await expect(createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT'))
      .resolves.toEqual({items: [], contexts: []})
  })

  it('preserves zero without coercing unrelated relation values into workflow states', async () => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = {LeftMenus: [{id: 'PAGE'}], Relations: [0, '0', ' 2 ', '', ' ', false, true, [], null, 'bad']
      .map((flowstate, index) => ({prowid: 'PAGE', childrowid: String(index), flowstate}))}
    const evidence = await createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT')
    expect(evidence.contexts.map(item => item.flowState)).toEqual([0, 0, 2, null, null, null, null, null, null, null])
  })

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

  it.each([
    {TopMenus: [{id: 'PAGE', SysId: 'OTHER', pid: 'ROOT'}]},
    {LeftMenus: [{id: 'PAGE', NavigationUrl: 'cfg:one', url:'cfg:other'}]},
    {LeftMenus: [{id: 'PAGE', NavigationUrl: 'cfg:one', conId:'A',conid:'B'}]},
    {LeftMenus: [{id: 'PAGE', NavigationUrl: 'cfg:one', conId:['A']}]},
    {TopMenus: [{id: 'PAGE', SysId: ['PROJECT']}]},
    {TopMenus: [{id: 'PAGE', SysId: ' '}]},
    {TopMenus: [{id: ['PAGE'], SysId: 'PROJECT'}]},
    {TopMenus: [{id: 'PAGE', pid: 'OTHER-ROOT'}]},
    {LeftMenus: [{id: 'PAGE', pid: ['GROUP']}]},
    {LeftMenus: [{id: 'GROUP', items: [{id: 'PAGE', SysId: 'OTHER'}]}]},
    {TopMenus: [{id: 'GROUP', items: [{id: 'PAGE', pid: 'OTHER'}]}]},
    {TopMenus: [{id: 'GROUP', items: [{id: 'PAGE', pid: null}]}]},
    {LeftMenus: [{id: 'A', pid: 'B'}, {id: 'B', pid: 'A'}]},
  ])('rejects conflicting menu identities without classifying them as a denial %j', async result => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = result
    await expect(createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT'))
      .rejects.toMatchObject({code: 0})
  })

  it('keeps the personal tree opening mode for top, nested and left entries including zero', async () => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = {TopMenus: [{id:'G', NavigationType:4, items:[{id:'A', NavigationType:0},{id:'B', NavigationType:1}]}],
      LeftMenus: [{id:'C', NavigationType:2},{id:'D', NavigationType:3}]}
    const result = await createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT','ROOT')
    expect(result.items).toMatchObject([{openMode:'subsystem',children:[{openMode:'embedded'},{openMode:'modal'}]},
      {openMode:'new-window'},{openMode:'current'}])
  })

  it.each([false,'2',1.5,5,-1,[],{}])('rejects malformed tree NavigationType %j', async value => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = {LeftMenus:[{id:'A',NavigationType:value}]}
    await expect(createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT','ROOT')).rejects.toThrow(/NavigationType/)
  })

  it('retains explicit parents across the two collections independently of sibling order', async () => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = {
      TopMenus: [{id: 'GROUP', pid: 'ROOT', SysId: 'PROJECT', status: 'maintenance'}],
      LeftMenus: [{id: 'PAGE', pid: 'GROUP', SysId: 'PROJECT', NavigationUrl: 'cfg:orders'}],
    }
    const result = await createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT')
    expect(result.items).toMatchObject([
      {id: 'GROUP', parentNodeId: 'ROOT', deliveryStatus: 'maintenance'},
      {id: 'PAGE', parentNodeId: 'GROUP', target: 'cfg:orders'},
    ])
  })

  it('preserves explicit top-level parents independently from an omitted pid', async () => {
    const http = new AuthorizationFixtureHttpClient()
    http.result = {TopMenus:[{id:'TOP', pid:null}], LeftMenus:[{id:'FLAT'}, {id:'HOME', pid:null}]}
    const {items} = await createNavigationAuthorizationReader(http).readNavigationAuthorization('PROJECT', 'ROOT')
    expect(items.map(row => row.parentNodeId)).toEqual([null, undefined, null])
    expect(items[1]).not.toHaveProperty('parentNodeId')
  })

  it('returns normalized backend authorization evidence without projecting a runtime menu', async () => {
    const http = new AuthorizationFixtureHttpClient()
    const evidence = await createNavigationAuthorizationReader(http)
      .readNavigationAuthorization('PROJECT-1', 'ROOT')

    expect(http.requestConfig).toMatchObject({
      method: 'GET',
      url: '/api/FormDesign/GetNavigationMenus/PROJECT-1/ROOT',
      cache: false,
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
