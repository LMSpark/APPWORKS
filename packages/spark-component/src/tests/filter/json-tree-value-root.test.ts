import {afterEach,expect,it} from 'vitest'
import {mount,flushPromises,type VueWrapper} from '@vue/test-utils'
import ElementPlus,{ElInput,ElInputNumber,ElSelect} from 'element-plus'
import VXETable,{VxeTable} from 'vxe-table'
import JsonTreeEditor from '../../components/editors/JsonTreeEditor.vue'

const wrappers:VueWrapper[]=[]
afterEach(()=>wrappers.splice(0).forEach(wrapper=>wrapper.unmount()))
async function editor(text:string,rootKind:'document'|'value'='value'){
 const wrapper=mount(JsonTreeEditor,{attachTo:document.body,props:{modelValue:text,rootKind},global:{plugins:[ElementPlus,VXETable],stubs:{JsonTreeEditor:false}}})
 wrappers.push(wrapper);await flushPromises();return wrapper
}
it.each(['null','false','0','""','"text"','[]','{}'])('represents %s as an actual editable root without publishing on load',async text=>{
 const wrapper=await editor(text),table=wrapper.getComponent(VxeTable),root=table.props('data')![0]!
 expect(root.path).toEqual([]);expect(root.typeEditable).toBe(true);expect(root.deletable).toBe(false);expect(root.keyEditable).toBe(false)
 expect(wrapper.find('[data-json-repair-input]').exists()).toBe(false)
 expect(wrapper.emitted('update:modelValue')).toBeUndefined();expect(wrapper.emitted('update:documentValue')).toBeUndefined()
})
it('changes a scalar root to an array and back without sending a scalar document event',async()=>{
 const wrapper=await editor('false')
 const type=()=>wrapper.findAllComponents(ElSelect).find(select=>select.props('modelValue')!=='all')!
 expect(type()).toBeDefined();type().vm.$emit('update:modelValue','array');await flushPromises()
 expect(JSON.parse(wrapper.emitted('update:modelValue')!.at(-1)![0] as string)).toEqual([])
 type().vm.$emit('update:modelValue','string');await flushPromises()
 const input=wrapper.findAllComponents(ElInput).find(item=>item.props('modelValue')==='' && !item.classes().includes('vxe-json-tree-editor__keyword'))!
 input.vm.$emit('update:modelValue','latest');await flushPromises()
 expect(wrapper.emitted('editing-change')!.at(-1)).toEqual([true])
 expect(JSON.parse(wrapper.emitted('update:modelValue')!.at(-1)![0] as string)).toBe('')
 input.vm.$emit('change','latest');await flushPromises()
 expect(JSON.parse(wrapper.emitted('update:modelValue')!.at(-1)![0] as string)).toBe('latest')
 expect(wrapper.emitted('update:documentValue')).toBeUndefined()
})
it.each(['','{invalid'])('keeps missing or invalid value %s until explicit repair, with cancel and readonly protection',async text=>{
 const wrapper=await editor(text)
 const repair=()=>wrapper.findAllComponents(ElInput).find(input=>input.props('type')==='textarea')!
 expect(repair()).toBeDefined();expect(repair().props('modelValue')).toBe(text)
 await repair().setValue('false');await flushPromises()
 await wrapper.findAll('button').find(button=>button.text()==='取消修复')!.trigger('click')
 expect(repair().props('modelValue')).toBe(text);expect(wrapper.emitted('update:modelValue')).toBeUndefined()
 await repair().setValue('null');await wrapper.setProps({readOnly:true})
 expect(repair().props('modelValue')).toBe(text);expect(repair().props('readonly')).toBe(true)
 await wrapper.setProps({readOnly:false});await repair().setValue('false')
 await wrapper.findAll('button').find(button=>button.text()==='应用修复')!.trigger('click');await flushPromises()
 expect(wrapper.emitted('update:modelValue')).toEqual([['false\n']]);expect(wrapper.emitted('update:documentValue')).toBeUndefined()
})
it('retains the document root contract when scalar text is supplied',async()=>{
 const wrapper=await editor('false','document')
 expect(wrapper.text()).toContain('JSON 顶层必须是对象或数组')
 expect(wrapper.findComponent(VxeTable).exists()).toBe(false)
})

it('shows an invalid document path without offering to replace it from unrelated text, then recovers',async()=>{
 const wrapper=await editor('{"other":true}','document')
 const original={limits:[0,Infinity]}
 await wrapper.setProps({documentValue:original})
 expect(wrapper.text()).toContain('$.limits[1]')
 expect(wrapper.findComponent(VxeTable).exists()).toBe(false)
 expect(wrapper.find('[data-json-repair-input]').exists()).toBe(false)
 expect(wrapper.text()).not.toContain('应用修复')
 expect(original.limits[1]).toBe(Infinity)
 await wrapper.setProps({documentValue:{limits:[0,false,null]}})
 expect(wrapper.getComponent(VxeTable).props('data')?.map(row=>row.type)).toEqual(['object','array','number','boolean','null'])
 await wrapper.setProps({documentValue:null})
 expect(wrapper.getComponent(VxeTable).props('data')?.map(row=>row.type)).toEqual(['object','boolean'])
 expect(wrapper.emitted('update:modelValue')).toBeUndefined()
 expect(wrapper.emitted('update:documentValue')).toBeUndefined()
})

it('does not publish a fabricated zero for a cleared or invalid number and accepts an explicit zero',async()=>{
 const wrapper=await editor('17')
 for(const invalid of [null,undefined,'',NaN,Infinity,-Infinity]){
  wrapper.getComponent(ElInputNumber).vm.$emit('change',invalid)
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(wrapper.getComponent(ElInputNumber).props('modelValue')).toBe(17)
 }
 wrapper.getComponent(ElInputNumber).vm.$emit('change',0)
 await flushPromises()
 expect(wrapper.emitted('update:modelValue')).toEqual([['0\n']])
})
