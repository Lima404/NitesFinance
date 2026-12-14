/** Regras do cadastro de categorias (tela Categorias). */

export const CATEGORY_NAME_MAX = 40

export type CategoryKind = 'expense' | 'income'

interface NamedCategory {
  id: string
  name: string
  kind: CategoryKind
}

/** Junta espaços repetidos e tira os das pontas. */
export function cleanCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

/**
 * Confere o nome. Devolve o texto do erro ('' = ok). O banco não deixa repetir nome no mesmo
 * tipo, sem diferenciar maiúsculas; aqui também não diferencia acento, pra não ter "Saude" e "Saúde".
 */
export function categoryNameError(
  name: string,
  kind: CategoryKind,
  existing: NamedCategory[],
  selfId?: string,
): string {
  const clean = cleanCategoryName(name)
  if (!clean) return 'Escreva o nome da categoria.'
  if (clean.length > CATEGORY_NAME_MAX) return `Use até ${CATEGORY_NAME_MAX} letras.`
  const key = clean.toLocaleLowerCase('pt-BR')
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })
  const twin = existing.find(
    (category) =>
      category.kind === kind &&
      category.id !== selfId &&
      (category.name.toLocaleLowerCase('pt-BR') === key || collator.compare(category.name, clean) === 0),
  )
  return twin ? `Já existe a categoria ${twin.name}.` : ''
}
