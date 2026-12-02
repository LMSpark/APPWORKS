import { describe, expect, it } from 'vitest'
// @ts-ignore TS7016 -- Node .mjs verifier
import { ALLOWED_ROOT_ENTRIES, findRootLayoutViolations, scanRootLayout } from '../../../tools/verify-root-layout.mjs'

describe('root layout verification', () => {
  it('accepts the registered root entries', () => {
    expect(findRootLayoutViolations([...ALLOWED_ROOT_ENTRIES])).toEqual([])
  })

  it('rejects unregistered root files and directories once each', () => {
    const violations = findRootLayoutViolations(['src', 'smartbid-test-results.json', 'scratch', 'scratch'])

    expect(violations.map((violation: { file: string }) => violation.file)).toEqual(['scratch', 'smartbid-test-results.json'])
  })

  it('passes for the current repository root', () => {
    expect(scanRootLayout({ root: process.cwd() }).violations).toEqual([])
  })
})
