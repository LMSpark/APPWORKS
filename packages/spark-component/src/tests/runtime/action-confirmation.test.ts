import {expect,it,vi} from 'vitest'
import {createMemoryHistory,createRouter} from 'vue-router'
import {executeActionDescriptor} from '../../page/actions/action-executor'
import {buildPageService} from '../../page/services/buildPageService'

it.each(['confirm','cancel','nested','follow-up','unchanged','unselected'])(
  'keeps the chosen branch attached to its original confirmation (%s)',async mode=>{
    const service=buildPageService(createRouter({history:createMemoryHistory(),routes:[]}))
    const show=vi.spyOn(service,'showMessage').mockImplementation(()=>{})
    const message=(text:string)=>({action:'show-message' as const,message:text})
    const choice={action:'confirm' as const,message:'办理',onConfirm:message('办理'),onCancel:message('取消')}
    const root={action:'confirm' as const,message:'继续',onConfirm:choice,then:message('完成')}
    let calls=0
    service.showConfirm=async()=>{
      if(++calls===1){
        if(mode==='confirm'||mode==='nested')choice.onConfirm=choice.onCancel
        if(mode==='cancel')choice.onCancel=choice.onConfirm
        if(mode==='unselected')choice.onCancel=message('未选择')
        if(mode==='follow-up')root.then=choice.onCancel
      }
      return mode!=='cancel'
    }
    await executeActionDescriptor(mode==='nested'||mode==='follow-up'?root:choice,{
      getDataSet:()=>null,resolveView:()=>null,getRouter:()=>null,getPageService:()=>service,
    })
    expect(show.mock.calls.map(([text])=>text)).toEqual(mode==='unchanged'||mode==='unselected'?['办理']:[])
  })
