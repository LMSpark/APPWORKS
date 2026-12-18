import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
// @ts-ignore TS7016 -- Node .mjs helper
import { assertClassModelBundleComplete, assertClassModelGuideExecutableSchemas, assertClassModelSemanticGapsZero } from '../../scripts/lib/class-model-bundle-assert.mjs'

const repoRoot = process.cwd()

describe('class-model-bundle-assert', () => {
  it('throws when manifest shard file is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {
          'packages/foo.ts': { file: 'files/missing.json' },
        },
      }))

      expect(() => assertClassModelBundleComplete(root)).toThrow(/incomplete/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws when manifest uses legacy emit keys or .d.ts.json shard paths', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      mkdirSync(join(root, 'files'), { recursive: true })
      writeFileSync(join(root, 'files/legacy.json'), '{}')
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {
          'class-model-emit/foo.d.ts': { file: 'files/legacy.json' },
          'packages/bar.ts': { file: 'files/packages/bar.d.ts.json' },
        },
      }))

      expect(() => assertClassModelBundleComplete(root)).toThrow(/legacy emit-path|\.d\.ts\.json/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws when public symbols remain duplicated', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {},
        duplicates: [{ className: 'SharedApi', keptFile: 'a.ts', skippedFile: 'b.ts' }],
      }))

      expect(() => assertClassModelBundleComplete(root)).toThrow(/public symbol index contains 1 duplicate/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('passes when guide manifest shards are complete', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      mkdirSync(join(root, 'files'), { recursive: true })
      writeFileSync(join(root, 'files/foo.json'), JSON.stringify({
        models: {
          Demo: {
            shapeKind: 'function',
            jsonSchema: {
              $schema: 'https://json-schema.org/draft/2020-12/schema',
              type: 'object',
              properties: {
                params: { type: 'object', properties: {} },
              },
            },
            methods: [{
              name: 'run',
            }],
          },
        },
      }))
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {
          'packages/foo.ts': {
            file: 'files/foo.json',
            sha256: createHash('sha256').update(readFileSync(join(root, 'files/foo.json'))).digest('hex'),
          },
        },
      }))

      expect(() => assertClassModelBundleComplete(root)).not.toThrow()
      writeFileSync(join(root, 'files/foo.json'), '{"models":{}}')
      expect(() => assertClassModelBundleComplete(root)).toThrow(/sha256/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws when manifest.json is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      expect(() => assertClassModelBundleComplete(root)).toThrow(/Missing .*manifest\.json/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws when guide shard method is missing executable schema in jsonSchema', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      mkdirSync(join(root, 'files'), { recursive: true })
      writeFileSync(join(root, 'files/foo.json'), JSON.stringify({
        models: {
          Demo: {
            shapeKind: 'function',
            jsonSchema: {
              $schema: 'https://json-schema.org/draft/2020-12/schema',
              type: 'object',
              properties: {},
            },
            methods: [{ name: 'run' }],
          },
        },
      }))
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {
          'packages/foo.ts': { file: 'files/foo.json' },
        },
      }))

      expect(() => assertClassModelGuideExecutableSchemas(root)).toThrow(/jsonSchema-only/i)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws when guide shard persists provenance metadata', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    const provenance = { file: 'packages/demo/src/foo.ts', line: 1, className: 'Demo' }
    try {
      mkdirSync(join(root, 'files'), { recursive: true })
      writeFileSync(join(root, 'files/foo.json'), JSON.stringify({
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        $defs: {
          Demo: {
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            type: 'object',
            properties: {
              label: { type: 'string' },
            },
            $defs: {
              'constructor.params': { type: 'object', properties: {} },
              'method.run.params': { type: 'object', properties: {} },
            },
          },
        },
        models: {
          Demo: {
            name: 'Demo',
            jsdoc: 'Demo model.',
            declarationKind: 'class',
            provenance,
            classDecl: {
              constructorMeta: {
                signatureText: 'constructor()',
                parameters: [],
                provenance,
              },
              members: {
                attributes: [{
                  name: 'label',
                  readable: true,
                  writable: false,
                  provenance,
                }],
                methods: [{
                  name: 'run',
                  parameters: [],
                  type: { type: 'intrinsic', name: 'void' },
                  provenance,
                }],
              },
            },
          },
        },
      }))
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({
        files: {
          'packages/demo/src/foo.ts': { file: 'files/foo.json' },
        },
      }))

      expect(() => assertClassModelGuideExecutableSchemas(root)).toThrow(/provenance/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('requires the generated guide bundle to pass the JSON Schema gate', () => {
    const bundleRoot = resolve(repoRoot, 'generated/dts-class-model')
    expect(() => assertClassModelGuideExecutableSchemas(bundleRoot)).not.toThrow()
  })

  it('passes semantic gaps zero gate when report has no gaps', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      writeFileSync(join(root, 'semantic-gaps.json'), JSON.stringify({
        gapCount: 0,
        gaps: [],
      }))

      expect(() => assertClassModelSemanticGapsZero(root)).not.toThrow()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('passes semantic gaps gate when only member documentation debt exists', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      writeFileSync(join(root, 'semantic-gaps.json'), JSON.stringify({
        gapCount: 2,
        gaps: [
          {
            kind: 'attribute',
            className: 'Demo',
            memberName: 'name',
            sourceFile: 'packages/demo.ts',
          },
          {
            kind: 'method',
            className: 'Demo',
            memberName: 'run',
            sourceFile: 'packages/demo.ts',
          },
        ],
      }))

      expect(() => assertClassModelSemanticGapsZero(root)).not.toThrow()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('throws semantic gaps gate when module/model/constructor gaps exist', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-class-model-assert-'))
    try {
      writeFileSync(join(root, 'semantic-gaps.json'), JSON.stringify({
        gapCount: 2,
        gaps: [
          {
            kind: 'method',
            className: 'Demo',
            memberName: 'run',
            sourceFile: 'packages/demo.ts',
          },
          {
            kind: 'model',
            className: 'Demo',
            sourceFile: 'packages/demo.ts',
          },
        ],
      }))

      expect(() => assertClassModelSemanticGapsZero(root)).toThrow(/gateGapCount=1, totalGapCount=2/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('requires each overload to have its own pair of schemas', () => {
    const root = mkdtempSync(join(tmpdir(), 'spark-overload-'))
    try {
      const $schema = 'https://json-schema.org/draft/2020-12/schema'
      const params = {type:'object', properties:{}}
      const methods = [{name:'run'}, {name:'run'}]
      const models = {Demo:{name:'Demo', declarationKind:'interface', interfaceDecl:{members:{attributes:[], methods}}}}
      writeFileSync(join(root, 'manifest.json'), JSON.stringify({files:{'demo.ts':{file:'demo.json'}}}))
      const check = ($defs: Record<string, unknown>) => {
        writeFileSync(join(root, 'demo.json'), JSON.stringify({$schema, models, $defs:{Demo:{$schema, type:'object', $defs}}}))
        assertClassModelGuideExecutableSchemas(root)
      }
      expect(() => check({'method.run.params':params})).toThrow(/overload.1.method.run.params/u)
      const partial = {'overload.1.method.run.params':params, 'overload.1.method.run.return':true,
        'overload.2.method.run.params':params}
      expect(() => check(partial)).toThrow(/overload.2.method.run.return/u)
      check({...partial, 'overload.2.method.run.return':false})
    } finally {
      rmSync(root, {recursive:true, force:true})
    }
  })
})
