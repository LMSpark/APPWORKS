import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {describe, expect, it} from 'vitest'
import {matchesLegacyVueTarget} from '@/registries/vue-page-registry'
import {
  formatBlueprintNodeVerifyFailure,
  verifyBlueprintNodeTree,
  type BlueprintVerifyNode,
} from '@/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-verify'

type PagedataColumn = Readonly<{name: string; pattern?: string}>
const pagedata: {tables: Record<string, {columns?: PagedataColumn[]}>} =
  JSON.parse(readFileSync(resolve(process.cwd(), 'config/pages/application/project-blueprint/pagedata.json'), 'utf8'))
const declared = pagedata.tables['Base_NavigationInfo']?.columns?.find(column => column.name === 'NavigationUrl')?.pattern
if (!declared) throw new Error('导航地址列未声明规范')
const targetPattern = new RegExp(declared)

function node(row: Record<string, unknown>, hidden: string[] = []): BlueprintVerifyNode {
  return {row: {name: row['rowid'], conType: 'Model', IsShowAtNav: 0, hasChild: 0, ...row}, hidden}
}

function page(rowid: string, prowid: string, NavigationUrl?: string): BlueprintVerifyNode {
  return node({rowid, prowid, conType: 'Navitem', IsShowAtNav: 1, NavigationUrl})
}

function verify(rootNodeId: string, nodes: BlueprintVerifyNode[], deliveryResources: string[] = []) {
  return verifyBlueprintNodeTree({rootNodeId, nodes, deliveryResources, targetPattern})
}

function codes(rootNodeId: string, nodes: BlueprintVerifyNode[], deliveryResources: string[] = []) {
  return verify(rootNodeId, nodes, deliveryResources).issues.map(issue => issue.code)
}

describe('导航地址列规范', () => {
  it('accepts canonical vue:/ resources with query or hash', () => {
    for (const value of ['vue:/features/a/b-page', 'vue:/features/a?x=1', 'vue:/a#Top']) expect(targetPattern.test(value)).toBe(true)
  })

  it('accepts a configuration tool and declared call parameters in the production column', () => {
    expect(targetPattern.test('cfg:orders')).toBe(true)
    expect(targetPattern.test('cfg:orders?additionalScenarioIds=LOOKUP')).toBe(true)
    for (const value of ['cfg:../orders', 'cfg:.', 'cfg:..', 'cfg:orders/', 'cfg:orders#preview']) {
      expect(targetPattern.test(value)).toBe(false)
    }
  })

  it.each(['/features/a', 'vue:/', 'vue:/Features/a', 'vue:/a\\b', 'vue:/a//b', 'vue:/a/', 'vue:/a/b.vue', 'vue:/a b'])('rejects %j', value => {
    expect(targetPattern.test(value)).toBe(false)
  })
})

