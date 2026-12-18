import {expect, it, vi} from 'vitest'
import {bodyText, button, click, defaultApp, http, open, pageUi, rowButtonFor} from './application-manager-page-test-setup'
import {settle} from './application-manager-page-harness'

it.each(['mismatch', 'readback', 'receipt'])('reports the original directory default outcome (%s)', async mode => {
  const {wrapper} = await open()
  const reason = mode === 'receipt' ? '回执中断' : mode === 'readback' ? '默认应用已提交，但回读失败' : '默认应用已提交，但回读结果与提交不一致'
  defaultApp.save.mockImplementationOnce(async () => {
    defaultApp.recovery = mode === 'receipt' ? 'receipt' : mode === 'readback' ? 'readback' : null
    throw Error(reason)
  })
  rowButtonFor(wrapper, 'needle description', '设为默认').click()
  await settle()
  expect(bodyText()).toContain(reason)
  expect(pageUi.showMessage).not.toHaveBeenCalledWith('已设为企业默认应用', 'success')
  if (mode === 'receipt') {
    expect(bodyText()).toContain('默认应用保存未确认')
    expect(button('核验原默认项目提交').disabled).toBe(false)
  } else {
    expect(bodyText()).not.toContain('默认应用保存未确认')
    expect(bodyText()).not.toContain('核验原默认项目提交')
    if (mode === 'readback') await click('核对默认项目回读')
    else expect(bodyText()).not.toContain('核对默认项目回读')
  }
  expect(defaultApp.save).toHaveBeenCalledExactlyOnceWith('APP-1', '')
  expect(defaultApp.verify).toHaveBeenCalledTimes(mode === 'readback' ? 1 : 0)
})

it.each(['receipt', 'readback'] as const)('hands portal %s to the directory without cancelling or resaving the application', async mode => {
  const {wrapper, view} = await open()
  rowButtonFor(wrapper, 'needle description', '编辑').click()
  await settle()
  const form = view('Base_AppSystemList', 'form')
  form.updateEditingValue('APP-1', 'AppName', '应用修改')
  const portal = [...document.body.querySelectorAll('.el-form-item')].find(item => item.textContent?.includes('租户门户'))
  portal?.querySelector<HTMLElement>('.el-switch')?.click()
  await settle()
  defaultApp.save.mockImplementationOnce(async () => {
    defaultApp.recovery = mode
    throw Error(mode === 'receipt' ? '回执中断' : '默认应用已提交，但回读失败')
  })
  await click('保存')
  expect(bodyText()).toContain('应用已保存')
  if (mode === 'receipt') {
    expect(bodyText()).toContain('租户门户未确认：回执中断')
    expect(button('核验原租户门户提交').disabled).toBe(false)
  } else {
    expect(bodyText()).toContain('默认应用已提交，但回读失败')
    expect(bodyText()).not.toContain('租户门户未确认')
    expect(button('核对租户门户回读').disabled).toBe(false)
  }
  const discard = vi.spyOn(form, 'discardEditingRows')
  await click('关闭')
  expect(discard).not.toHaveBeenCalled()
  await click(mode === 'receipt' ? '核验原默认项目提交' : '核对默认项目回读')
  expect(defaultApp.verify).toHaveBeenCalledOnce()
  expect(defaultApp.save).toHaveBeenCalledOnce()
  expect(http.saves.map(item => item.table)).toEqual(['Base_AppSystemList'])
})
