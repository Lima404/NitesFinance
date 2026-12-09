import {
  isMappingComplete,
  parseCsvTable,
  tableFromRows,
  type CsvProfile,
  type CsvTable,
} from './csv'
import { parseOfx } from './ofx'
import { decodeBytes } from './text'
import type { ParsedRow } from './types'

export type StatementFormat = 'csv' | 'ofx' | 'xlsx'

export interface StatementFile {
  fileName: string
  format: StatementFormat
  /** No CSV e no XLSX: tabela, cabeçalhos e colunas detectadas. */
  csv: CsvTable | null
  /** Só no OFX: linhas já lidas. */
  ofxRows: ParsedRow[] | null
  /** Arquivo de fatura de cartão (OFX de cartão ou CSV da fatura do Nubank). */
  isCreditCard: boolean
  profile: CsvProfile
}

export const ACCEPTED_EXTENSIONS = '.csv,.ofx,.qfx,.txt,.xlsx'
export const MAX_FILE_BYTES = 5 * 1024 * 1024

/** Lê o conteúdo de um extrato (CSV ou OFX) já decodificado. */
export function readStatementText(fileName: string, text: string): StatementFile {
  const isOfx = /\.(ofx|qfx)$/i.test(fileName) || /<OFX>|<STMTTRN>/i.test(text)
  if (isOfx) {
    const { rows, isCreditCard } = parseOfx(text)
    return { fileName, format: 'ofx', csv: null, ofxRows: rows, isCreditCard, profile: null }
  }
  const csv = parseCsvTable(text)
  return {
    fileName,
    format: 'csv',
    csv,
    ofxRows: null,
    isCreditCard: csv.profile === 'nubank-cartao',
    profile: csv.profile,
  }
}

/**
 * Lê uma planilha do Excel: fica com a primeira aba que tem cara de extrato (data e valor);
 * se nenhuma tiver, com a de mais linhas, pra pessoa escolher as colunas.
 */
export async function readStatementXlsx(
  fileName: string,
  bytes: Uint8Array,
): Promise<StatementFile> {
  // Carregado só quando chega uma planilha, pra não pesar a tela pra quem usa CSV.
  const { readXlsx } = await import('./xlsx')
  const tables = readXlsx(bytes)
    .filter((sheet) => sheet.rows.length > 0)
    .map((sheet) => tableFromRows(sheet.rows))
  const csv =
    tables.find((table) => isMappingComplete(table.mapping)) ??
    tables.sort((a, b) => b.rows.length - a.rows.length)[0] ??
    tableFromRows([])
  return {
    fileName,
    format: 'xlsx',
    csv,
    ofxRows: null,
    isCreditCard: csv.profile === 'nubank-cartao',
    profile: csv.profile,
  }
}

/** Lê o arquivo escolhido pela pessoa. Lança erro com mensagem pronta pra mostrar. */
export async function readStatementFile(file: File): Promise<StatementFile> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('O arquivo passa de 5 MB. Exporte um período menor e tente de novo.')
  }
  if (/\.xls$/i.test(file.name)) {
    throw new Error(
      'Arquivo .xls (Excel antigo) não é aceito. Abra no Excel e salve como .xlsx ou CSV.',
    )
  }
  if (/\.xlsx$/i.test(file.name)) {
    return readStatementXlsx(file.name, new Uint8Array(await file.arrayBuffer()))
  }
  if (!/\.(csv|ofx|qfx|txt)$/i.test(file.name)) {
    throw new Error('Esse tipo de arquivo não é aceito. Use CSV, OFX ou XLSX.')
  }
  const text = decodeBytes(await file.arrayBuffer())
  return readStatementText(file.name, text)
}

export type { ColumnMapping, CsvProfile } from './csv'
export { csvRowsToParsed, detectColumns, isMappingComplete } from './csv'
export type { ParsedRow } from './types'
