import {describe, expect, it} from 'vitest'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {readPermissionMenuRows} from '@/platform-adapters/resources/governance/user-app-authorization/permission-menus-resource'

class MenuHttp extends HttpClientBase {
  pages: Array<Readonly<{Count: number; Items: unknown[]}>> = []
  afterRead = (): void => {}
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    const index = typeof config.data === 'object' && config.data && 'index' in config.data && typeof config.data.index === 'number'
      ? config.data.index : 1
    const page = this.pages[index - 1]
    if (!page) throw new Error('缺少权限菜单页')
    this.afterRead()
    return {data: {Code: 200, Type: 'success', Result: page}, status: 200, statusText: 'OK', headers: {}}
  }
}

const scope = {token: 'scope', headers: {'X-AppId': 'homepage'}}

describe('permission menus resource', () => {
  it('reads every page and keeps unique menu keys', async () => {
    const http = new MenuHttp()
    http.pages = [{Count: 2, Items: [
      {rowid: 'A', prowid: '000000', FunName: '根', DefaultPermission: 'edit', permCodes: []},
      {rowid: 'B', prowid: 'A', FunName: '子', DefaultPermission: 'none', permCodes: []},
    ]}]
    const rows = await readPermissionMenuRows({
      sysId: 'APP-1', userId: 'U1', http, readScope: () => scope, assertCurrent: () => undefined,
    })
    expect(rows.map(row => row['rowid'])).toEqual(['A', 'B'])
  })

  it('rejects an incomplete page instead of returning a partial tree', async () => {
    const http = new MenuHttp()
    http.pages = [{Count: 2, Items: [{rowid: 'A', prowid: '000000', FunName: '根', permCodes: []}]}]
    await expect(readPermissionMenuRows({
      sysId: 'APP-1', userId: 'U1', http, readScope: () => scope, assertCurrent: () => undefined,
    })).rejects.toThrow('权限菜单分页结果不完整')
  })

  it('stops when the original request scope changes', async () => {
    const http = new MenuHttp()
    http.pages = [{Count: 1, Items: [{rowid: 'A', prowid: '000000', FunName: '根', permCodes: []}]}]
    let current = scope
    http.afterRead = () => {
      current = {token: 'other', headers: {'X-AppId': 'homepage'}}
    }
    await expect(readPermissionMenuRows({
      sysId: 'APP-1', userId: 'U1', http, readScope: () => current, assertCurrent: () => undefined,
    })).rejects.toThrow('权限菜单的原登录人或执行域已变化')
  })
})
