/**
 * @module app:views/features/integration/mp-open/ui/use-directory-selection
 * 职责：将小程序目录弹窗限定在原查询和原触发行。
 * 边界：不提供数据权限，详情和关联仍由各自的授权实例独立读取。
 * AI用途：在换页或更换查询后释放旧弹窗，避免相同键承接旧操作。
 */
import {ref, shallowRef, watch} from 'vue'
import type {DataView} from '@spark-appworks/spark-data'

type Selection<T> = Readonly<{
  key:T
  epoch:number
  view:DataView
  assertRead():void
  close(open:boolean):void
}>

/** 开窗、重查失效与延迟关闭均按本次选择处理。 */
export function useDirectorySelection<T>(expiredMessage:string){
  const selected=shallowRef<Selection<T>|null>(null)
  const selectionError=ref('')
  let epoch=0
  function select(key:T,view:DataView,assertRead:()=>void){
    assertRead()
    const own=++epoch
    selected.value={key,epoch:own,view,assertRead,close(open){
      if(!open && selected.value?.epoch===own)selected.value=null
    }}
  }
  watch(selected,(source,_,onCleanup)=>{
    if(!source)return
    const verify=()=>{
      if(selected.value!==source)return
      try{source.assertRead()}
      catch{
        selected.value=null
        selectionError.value=expiredMessage
      }
    }
    const events=['requestStateChanged','rowsChanged','configChanged','cleared'] as const
    for(const event of events)source.view.events.on(event,verify)
    onCleanup(()=>{for(const event of events)source.view.events.off(event,verify)})
  },{flush:'sync'})
  return {selected,selectionError,select}
}
