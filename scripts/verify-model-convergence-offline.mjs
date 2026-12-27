#!/usr/bin/env node

/**
 * Offline verification for the current project-model contract and page-design gates.
 */

import { runExactVitest } from './lib/run-exact-vitest.mjs'
import path from 'node:path'
import process from 'node:process'

const ROOT = path.resolve(import.meta.dirname, '..')

const testFiles = [
  'packages/spark-project-model/src/tests/project-model.test.ts',
  'packages/spark-project-model/src/tests/io/project-blueprint-record-store.test.ts',
  'tests/app/services/page-design-operation-guard.test.ts',
  'tests/runtime/page/design/page-design-gates.test.ts',
  'tests/app/services/page-design-ai-runner.test.ts',
  'tests/app/services/project-planning-ai-runner.test.ts',
  'packages/spark-app/src/tests/runtime-target.test.ts',
]

process.exit(runExactVitest(ROOT, testFiles))
