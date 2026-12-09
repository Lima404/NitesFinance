import Papa from 'papaparse'

import { normalizeText } from './text'
import type { ParsedRow } from './types'
import { parseSignedAmount, parseStatementDate } from './values'

/** Índice da coluna de cada informação (null = não usada). */
export interface ColumnMapping {
  date: number | null
  description: number | null
  amount: number | null
  credit: number | null
  debit: number | null
  id: number | null
}

/** Layouts conhecidos, que já vêm com a convenção de sinal certa. */
export type CsvProfile = 'nubank-conta' | 'nubank-cartao' | null

export interface CsvTable {
  headers: string[]
  rows: string[][]
  mapping: ColumnMapping
  profile: CsvProfile
}

const DATE_WORDS = ['data', 'date', 'dt']
const AMOUNT_WORDS = ['valor', 'amount', 'value', 'quantia', 'montante']
const CREDIT_WORDS = ['credito', 'creditos', 'entrada', 'entradas']
const DEBIT_WORDS = ['debito', 'debitos', 'saida', 'saidas']
const ID_WORDS = ['identificador', 'id', 'fitid', 'codigo']
const DESCRIPTION_WORDS = [
  'descricao',
  'description',
  'title',
  'titulo',
  'historico',
  'estabelecimento',
  'memo',
  'detalhe',
  'detalhes',
  'lancamento',
  'nome',
]

export const EMPTY_MAPPING: ColumnMapping = {
  date: null,
  description: null,
  amount: null,
  credit: null,
  debit: null,
  id: null,
}

function findColumn(
  headers: string[],
  words: string[],
  used: Set<number>,
  exactOnly = false,
): number | null {
  for (const word of words) {
    const index = headers.findIndex((header, i) => !used.has(i) && header === word)
    if (index >= 0) return index
  }
  if (exactOnly) return null
  for (const word of words) {
    const index = headers.findIndex(
      (header, i) => !used.has(i) && header.split(/[^a-z]+/).includes(word),
    )
    if (index >= 0) return index
  }
  return null
}

/** Adivinha as colunas pelo nome do cabeçalho. */
export function detectColumns(rawHeaders: string[]): ColumnMapping {
  const headers = rawHeaders.map(normalizeText)
  const used = new Set<number>()
  const take = (index: number | null) => {
    if (index !== null) used.add(index)
    return index
  }
  const date = take(findColumn(headers, DATE_WORDS, used))
  const id = take(findColumn(headers, ID_WORDS, used, true))
  const amount = take(findColumn(headers, AMOUNT_WORDS, used))
  const credit = amount === null ? take(findColumn(headers, CREDIT_WORDS, used)) : null
  const debit = amount === null ? take(findColumn(headers, DEBIT_WORDS, used)) : null
  const description = take(findColumn(headers, DESCRIPTION_WORDS, used))
  return { date, description, amount, credit, debit, id }
}

function detectProfile(rawHeaders: string[]): CsvProfile {
  const headers = rawHeaders.map(normalizeText)
  const has = (...names: string[]) => names.every((name) => headers.includes(name))
  if (headers.length === 4 && has('data', 'valor', 'identificador', 'descricao'))
    return 'nubank-conta'
  if (has('date', 'title', 'amount')) return 'nubank-cartao'
  return null
}

function hasValueColumn(mapping: ColumnMapping): boolean {
  return mapping.amount !== null || mapping.credit !== null || mapping.debit !== null
}

/** Célula que é só uma data (com hora, no máximo). */
function isDateCell(cell: string): boolean {
  const value = cell.trim()
  return /^[\d\s/.:TZ+-]+$/.test(value) && parseStatementDate(value) !== null
}

function isAmountCell(cell: string): boolean {
  const value = cell.trim()
  return /\d/.test(value) && !isDateCell(value) && parseSignedAmount(value) !== null
}

/** Linha com cara de movimentação: tem uma data e um valor. */
function looksLikeData(row: string[]): boolean {
  return row.some(isDateCell) && row.some(isAmountCell)
}

/**
 * Completa o mapeamento olhando o conteúdo: a data é a primeira coluna com datas, o valor a
 * primeira com números (o saldo costuma vir depois) e a descrição a primeira com texto.
 */
