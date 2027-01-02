/** 把包 dist 中无后缀的相对导入改成 NodeNext 可解析的 `.js` 声明。 */
export function rewriteDeclarationSuffixes(distDir: string): number

export function rewriteModuleText(filePath: string, source: string): string

export function resolveRelativeSpecifier(
  filePath: string,
  specifier: string,
  kind: 'declaration' | 'runtime',
): string
