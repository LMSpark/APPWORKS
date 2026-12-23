import {describe, expect, it} from 'vitest'
import {resolveFormalPrimaryKey, type FormalModelField} from '../../query/formal-owner/model/formal-model'

const key: FormalModelField = {
  id:'F',modelId:'M',name:'rowid',canonicalName:'orderId',type:'string',primaryKey:true,
  description:'',output:true,computed:false,order:0,orderType:'',raw:{Value:{a:1,b:2}},
}
const table = {metaName:'Orders',sourceType:'数据库表',fields:[key]}

describe('formal primary key projection', () => {
  it('keeps equivalent physical outputs without discarding their individual records', () => {
    const model = {...table,fields:[key,{...key,id:'DUP',raw:{Value:{b:2,a:1}}}]}
    expect(resolveFormalPrimaryKey(model,'orderId',{kind:'source',name:'rowid'})).toBe('orderId')
    expect(model.fields).toHaveLength(2)
  })
  it.each([{computed:true},{output:false},{primaryKey:false},{raw:{Value:null}},{canonicalName:'other'}])(
    'rejects conflicting key outputs %j', change => {
      const model = {...table,fields:[key,{...key,id:'DUP',...change}]}
      expect(() => resolveFormalPrimaryKey(model,'rowid',{kind:'source',name:'rowid'})).toThrow(/主键/)
    })
  it('does not fall back to a declared field without a verified database key', () => {
    expect(() => resolveFormalPrimaryKey(table,'orderId',{kind:'source',name:''})).toThrow(/主键/)
    expect(() => resolveFormalPrimaryKey(table,'another',{kind:'source',name:'rowid'})).toThrow(/主键/)
  })
  it.each(['lingma_sys_ent,rowid','rowid, LINGMA_SYS_ENT','lingma_sys_ent, orderId'])(
    'maps only the verified business output of %s', declaration => {
      expect(resolveFormalPrimaryKey(table,declaration,{kind:'source',name:'rowid'})).toBe('orderId')
    })
  it.each(['lingma_sys_ent','rowid,amount','lingma_sys_ent,amount','rowid,rowid'])(
    'refuses absent, conflicting or ambiguous business declarations %s', declaration => {
      expect(() => resolveFormalPrimaryKey(table,declaration,{kind:'source',name:'rowid'})).toThrow(/主键/)
    })
  it('allows a keyless non-table and excludes the tenant column from business identity', () => {
    expect(resolveFormalPrimaryKey({...table,sourceType:'JSON',fields:[]},'',{kind:'model'})).toBe('')
    const tenant = {...key,name:'lingma_sys_ent'}
    expect(() => resolveFormalPrimaryKey({...table,fields:[tenant]},'',{kind:'source',name:'lingma_sys_ent'})).toThrow(/主键/)
  })
})
