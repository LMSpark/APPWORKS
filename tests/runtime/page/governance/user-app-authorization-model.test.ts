import {describe, expect, it} from 'vitest'
import {
  buildUserAppAuthTree, createUserAppAuthorizationTitle, flattenUserAppAuthTree, resolveUserAppDefaultPermissionLabel,
} from '@/views/features/governance/user-app-authorization/model/user-app-authorization-model'

const labels = [
  {value: 'edit', label: '可见（页面默认功能）'},
  {value: 'none', label: '不可见（操作码）'},
]

describe('user app authorization projection', () => {
  it('builds a title from the viewed person and application names', () => {
    expect(createUserAppAuthorizationTitle({userName: '人员甲', appName: '示例应用'})).toBe('人员甲在示例应用中的权限')
    expect(createUserAppAuthorizationTitle({userName: '', appName: ''})).toBe('用户应用权限查看')
  })

  it('maps known default permissions and leaves unknown values unconfigured', () => {
    expect(resolveUserAppDefaultPermissionLabel('edit', labels)).toBe('可见（页面默认功能）')
    expect(resolveUserAppDefaultPermissionLabel('', labels)).toBe('未配置')
    expect(resolveUserAppDefaultPermissionLabel('missing', labels)).toBe('未配置')
  })

  it('keeps child menus under their parent and promotes missing parents to roots', () => {
    const tree = buildUserAppAuthTree([
      {rowid: 'ROOT', prowid: '000000', FunName: '根功能', DefaultPermission: 'edit',
        permCodes: JSON.stringify([{Nodetext: '查看', hasPermission: true}])},
      {rowid: 'CHILD', prowid: 'ROOT', FunName: '子功能', DefaultPermission: 'none',
        permCodes: JSON.stringify([{Nodetext: '编辑', hasPermission: false}])},
      {rowid: 'ORPHAN', prowid: 'MISSING', FunName: '失亲功能', DefaultPermission: '', permCodes: '[]'},
    ], labels)
    expect(tree.map(node => node.rowid)).toEqual(['ROOT', 'ORPHAN'])
    expect(tree[0]?.children.map(node => node.rowid)).toEqual(['CHILD'])
    expect(flattenUserAppAuthTree(tree).map(node => [node.rowid, node.depth, node.defaultPermissionLabel])).toEqual([
      ['ROOT', 0, '可见（页面默认功能）'],
      ['CHILD', 1, '不可见（操作码）'],
      ['ORPHAN', 0, '未配置'],
    ])
  })
})
