import {expect, it, vi} from 'vitest'
import {FileReferences, FileUploadAttempt, FileUploadUnconfirmed, RegisteredFileReader} from '../index'

function fixture() {
  const file = new File(['a'],'a.pdf')
  const receipt = {key:'A'}
  const dispatch = vi.fn(async () => receipt)
  const verifyBytes = vi.fn(async () => {})
  const assertCurrent = vi.fn()
  const input = {file, dispatch, verifyBytes, assertCurrent, label:'测试'}
  return {file, receipt, dispatch, verifyBytes, assertCurrent, input, upload:new FileUploadAttempt(input)}
}

it('从同一命令领取回执时复核原文件名、原生大小和执行域，不能据同名跳过字节回读', async () => {
  const f = fixture()
  expect(f.upload.confirmedFor(f.file.name, f.file.size)).toBeUndefined()
  await f.upload.submit()
  expect(f.upload.confirmedFor('other.pdf', f.file.size)).toBeUndefined()
  expect(f.upload.confirmedFor(f.file.name, String(f.file.size))).toBeUndefined()
  expect(f.upload.confirmedFor(f.file.name, f.file.size + 1)).toBeUndefined()
  expect(f.upload.confirmedFor(f.file.name, f.file.size)).toBe(f.receipt)
  f.assertCurrent.mockImplementationOnce(() => {throw Error('scope changed')})
  expect(() => f.upload.confirmedFor(f.file.name, f.file.size)).toThrow('scope changed')
  expect(f.dispatch).toHaveBeenCalledOnce()
  expect(f.verifyBytes).toHaveBeenCalledOnce()
})

it('keeps the original file and receipt on a failed byte read', async () => {
  const f = fixture()
  f.input.file = new File(['b'],'a.pdf')
  f.verifyBytes.mockRejectedValueOnce(Error('lost'))
  await expect(f.upload.submit()).rejects.toThrow(FileUploadUnconfirmed)
  expect(f.upload.confirmed).toBeUndefined()
  await expect(f.upload.submit()).rejects.toThrow(/重传/)
  await expect(f.upload.verify()).resolves.toBe(f.receipt)
  expect(f.upload.file).toBe(f.file)
  expect(f.upload.confirmed).toBe(f.receipt)
  expect(f.verifyBytes).toHaveBeenLastCalledWith({file:f.file, receipt:f.receipt})
  expect(f.dispatch).toHaveBeenCalledTimes(1)
})

it('never retries a missing acknowledgement', async () => {
  const f = fixture()
  f.dispatch.mockRejectedValueOnce(Object.assign(Error('lost'),{fileResourceMutationMayHaveApplied:true}))
  await expect(f.upload.submit()).rejects.toThrow(FileUploadUnconfirmed)
  await expect(f.upload.verify()).rejects.toThrow(/ACK缺失/)
  await expect(f.upload.submit()).rejects.toThrow(FileUploadUnconfirmed)
  expect(f.dispatch).toHaveBeenCalledTimes(1)
  expect(f.verifyBytes).not.toHaveBeenCalled()
})

it('rejects overlapping dispatch and verification, but keeps other commands independent', async () => {
  const f = fixture(), other = fixture()
  const first = f.upload.submit()
  await expect(f.upload.submit()).rejects.toThrow(FileUploadUnconfirmed)
  await expect(other.upload.submit()).resolves.toBe(other.receipt)
  await first
  expect(f.dispatch).toHaveBeenCalledTimes(1)
  expect(f.upload.confirmed).not.toBe(other.receipt)
})

it('leaves a preflight refusal cancellable and checks scope again before reading', async () => {
  const f = fixture()
  f.assertCurrent.mockImplementationOnce(() => {throw Error('stale')})
  await expect(f.upload.submit()).rejects.toThrow('stale')
  expect(f.upload.dispatched).toBe(false)
  expect(f.dispatch).not.toHaveBeenCalled()
  f.assertCurrent.mockImplementationOnce(() => {}).mockImplementationOnce(() => {throw Error('changed')})
  await expect(f.upload.submit()).rejects.toThrow(FileUploadUnconfirmed)
  expect(f.verifyBytes).not.toHaveBeenCalled()
  await expect(f.upload.verify()).resolves.toBe(f.receipt)
})