describe('verifyBlueprintNodeTree', () => {
  it.each([
    ['vue:/CustomerPermissionView', 'DE0B8B98FFDB7BDBA03356A7D79115C1'],
    ['vue:/CustomerTransferView', 'B0F3B7A9FC819CB8ACAEFE2F7D3D54AC'],
  ])('accepts the saved CRM legacy target %s for the exact delivered scope', (target, scene) => {
    const project = '9D23288E069FF46DFEDC74A96AE24986'
    const saved = {rowid: scene, SysId: project, conid: scene, conType: 'Navitem', IsShowAtNav: 1, NavigationUrl: target}
    const verifySaved = (entry: BlueprintVerifyNode, resources = [target]) => verifyBlueprintNodeTree({rootNodeId: scene, nodes: [entry],
      deliveryResources: resources, targetPattern, matchesLegacyTarget: ({row, hidden}) => matchesLegacyVueTarget({target: row['NavigationUrl'],
        nodeId: row['rowid'], projectId: hidden.includes('SysId') ? undefined : row['SysId'], scenarioId: row['conid']})})
    expect(verifySaved(node(saved)).ok).toBe(true)
    expect(verifySaved(node(saved), []).issues[0]?.code).toBe('TARGET_NOT_IN_DELIVERY')
    expect(verifySaved(node({...saved, SysId: 'other'})).issues[0]?.code).toBe('TARGET_INVALID')
    expect(verifySaved(node({...saved, conid: 'other'})).issues[0]?.code).toBe('TARGET_INVALID')
    expect(verifySaved(node(saved, ['SysId'])).issues[0]?.code).toBe('TARGET_INVALID')
    expect(targetPattern.test(target)).toBe(false)
  })

  it('passes a module directory without data space or vue address', () => {
    expect(verify('mod', [node({rowid: 'mod'})], ['vue:/orders'])).toMatchObject({ok: true, visitedNodeIds: ['mod'], issues: []})
  })

  it('fails a page published to the menu without a vue address', () => {
    expect(codes('page', [page('page', '')], ['vue:/orders'])).toEqual(['PAGE_TARGET_REQUIRED'])
  })

  it('fails when the hung vue address is missing from delivery', () => {
    expect(codes('page', [page('page', '', 'vue:/missing')], ['vue:/orders'])).toEqual(['TARGET_NOT_IN_DELIVERY'])
  })

  it('checks the declared tool call against the authorized published menu', () => {
    const nodes = [page('p', '', 'cfg:orders?additionalScenarioIds=LOOKUP')]
    expect(verify('p', nodes).issues[0]?.code).toBe('TARGET_NOT_IN_DELIVERY')
    expect(verifyBlueprintNodeTree({rootNodeId:'p', nodes, deliveryResources:[], targetPattern,
      deliveredTool:({nodeId, pageId, path})=>nodeId==='p' && pageId==='orders' && path==='/__page/p?additionalScenarioIds=LOOKUP',
    }).ok).toBe(true)
    expect(verify('p', [page('p', '', 'cfg:orders?mode=preview')]).issues[0]?.code).toBe('TARGET_INVALID')
  })

  it('bubbles a child failure to the current-node verify', () => {
    const result = verify('mod', [node({rowid: 'mod', hasChild: 1}), page('page', 'mod', 'vue:/orders')])
    expect(result.visitedNodeIds).toEqual(['mod', 'page'])
    expect(result.issues.map(issue => issue.code)).toEqual(['TARGET_NOT_IN_DELIVERY'])
    expect(formatBlueprintNodeVerifyFailure(result)).toContain('vue:/orders')
  })

  it('fails a declared data space whose scenarioId is blank', () => {
    expect(codes('mod', [node({rowid: 'mod', conid: '  '})])).toEqual(['DATA_SPACE_ID_REQUIRED'])
  })

  it('resolves the delivered Vue path without discarding the saved invocation parameters', () => {
    const target = 'vue:/orders?filter=0&flag=false#entry'
    const saved = page('p', '', target)
    expect(verify('p', [saved], ['vue:/orders']).ok).toBe(true)
    expect(saved.row['NavigationUrl']).toBe(target)
    expect(codes('p', [saved], ['vue:/orders', 'vue:/orders'])).toEqual(['TARGET_NOT_UNIQUE'])
    expect(codes('p', [saved], ['vue:/other'])).toEqual(['TARGET_NOT_IN_DELIVERY'])
  })

  it('allows many nodes to reuse the same delivered vue resource', () => {
    const result = verify('mod', [node({rowid: 'mod', hasChild: 1}), page('a', 'mod', 'vue:/shared'), page('b', 'mod', 'vue:/shared')], ['vue:/shared'])
    expect(result.ok).toBe(true)
    expect(result.visitedNodeIds).toEqual(['mod', 'a', 'b'])
  })

  it('fails when declared children are not in the readback set', () => {
    expect(codes('mod', [node({rowid: 'mod', hasChild: 1})])).toEqual(['CHILDREN_UNREAD'])
  })

  it('rejects conflicting saved identities instead of adopting the last node', () => {
    const first = page('p', '', 'vue:/missing')
    const second = page('p', '', 'vue:/orders')
    for (const rows of [[first, second], [second, first]]) {
      expect(codes('p', rows, ['vue:/orders'])).toEqual(['NODE_NOT_UNIQUE'])
    }
  })

  it('reports a cyclic parent chain instead of looping', () => {
    expect(codes('a', [node({rowid: 'a', prowid: 'b', hasChild: 1}), node({rowid: 'b', prowid: 'a', hasChild: 1})])).toEqual(['NODE_CYCLE'])
  })

  it('refuses to pass nodes whose verified fields were not readable or that are absent', () => {
    expect(codes('mod', [node({rowid: 'mod'}, ['NavigationUrl'])])).toEqual(['FIELD_UNREADABLE'])
    expect(codes('gone', [node({rowid: 'mod'})])).toEqual(['NODE_MISSING'])
  })

  it('rejects non-canonical addresses and duplicated delivery entries', () => {
    expect(codes('p', [page('p', '', 'vue:/Orders')], ['vue:/Orders'])).toEqual(['TARGET_INVALID'])
    expect(codes('p', [page('p', '', 'vue:/orders')], ['vue:/orders', 'vue:/orders'])).toEqual(['TARGET_NOT_UNIQUE'])
  })
})

it('checks reserved Vue identity keys only in the saved query', () => {
  const check = (suffix:string) => codes('p',[page('p','',`vue:/orders${suffix}`)],['vue:/orders'])
  expect(check('?__sparkNavigationId=OTHER')).toEqual(['TARGET_INVALID'])
  expect(check('?%5F%5FsparkNavigationId')).toEqual(['TARGET_INVALID'])
  expect(check('?item=__sparkNavigationId#details?__sparkNavigationId=OTHER')).toEqual([])
})
