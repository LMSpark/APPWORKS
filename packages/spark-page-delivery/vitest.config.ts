import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

const pkgRoot = resolve(import.meta.dirname)

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@spark-appworks/spark-data': resolve(pkgRoot, '../spark-data/src/index.ts'),
      '@spark-appworks/spark-files': resolve(pkgRoot, '../spark-files/src/index.ts'),
      '@spark-appworks/spark-json-document': resolve(pkgRoot, '../spark-json-document/src/index.ts'),
      '@spark-appworks/spark-project-model': resolve(pkgRoot, '../spark-project-model/src/index.ts'),
      '@spark-appworks/spark-utils/internal': resolve(pkgRoot, '../spark-utils/src/internal/index.ts'),
      '@spark-appworks/spark-utils': resolve(pkgRoot, '../spark-utils/src/index.ts'),
    },
  },
})
