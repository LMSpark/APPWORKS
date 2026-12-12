#!/usr/bin/env node

/**
 * 前端生产构建：根 Vite 应用（monorepo 包通过 vite alias 指向 src，无需预构建 dist）。
 *
 * Vite 按部署配置选择独立清单 URL 或由静态插件准备本地 ClassModel 数据。
 */

import { ROOT_DIR, runCommand } from './build-shared.mjs'
import { buildDebugBreak } from './lib/build-debug.mjs'

console.log('\n🧩 组件注册模式: 编译时注册（packages 走 Vite alias → src）')
buildDebugBreak('build-frontend:before-vite-build')
runCommand('pnpm exec vite build', { cwd: ROOT_DIR })
buildDebugBreak('build-frontend:complete')
