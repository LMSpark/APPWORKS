import {describe, expect, it} from 'vitest'
import {readReferenceTarget, resolveCrossProjectRefUrl} from '../router/cross-project-ref-route'
import {retainsNavigationReference} from '../navigation/runtime-target'

describe('跨应用引用刷新', () => {
  it('路由登记和装配采用同一个显式项目，保留本应用路径登记', () => {
    const node = {id: 'orders', title: '订单', refProjectId: 'sales', refPath: '@app:old/list?key=0#order'}
    expect(readReferenceTarget(node)).toEqual({projectId: 'sales', path: '/list?key=0#order'})
    expect(resolveCrossProjectRefUrl(node, '/apps/:projectId')).toBe('/apps/sales/list?key=0#order')
    expect(resolveCrossProjectRefUrl({...node, refPath: 'local'}, '/apps/:projectId')).toBe('/local')
  })

  const original = {id: 'orders', title: '订单', itemKind: 'ref' as const, refId: 'list', refProjectId: 'sales', refPath: '/list'}
  it('只允许唯一可用的原目标，展示顺序和标题可变', () => {
    const updated = {...original, title: '我的订单', order: 2}
    const parent = {id: 'group', title: '菜单', children: [updated]}
    expect(retainsNavigationReference([parent], original)).toBe(true)
    expect(retainsNavigationReference([parent, original], original)).toBe(false)
    expect(retainsNavigationReference([{...parent, disabled: true}], original)).toBe(false)
  })
  it.each([{refId: 'other'}, {refProjectId: 'other'}, {refPath: '/detail'}, {itemKind: 'page' as const},
    {path: '/__ref/other'}, {disabled: true}, {refBroken: true}])('拒绝替换或失效 %j', change => {
    expect(retainsNavigationReference([{...original, ...change}], original)).toBe(false)
  })
})
