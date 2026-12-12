import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DtsClassModelBundleLoader } from '@spark-appworks/spark-ai/class-model'
import { getDtsClassModelManifestUrl } from '../../src/services/class-model-artifacts/artifact-urls'
import { createClassModelStaticMiddleware } from '../../tools/vite-plugin-class-model-static'

type ClassModelStaticMiddleware = ReturnType<typeof createClassModelStaticMiddleware>

describe('ClassModel manifest delivery', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('resolves the default and a configured release against the application origin', () => {
    vi.stubEnv('VITE_CLASS_MODEL_MANIFEST_URL', '')
    expect(getDtsClassModelManifestUrl('https://app.example/apps/demo')).toBe('https://app.example/dts-class-model/manifest.json')
    vi.stubEnv('VITE_CLASS_MODEL_MANIFEST_URL', '/metadata/v3/manifest.json')
    expect(getDtsClassModelManifestUrl('https://app.example')).toBe('https://app.example/metadata/v3/manifest.json')
  })

  it('uses the configured manifest and resolves real schema data from its own release directory', async () => {
    const base = 'https://models.example/releases/42/'
    vi.stubEnv('VITE_CLASS_MODEL_MANIFEST_URL', `${base}manifest.json`)
    const requested: string[] = []
    const source = 'src/services/project-planning/project-planning-agent-workflow-binding.ts'
    const loader = new DtsClassModelBundleLoader({
      manifestUrl: getDtsClassModelManifestUrl('https://app.example'),
      fetchJson: async url => {
        requested.push(url)
        const resource = url === `${base}manifest.json` ? 'manifest.json' : `files/${source}.json`
        return JSON.parse(await readFile(join('generated/dts-class-model', resource), 'utf8'))
      },
    })
    const projection = await loader.ensureSourcePath(source)
    expect(projection.models['ProjectPlanningBlueprintFacade']?.jsonSchema).toBeDefined()
    expect(requested).toEqual([`${base}manifest.json`, `${base}files/${source}.json`])
  })

  it('reports a failed manifest read without falling back to a different release', async () => {
    const url = 'https://models.example/42/manifest.json'
    vi.stubEnv('VITE_CLASS_MODEL_MANIFEST_URL', url)
    const fetchJson = vi.fn().mockRejectedValue(new Error('missing release'))
    const loader = new DtsClassModelBundleLoader({ manifestUrl: getDtsClassModelManifestUrl(), fetchJson })
    await expect(loader.init()).rejects.toThrow('missing release')
    expect(fetchJson).toHaveBeenCalledExactlyOnceWith(url)
  })

  it.each(['generated/manifest.json', 'file:///models/manifest.json', '//other.example/m.json',
    '/models\\manifest.json', '/models/manifest.json#part', 'https://user@models.example/m.json'])(
    'rejects an invalid deployment reference %s', reference => {
      vi.stubEnv('VITE_CLASS_MODEL_MANIFEST_URL', reference)
      expect(() => getDtsClassModelManifestUrl('https://app.example')).toThrow()
    },
  )
})

class ClassModelStaticResponseSink {
  public destroyed = false
  public readonly headers = new Map<string, number | string | readonly string[]>()
  public statusCode = 200
  public writableEnded = false
  private readonly chunks: Buffer[] = []
  private readonly resolveEnd: () => void

  public constructor(resolveEnd: () => void) {
    this.resolveEnd = resolveEnd
  }

  public setHeader(name: string, value: number | string | readonly string[]): void {
    this.headers.set(name, value)
  }

  public end(chunk?: string | Uint8Array): void {
    if (chunk !== undefined) {
      this.chunks.push(Buffer.from(chunk))
    }
    this.writableEnded = true
    this.resolveEnd()
  }

  public text(): string {
    return Buffer.concat(this.chunks).toString('utf8')
  }
}

describe('vite-plugin-class-model-static', () => {
  it('serves ClassModel files through a structurally writable response', async () => {
    const sourceDir = await mkdtemp(join(tmpdir(), 'spark-class-model-static-'))
    try {
      await writeFile(join(sourceDir, 'manifest.json'), '{"ok":true}\n', 'utf8')
      await mkdir(join(sourceDir, 'files'))
      await writeFile(join(sourceDir, 'files', 'model.ts.json'), '{"kind":"model"}', 'utf8')
      await writeFile(join(sourceDir, 'semantic-gaps.json'), '{}', 'utf8')

      const middleware = createClassModelStaticMiddleware(sourceDir, '/dts-class-model')
      const response = await serveStatic(middleware, '/dts-class-model/manifest.json')

      expect(response.writableEnded).toBe(true)
      expect(response.headers.get('Content-Type')).toBe('application/json; charset=utf-8')
      expect(response.text()).toBe('{"ok":true}\n')
      const shard = await serveStatic(middleware, '/dts-class-model/files/model.ts.json?v=1')
      expect(shard.text()).toBe('{"kind":"model"}')
      for (const path of ['.dts-manifest.json', 'semantic-gaps.json', 'files/../semantic-gaps.json']) {
        const hidden = await serveStatic(middleware, `/dts-class-model/${path}`)
        expect(hidden.statusCode).toBe(404)
      }
    } finally {
      await rm(sourceDir, { recursive: true, force: true })
    }
  })
})

function serveStatic(middleware: ClassModelStaticMiddleware, url: string): Promise<ClassModelStaticResponseSink> {
  return new Promise((resolve, reject) => {
    const response = new ClassModelStaticResponseSink(() => resolve(response))
    middleware({ url }, response, (error) => {
      if (error === undefined) {
        reject(new Error('Expected static middleware to serve the ClassModel request.'))
        return
      }
      reject(error)
    })
  })
}
