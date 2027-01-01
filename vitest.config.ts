import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    environment: 'jsdom',
    testTimeout: 15_000,
    hookTimeout: 60_000,
    include: ['tests/**/*.test.ts', 'src/platform-adapters/api/**/*.test.ts', 'packages/**/src/tests/**/*.test.ts'],
    setupFiles: ['./tests/vitest-setup.ts']
  },
  resolve: {
    alias: {
      '@': resolve(root, './src'),
      'virtual:spark-components': resolve(root, './tests/support/mocks/virtual-spark-components.ts'),
      // 所有包 → 源码解析（测试不应依赖 dist）；底座链须先 utils 再 json-document（后者 workspace 依赖前者）。
      // --- spark-utils（HTTP / Logger / 导航与权限基础类型）---
      '@spark-appworks/spark-utils/internal': resolve(root, './packages/spark-utils/src/internal/index.ts'),
      '@spark-appworks/spark-utils': resolve(root, './packages/spark-utils/src/index.ts'),
      // --- spark-json-document（JSON Schema / 文档树 SSOT；依赖 spark-utils）---
      '@spark-appworks/spark-json-document/schema': resolve(root, './packages/spark-json-document/src/schema/index.ts'),
      '@spark-appworks/spark-json-document/tree': resolve(root, './packages/spark-json-document/src/tree/index.ts'),
      '@spark-appworks/spark-files': resolve(root, './packages/spark-files/src/index.ts'),
      '@spark-appworks/spark-process': resolve(root, './packages/spark-process/src/index.ts'),
      '@spark-appworks/spark-reference-data': resolve(root, './packages/spark-reference-data/src/index.ts'),
      '@spark-appworks/spark-numbering': resolve(root, './packages/spark-numbering/src/index.ts'),
      '@spark-appworks/spark-batch': resolve(root, './packages/spark-batch/src/index.ts'),
      '@spark-appworks/spark-approval': resolve(root, './packages/spark-approval/src/index.ts'),
      '@spark-appworks/spark-report': resolve(root, './packages/spark-report/src/index.ts'),
      '@spark-appworks/spark-page-delivery': resolve(root, './packages/spark-page-delivery/src/index.ts'),
      '@spark-appworks/spark-json-document': resolve(root, './packages/spark-json-document/src/index.ts'),
      '@spark-appworks/spark-component/runtime': resolve(root, './packages/spark-component/src/runtime/index.ts'),
      '@spark-appworks/spark-component': resolve(root, './packages/spark-component/src/index.ts'),
      '@spark-appworks/spark-data': resolve(root, './packages/spark-data/src/index.ts'),
      '@spark-appworks/spark-data-sdk': resolve(root, './packages/spark-data-sdk/src/index.ts'),
      '@/platform-adapters/api': resolve(root, './src/platform-adapters/api/index.ts'),
      '@spark-appworks/spark-project-model': resolve(root, './packages/spark-project-model/src/index.ts'),
      '@spark-appworks/spark-app': resolve(root, './packages/spark-app/src/index.ts'),
      '@spark-appworks/spark-ai/agent': resolve(root, './packages/spark-ai/src/agent/index.ts'),
      '@spark-appworks/spark-ai/class-model': resolve(root, './packages/spark-ai/src/class-model/index.ts'),
      '@spark-appworks/spark-ai': resolve(root, './packages/spark-ai/src/index.ts'),
      '@spark-appworks/vite-plugin-spark-catalog': resolve(root, './packages/vite-plugin-spark-catalog/src/index.ts')
    }
  },
  esbuild: {
    target: 'node14'
  }
})
