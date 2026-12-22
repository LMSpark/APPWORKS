import { describe, expect, it } from 'vitest'
import { pathShape, scanConsumerPaths } from '../../tools/lowcode-contracts/consumer-paths'

describe('consumer contract evidence', () => {
  it('reads encoded path segments without interpreting comments, types, fragments or request arguments as paths', () => {
    const rows = scanConsumerPaths('src/query.ts', [
      "/** fetch('/api/docs') */",
      "type Path = '/api/type'",
      "const hint = \"see '/api/example'\"",
      `fetch(\`/api/items/\${encodeURIComponent(format({ id }))}/\${row.key}?q=\${search}\`)`,
      "const other = '/api/other#section'",
      `fetch(\`/api/nested/\${`,
      `   encode(\`\${id}X\`)}\`)`,
    ].join('\n'))
    expect(rows.map(row => [row.sourceLine, row.expression, row.scope])).toEqual([
      [4, '/api/items/{dynamic}/{dynamic}', 'app-composition'],
      [5, '/api/other', 'app-composition'],
      [6, '/api/nested/{dynamic}', 'app-composition'],
    ])
  })

  it('preserves Vue script locations, skips examples in templates and reports malformed components', () => {
    const rows = scanConsumerPaths('packages/ui/View.vue', [
      '<template><span>"/api/example"</span></template>',
      '<script lang="ts">const path = "/api/normal"</script>',
      '<script setup lang="ts">',
      "const other = '/api/setup'",
      '</script>',
    ].join('\r\n'))
    expect(rows.map(row => [row.sourceLine, row.expression, row.scope])).toEqual([
      [2, '/api/normal', 'package'], [4, '/api/setup', 'package'],
    ])
    expect(() => scanConsumerPaths('src/broken.vue', '<script>fetch("/api/test")')).toThrow('src/broken.vue')
  })

  it.each([
    ['packages/item/src/owner.spec.ts', 'test'], ['packages/item/src/tests/owner.ts', 'test'],
    ['src/__tests__/fixture.ts', 'test'], ['src/item.test.ts', 'test'], ['tools/scan.mjs', 'tooling'],
  ])('classifies %s', (file, scope) => {
    expect(scanConsumerPaths(file, "fetch('/api/test')").map(row => row.scope)).toEqual([scope])
  })

  it('follows only the instance and actual constant arguments, leaving dynamic calls unresolved', () => {
    const source = [
      'class Adapter {',
      "  private run(data: unknown, action: 'read' | 'write' | 'unused') {",
      `    return fetch(\`/api/r/\${action}/items?x=1\`)`,
      '  }',
      "  a() { this.run({}, 'read'); this.run({}, input); other.run({}, 'write') }",
      "  b() { class Other { call() { this.run({}, 'unused') } } }",
      "  static c() { this.run({}, 'write') }",
      '}',
    ].join('\n')
    expect(scanConsumerPaths('src/api.ts', source)).toEqual([expect.objectContaining({
      expression: '/api/r/{dynamic}/items', sourceLine: 3,
      dispatches: [{ expression: '/api/r/read/items', sourceLine: 5 }],
    })])
    const changed = source.replace('return fetch', "action = 'write'; return fetch")
    expect(scanConsumerPaths('src/api.ts', changed)[0]).not.toHaveProperty('dispatches')
  })

  it('keeps the declared verb only when later properties cannot override the request', () => {
    const rows = scanConsumerPaths('src/query.ts', [
      "send({ ...config, url: '/api/items', method: 'get' })",
      "send({ path: '/api/items', method: 'POST', ...config })",
      "send({ path: '/api/items', method: input })",
      "send({ url: '/api/items', method: 'GET', [key]: value })",
    ].join('\n'))
    expect(rows.map(row => row.method)).toEqual(['GET', undefined, undefined, undefined])
  })

  it('compares complete placeholder segments without treating a dynamic value as a wildcard', () => {
    const shape = pathShape('/api/r/{dynamic}')
    expect(shape).toBe(pathShape('/api/r/{id}'))
    for (const path of ['/api/r/latest', '/api/r/{id}/file', '/api/R/{id}', '/api/r/id-{id}']) {
      expect(shape).not.toBe(pathShape(path))
    }
  })
})
