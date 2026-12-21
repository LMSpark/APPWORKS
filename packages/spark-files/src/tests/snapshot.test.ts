import {expect, it} from 'vitest'
import {fileSnapshotHistory, fileSnapshotVersions, formatFileSnapshotName, parseFileSnapshotVersion} from '../index'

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

it('matches decimal text and numeric selections without interpreting other JavaScript values as versions', () => {
  for (const value of [false, null, undefined, {}, [], 1.5, -1, NaN, Infinity, '', ' 0', '0 ', '01', '-0', '1e1', '+1', '1.0', '0x10', '9007199254740992']) {
    expect(parseFileSnapshotVersion(value)).toBeNull()
  }
  expect(parseFileSnapshotVersion('0')).toBe(0)
  expect(parseFileSnapshotVersion('9007199254740991')).toBe(Number.MAX_SAFE_INTEGER)
  expect(parseFileSnapshotVersion(11)).toBe(11)
})

it('allocates once above the entire unordered history and distinguishes a readable limit from an available number', () => {
  const file = 'a__b'
  expect(fileSnapshotHistory([],file).nextVersion()).toBe(1)
  const entries = Array.from({length:150000}, (_,i) => ({version:149999-i,fileName:`${149999-i}__a__b`}))
  const history = fileSnapshotHistory(entries,file)
  expect(history.has(0)).toBe(true)
  expect(history.has(150000)).toBe(false)
  expect(history.nextVersion()).toBe(150000)
  const max = fileSnapshotHistory([{version:Number.MAX_SAFE_INTEGER,fileName:'9007199254740991__a__b'}],file)
  expect(max.has(Number.MAX_SAFE_INTEGER)).toBe(true)
  expect(() => max.nextVersion()).toThrow(/安全范围/)
})

it('requires a unique original file for every entry in a per-file history', () => {
  const entry = {version:1, fileName:'1__a'}
  expect(() => fileSnapshotHistory([entry,entry],'a')).toThrow(/重复/)
  for (const fileName of ['01__a','2__a','1__b']) {
    expect(() => fileSnapshotHistory([{...entry,fileName}],'a')).toThrow(/不符/)
  }
})
