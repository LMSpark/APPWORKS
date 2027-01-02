import {describe, expect, it} from 'vitest'
import {
  encodeAuthDraft, emptyAuthDraft, projectAuthDraft, resolveAuthObjectName, retainCurrentFunctionOptionIds,
} from '@/views/features/governance/navigation-permission/ui/navigation-permission-grants'

describe('导航权限授权投影', () => {
  it('只保留当前节点仍存在的功能选项', () => {
    expect(retainCurrentFunctionOptionIds(['A', 'B', 'A', 'C'], ['B', 'C'])).toEqual(['B', 'C'])
  })

  it('岗位授权未选具体岗位时显示并写回所有岗位', () => {
    const draft = projectAuthDraft({
      rowid: 'AUTH-1', granttype: 1, valueType: 'depRank', QID: '', QName: '',
      roleClassId: '2', roleClassName: '二级机构', functionoption: 'OPT-1,OLD',
    }, ['OPT-1'])
    expect(resolveAuthObjectName(draft)).toBe('所有岗位')
    expect(encodeAuthDraft(draft, {pageId: 'SPACE-1', funCode: 'FUN-1', currentOptionIds: ['OPT-1']})).toMatchObject({
      QID: '', QName: '所有岗位', functionoption: 'OPT-1', pageID: 'SPACE-1', FunCode: 'FUN-1', contenttype: 0,
    })
  })

  it('宿主与宿主字段同时配置时拒绝写入', () => {
    const draft = emptyAuthDraft(0, 'SPACE-1', 'FUN-1')
    draft.roleClassId = 'CLASS-1'
    draft.QID = 'ROLE-1'
    draft.QName = '管理员'
    draft.valueType = 'role'
    draft.masterId = 'HOST-1'
    draft.mastervaluefield = 'projectId'
    expect(() => encodeAuthDraft(draft, {pageId: 'SPACE-1', funCode: 'FUN-1', currentOptionIds: []})).toThrow('宿主与宿主字段不能同时配置')
  })

  it('角色授权缺少角色时拒绝写入', () => {
    const draft = emptyAuthDraft(0, 'SPACE-1', 'FUN-1')
    draft.roleClassId = 'CLASS-1'
    expect(() => encodeAuthDraft(draft, {pageId: 'SPACE-1', funCode: 'FUN-1', currentOptionIds: []})).toThrow('请选择角色')
  })
})
