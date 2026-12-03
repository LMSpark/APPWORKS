import { sourceFileFromEmitPath } from '../../class-model/class-model/bundle/class-model-emit-path'
import type { DtsTypeDeclarationModel } from '../../class-model/class-model/types'

export const removedReturnTypeField = ['return', 'Type'].join('')
export const removedReturnTypeRefsField = ['return', 'Type', 'Refs'].join('')
export const removedReturnTextField = ['return', 'Type', 'Text'].join('')

export function bundleSourcePath(sourcePath: string): string {
  return sourceFileFromEmitPath(sourcePath)
}

export function expectClassModel(model: DtsTypeDeclarationModel | undefined, name: string): Extract<DtsTypeDeclarationModel, { declarationKind: 'class' }> {
  if (model?.declarationKind !== 'class') throw new Error(`Expected class model: ${name}`)
  return model
}

export function expectTypeAliasModel(model: DtsTypeDeclarationModel | undefined, name: string): Extract<DtsTypeDeclarationModel, { declarationKind: 'typeAlias' }> {
  if (model?.declarationKind !== 'typeAlias') throw new Error(`Expected type alias model: ${name}`)
  return model
}
