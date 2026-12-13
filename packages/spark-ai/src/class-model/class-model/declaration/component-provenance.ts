/**
 * @module @spark-appworks/spark-ai:class-model/class-model/declaration/component-provenance
 * 职责：为 DTS 投影填充 spark-component 目录层级与组件类型溯源元数据。
 * 边界：只解析文件路径与类名启发式，不查询运行时或导航授权。
 * AI用途：组件分层识别错误或 props 旁路命名时，用本模块核对 provenance 规则。
 */
import type { SourceProvenanceMeta } from '../types'
import type { ComponentDirectoryClassification, ComponentProvenanceMeta } from './declaration-projection-types'

export function createProvenance(input: SourceProvenanceMeta): SourceProvenanceMeta {
  const component = createComponentProvenance(input.file, input.className, input.componentName)
  return component === undefined ? input : { ...input, ...component }
}

export function createComponentProvenance(
  file: string,
  className: string,
  explicitComponentName: string | undefined,
): ComponentProvenanceMeta | undefined {
  const componentPath = readSparkComponentPath(file)
  if (componentPath === undefined) return undefined
  const classification = classifySparkComponentPath(componentPath)
  if (classification === undefined) return undefined
  const componentName = explicitComponentName ?? inferComponentNameFromPath(componentPath)
  const componentType = inferComponentType(className, componentName)
  return {
    ...(componentName === undefined ? {} : { componentName }),
    ...(componentType === undefined ? {} : { componentType }),
    componentLevel: classification.level,
    componentLayer: classification.layer,
    componentDirectory: classification.directory,
  }
}

export function readComponentNameFromPropsFile(file: string): string | undefined {
  const match = /\/([^/]+)\.props(?:\.d)?\.[cm]?ts$/.exec(file)
  return match?.[1]
}

function readSparkComponentPath(file: string): string | undefined {
  const marker = 'packages/spark-component/src/'
  const markerIndex = file.indexOf(marker)
  if (markerIndex < 0) return undefined
  const path = file.slice(markerIndex + marker.length)
  if (path.startsWith('ai/components/SparkAiDataEntry/')) return path
  return path.startsWith('components/') ? path.slice('components/'.length) : undefined
}

function classifySparkComponentPath(componentPath: string): ComponentDirectoryClassification | undefined {
  const [domain, group] = componentPath.split('/')
  if (domain === 'ai' && group === 'components') {
    return {directory: 'ai/components', level: 'table-level', layer: 'data-view-container'}
  }
  if (domain === 'containers') {
    // 只发布标准字段入口，内部的条件编辑器和弹窗不作为可选组件。
    if (componentPath.startsWith('containers/filter/expression/RendererFilterExpression/')) {
      return {directory: 'containers/filter', level: 'field-level', layer: 'data-field'}
    }
    if (group === 'data-views') {
      return {
        directory: 'containers/data-views',
        level: 'table-level',
        layer: 'data-view-container',
      }
    }
    if (group === 'layout') {
      return {
        directory: 'containers/layout',
        level: 'container',
        layer: 'layout-container',
      }
    }
    if (group === 'zones') {
      return {
        directory: 'containers/zones',
        level: 'container',
        layer: 'zone-container',
      }
    }
    if (group === 'support' && isRowScopeComponentPath(componentPath)) {
      return {
        directory: 'containers/support',
        level: 'row-level',
        layer: 'row-scope',
      }
    }
    return undefined
  }
  if (domain === 'fields') {
    if (group === 'data-components') {
      return {
        directory: 'fields/data-components',
        level: 'field-level',
        layer: 'data-field',
      }
    }
    if (group === 'non-data-components') {
      return {
        directory: 'fields/non-data-components',
        level: 'field-level',
        layer: 'field-support',
      }
    }
    return undefined
  }
  if (domain === 'display') {
    if (group === 'data-components') {
      return {
        directory: 'display/data-components',
        level: 'display',
        layer: 'data-display',
      }
    }
    if (group === 'non-data-components') {
      return {
        directory: 'display/non-data-components',
        level: 'display',
        layer: 'static-display',
      }
    }
    return undefined
  }
  if (domain === 'editors') {
    return {
      directory: 'editors',
      level: 'infrastructure',
      layer: 'editor',
    }
  }
  if (domain === 'support') {
    return {
      directory: 'support',
      level: 'infrastructure',
      layer: 'support',
    }
  }
  return undefined
}

function isRowScopeComponentPath(componentPath: string): boolean {
  return /^containers\/support\/scope\/RendererFieldScope\.(?:vue|props(?:\.d)?\.ts)$/u.test(componentPath)
    || componentPath === 'containers/support/scope/RendererHostScope.vue'
}

function inferComponentNameFromPath(componentPath: string): string | undefined {
  const segments = componentPath.split('/')
  const fileName = segments.at(-1)
  if (fileName === undefined) return undefined
  const stem = fileName
    .replace(/\.d\.[cm]?ts$/u, '')
    .replace(/\.[cm]?tsx?$/u, '')
    .replace(/\.(props|types|vue)$/u, '')
  if (isLikelyComponentName(stem)) return stem
  const parent = segments.at(-2)
  return parent !== undefined && isLikelyComponentName(parent) ? parent : undefined
}

function inferComponentType(className: string, componentName: string | undefined): string | undefined {
  if (componentName !== undefined) {
    const explicit = SPECIAL_COMPONENT_TYPES[componentName]
    if (explicit !== undefined) return explicit
  }
  const propsMatch = /^R(.+)Props$/u.exec(className)
  if (propsMatch !== null) {
    const propsName = propsMatch[1]
    if (propsName === undefined) return undefined
    const explicit = SPECIAL_COMPONENT_TYPES[propsName]
    if (explicit !== undefined) return explicit
    if (propsName.startsWith('Display')) return `display-${toKebabCase(propsName.slice('Display'.length))}`
    return `r-${toKebabCase(propsName)}`
  }
  if (componentName === undefined) return undefined
  if (componentName.startsWith('Renderer')) return `r-${toKebabCase(componentName.slice('Renderer'.length))}`
  if (componentName.startsWith('Field')) return `r-${toKebabCase(componentName.slice('Field'.length))}`
  if (componentName.startsWith('Display')) return `display-${toKebabCase(componentName.slice('Display'.length))}`
  return undefined
}

function isLikelyComponentName(value: string): boolean {
  return /^(Renderer|Field|Display|Spark|JsonTree|TreeNodeSummary|Unregistered)/u.test(value)
}

function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/gu, '$1-$2')
    .replace(/[\s_]+/gu, '-')
    .toLowerCase()
}

const SPECIAL_COMPONENT_TYPES: Readonly<Record<string, string>> = {
  DisplayText: 'r-text-display',
  DisplayTag: 'r-tag',
  SparkAiDataEntry: 'ai-data-entry',
  RendererFieldScope: 'r-field-scope',
  SparkCodeEditor: 'code-editor',
  SparkJsonEditor: 'json-editor',
  TreeNodeSummary: 'r-tree-node-summary',
}