function guessFromContent(rows: string[][], width: number, base: ColumnMapping): ColumnMapping {
  const sample = rows.slice(0, 50)
  const used = new Set(Object.values(base).filter((index): index is number => index !== null))
  const pick = (test: (cell: string) => boolean): number | null => {
    for (let index = 0; index < width; index++) {
      if (used.has(index)) continue
      const hits = sample.filter((row) => test(row[index] ?? '')).length
      if (sample.length && hits / sample.length >= 0.6) {
        used.add(index)
        return index
      }
    }
    return null
  }
  const mapping = { ...base }
  mapping.date ??= pick(isDateCell)
  if (!hasValueColumn(mapping)) mapping.amount = pick(isAmountCell)
  mapping.description ??= pick((cell) => /[a-z]/i.test(cell) && parseSignedAmount(cell) === null)
  return mapping
}

const DELIMITERS = [',', ';', '\t', '|']

/**
 * Separa as linhas testando cada separador e fica com o que dá mais linhas com o mesmo número
 * de colunas. O detector automático erra quando o valor usa vírgula decimal ("1.500,00") e o
 * separador é ponto e vírgula.
 */
function parseRows(text: string): string[][] {
  let best: string[][] = []
  let bestScore = -1
  for (const delimiter of DELIMITERS) {
    const data = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: 'greedy' }).data.filter(
      (row) => row.some((cell) => cell.trim() !== ''),
    )
    const widths = new Map<number, number>()
    for (const row of data) {
      if (row.length >= 2) widths.set(row.length, (widths.get(row.length) ?? 0) + 1)
    }
    // Pontua pela largura mais comum; empate fica com a de mais colunas.
    for (const [width, count] of widths) {
      const score = count * 1000 + width
      if (score > bestScore) {
        bestScore = score
        best = data
      }
    }
    if (bestScore < 0 && best.length === 0) best = data
  }
  return best
}

/** Lê o CSV (separador por vírgula, ponto e vírgula ou tab) e monta a tabela. */
export function parseCsvTable(text: string): CsvTable {
  return tableFromRows(parseRows(text))
}

/**
 * Acha a linha do cabeçalho (pulando linhas de título que alguns bancos colocam antes) e as
 * colunas. Serve pro CSV e pra planilha do Excel, já transformados em linhas de texto.
 */
export function tableFromRows(data: string[][]): CsvTable {

  for (let i = 0; i < Math.min(15, data.length); i++) {
    const headers = (data[i] ?? []).map((cell) => cell.trim())
    const mapping = detectColumns(headers)
    if (mapping.date !== null && hasValueColumn(mapping)) {
      return { headers, rows: data.slice(i + 1), mapping, profile: detectProfile(headers) }
    }
  }

  // Cabeçalho com nomes desconhecidos: começa na primeira linha com cara de movimentação.
  const firstData = data.findIndex((row, i) => i < 30 && looksLikeData(row))
  if (firstData >= 0) {
    const width = data[firstData]!.length
    const previous = data[firstData - 1]
    const hasHeader = previous?.length === width
    const headers = hasHeader
      ? previous.map((cell) => cell.trim())
      : Array.from({ length: width }, (_, index) => `Coluna ${index + 1}`)
    const rows = data.slice(firstData)
    const base = hasHeader ? detectColumns(headers) : { ...EMPTY_MAPPING }
    return { headers, rows, mapping: guessFromContent(rows, width, base), profile: null }
  }

  const headers = (data[0] ?? []).map((cell) => cell.trim())
  return { headers, rows: data.slice(1), mapping: { ...EMPTY_MAPPING }, profile: null }
}

/** Confere se o mapeamento tem o mínimo pra importar: data e algum valor. */
export function isMappingComplete(mapping: ColumnMapping): boolean {
  return mapping.date !== null && hasValueColumn(mapping)
}

/** Transforma as linhas do CSV em linhas de extrato usando o mapeamento. */
export function csvRowsToParsed(rows: string[][], mapping: ColumnMapping): ParsedRow[] {
  return rows.map((row) => {
    const cell = (index: number | null) => (index === null ? '' : (row[index] ?? '').trim())
    let amount: number | null
    if (mapping.amount !== null) {
      amount = parseSignedAmount(cell(mapping.amount))
    } else {
      const credit = parseSignedAmount(cell(mapping.credit))
      const debit = parseSignedAmount(cell(mapping.debit))
      amount =
        credit === null && debit === null
          ? null
          : Math.round((Math.abs(credit ?? 0) - Math.abs(debit ?? 0)) * 100) / 100
    }
    return {
      date: parseStatementDate(cell(mapping.date)),
      amount,
      description: cell(mapping.description),
      externalId: cell(mapping.id) || null,
    }
  })
}