it('withdraws the last confirmation during and after a failed reread, then recovers only the original file',async()=>{
  const f=fixture()
  await f.upload.submit()
  f.verifyBytes.mockRejectedValueOnce(Error('changed bytes'))
  const pending=f.upload.verify()
  const during=f.upload.confirmed
  await expect(pending).rejects.toThrow('changed bytes')
  expect(during).toBeUndefined()
  expect(f.upload.confirmedFor(f.file.name,f.file.size)).toBeUndefined()
  expect(f.upload.confirmed).toBeUndefined()
  await expect(f.upload.submit()).rejects.toThrow('重传')
  await f.upload.verify()
  expect(f.upload.confirmedFor(f.file.name,f.file.size)).toBe(f.receipt)
  expect(f.dispatch).toHaveBeenCalledOnce()
})

it.each(['exact','id','name','size','content','version','status','late'])('按文件键、字节和两次登记核对原件 %s',async mode=>{
  const file = new File(['a'],'a.docx')
  const ack = {fileId:'f1',originalName:file.name,sizeBytes:1,status:'PENDING',statusVersion:2}
  const read = vi.fn().mockResolvedValueOnce({...ack,...(mode==='id'?{fileId:'f2'}:mode==='name'?{originalName:'b.docx'}:mode==='size'?{sizeBytes:2}:{})})
    .mockResolvedValueOnce({...ack,status:'READY',statusVersion:mode==='version'?1:mode==='status'?2:3})
  let expired=false
  const result = new RegisteredFileReader({
    file,bytes:new Uint8Array([97]),fileId:'f1',receipt:ack,read,
    download:async()=>{expired=mode==='late';return new Uint8Array([mode==='content'?98:97])},
    assertCurrent:()=>{if(expired)throw Error('expired')},
  }).verify()
  if(mode==='exact'){
    await expect(result).resolves.toMatchObject({fileId:'f1',status:'READY',statusVersion:3})
    expect(read).toHaveBeenCalledTimes(2)
  }else await expect(result).rejects.toThrow()
})

it('rejects a processing version rollback when the reader reuses the same object',async()=>{
  const file=new File(['a'],'original.docx')
  const record={fileId:'f1',originalName:file.name,sizeBytes:1,status:'READY',statusVersion:4}
  await expect(new RegisteredFileReader({file,fileId:record.fileId,bytes:Uint8Array.of(97),read:async()=>record,
    download:async()=>{record.statusVersion=3;return Uint8Array.of(97)},assertCurrent:()=>undefined,
  }).verify()).rejects.toThrow('处理版本')
})

it('在原次只读核对间保留最高处理版本，失败后仍不能退版或调换本地字节',async()=>{
  const file = new File(['a'],'plan.docx')
  const bytes = Uint8Array.of(97)
  const record = {fileId:'f1',originalName:file.name,sizeBytes:1,status:'READY',statusVersion:3}
  const download = vi.fn(async()=>Uint8Array.of(97))
  const reader = new RegisteredFileReader({file,bytes,fileId:record.fileId,read:async()=>record,download,assertCurrent:()=>undefined})
  bytes[0] = 98
  const first = reader.verify()
  await expect(reader.verify()).rejects.toThrow('核对中')
  await expect(first).resolves.toMatchObject({statusVersion:3})
  record.statusVersion = 6
  download.mockResolvedValueOnce(Uint8Array.of(98))
  await expect(reader.verify()).rejects.toThrow('字节')
  record.statusVersion = 4
  await expect(reader.verify()).rejects.toThrow('版本')
  record.statusVersion = 6
  record.status = 'FAILED'
  await expect(reader.verify()).rejects.toThrow('状态')
  expect(download).toHaveBeenCalledTimes(2)
  record.statusVersion = 7
  await expect(reader.verify()).resolves.toMatchObject({statusVersion:7})
})

it('checks the exact original version and remaining business references independently of ordering',()=>{
  const list={fileKey:'/A/doc',digest:'a'.repeat(64),ownerIds:['B','A']}
  const refs=new FileReferences(list,'A')
  list.ownerIds.pop()
  expect(refs.remaining).toEqual(['B'])
  refs.verify({...list,ownerIds:['A','B']},'linked')
  refs.verify(list,'detached')
  for(const change of [{ownerIds:[]},{ownerIds:['B','B']},{ownerIds:['A']},{fileKey:'/B/doc'},{digest:'b'.repeat(64)}]){
    expect(()=>refs.verify({...list,...change},'detached')).toThrow()
  }
  expect(()=>refs.verify(list,'linked')).toThrow()
  expect(()=>new FileReferences(list,'A')).toThrow()
  const only=new FileReferences(list,'B')
  only.verify({...list,ownerIds:[]},'detached')
})
