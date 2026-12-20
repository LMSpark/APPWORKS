import {expect,it,vi} from 'vitest'
import {withPageToolPublication,parsePageToolPublicationManifest} from '../index'

it('rejects incomplete recovery scope before acquiring storage or running publication', async()=>{
  const run=vi.fn(async()=>{})
  for(const owner of [[],['app','node'],['tenant','short','actor','app',' ']]){
    await expect(withPageToolPublication(owner,run)).rejects.toThrow(/发布恢复定位/)
  }
  expect(run).not.toHaveBeenCalled()
})

it('does not treat an incomplete fourth file as a valid manifest', async()=>{
  await expect(parsePageToolPublicationManifest('{}')).rejects.toThrow()
})
