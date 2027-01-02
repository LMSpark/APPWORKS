import {describe, expect, it} from 'vitest'
import {
  encodeAuthFields, omitFunctionOptionId, projectAuthFields,
} from '@/views/features/data-platform/data-set-management/ui/data-set-auth-fields'

describe('数据空间授权字段投影', () => {
  it('按明细名单还原可写、必填和显示方式', () => {
    expect(projectAuthFields(
      [{name: 'Name', label: '名称'}, {name: 'Secret', label: '密文'}, {name: 'Hidden', label: '隐藏'}],
      {AllowEditFields: 'Secret', RequiredFields: 'Name', DesensitizationFields: 'Secret', displayNoneFields: 'Hidden'},
    )).toEqual([
      {name: 'Name', label: '名称', editable: true, required: true, showMode: 'display'},
      {name: 'Secret', label: '密文', editable: true, required: false, showMode: 'masked'},
      {name: 'Hidden', label: '隐藏', editable: false, required: false, showMode: 'displayNone'},
    ])
  })

  it('把字段选择写回明细名单且必填字段不进入可编辑名单', () => {
    expect(encodeAuthFields([
      {name: 'Name', label: '名称', editable: true, required: true, showMode: 'display'},
      {name: 'Secret', label: '密文', editable: true, required: false, showMode: 'masked'},
      {name: 'Hidden', label: '隐藏', editable: false, required: false, showMode: 'displayNone'},
    ])).toEqual({
      AllowEditFields: 'Secret',
      RequiredFields: 'Name',
      DesensitizationFields: 'Secret',
      displayNoneFields: 'Hidden',
    })
  })

  it('删除功能标签时只去掉该编号并保留其余选项', () => {
    expect(omitFunctionOptionId('A,B,A,C', 'B')).toEqual({removed: true, functionoption: 'A,C'})
    expect(omitFunctionOptionId('A,C', 'B')).toEqual({removed: false, functionoption: 'A,C'})
  })
})
