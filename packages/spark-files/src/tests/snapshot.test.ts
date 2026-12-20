import {expect, it} from 'vitest'
import {fileSnapshotVersions, formatFileSnapshotName} from '../index'

it('round trips the exact basename and ignores other files, working copies and padded versions', () => {
  const file = ' a__b.json '
  const entries = [file,`01__${file}`,formatFileSnapshotName(0,file),`3__${file.trim()}`,'9007199254740992__other',formatFileSnapshotName(12,file)]
    .map((name, lastModified) => ({name,lastModified}))
  expect(fileSnapshotVersions(entries,file)).toEqual([
    {version:12,fileName:`12__${file}`,lastModified:5}, {version:0,fileName:`0__${file}`,lastModified:2},
  ])
})

it('rejects duplicate, unsafe, and ambiguous identities', () => {
  const first = {name:'1__a',lastModified:null}
  expect(() => fileSnapshotVersions([first,first],'a')).toThrow(/重复/)
  expect(() => fileSnapshotVersions([{...first,name:'9007199254740992__a'}],'a')).toThrow(/安全范围/)
  expect(() => formatFileSnapshotName(2,'dir/a')).toThrow()
  expect(() => formatFileSnapshotName(-1,'a')).toThrow()
})
