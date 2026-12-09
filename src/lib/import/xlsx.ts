import { strFromU8, unzipSync } from 'fflate'

/**
 * Leitor mínimo de planilha do Excel (.xlsx): só os valores das células, como texto, no mesmo
 * formato que a leitura de CSV entende. Data vira "dd/mm/aaaa"; número fica como está
 * ("-59.9"); texto, como está. O .xlsx é um zip com XMLs dentro, lido aqui com o leitor de
 * XML do navegador.
 */

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

/** Formatos de número embutidos do Excel que são data (com dia, mês ou ano). */
const BUILTIN_DATE_FORMATS = new Set([
  14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58,
])

export interface XlsxSheet {
  name: string
  rows: string[][]
}

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Não foi possível ler a planilha. Confira se o arquivo abre no Excel.')
  }
  return doc
}

/** Elementos pelo nome sem prefixo (alguns programas escrevem <x:row> em vez de <row>). */
function all(node: Document | Element, name: string): Element[] {
  return Array.from(node.getElementsByTagNameNS('*', name))
}

function isDateFormatCode(code: string): boolean {
  // Tira textos entre aspas, cores/condições entre colchetes e caracteres escapados.
  const cleaned = code
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
  return /[dy]/i.test(cleaned)
}

/** "A1" → 0, "C7" → 2, "AA3" → 26. */
function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A'
  let index = 0
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64)
  return index - 1
}

/** Número de série do Excel → "dd/mm/aaaa". */
function serialToDate(serial: number, date1904: boolean): string {
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  const date = new Date(epoch + Math.floor(serial) * 86_400_000)
  const day = String(date.getUTCDate()).padStart(2, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getUTCFullYear()}`
}

export function readXlsx(bytes: Uint8Array): XlsxSheet[] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('Não foi possível abrir a planilha. Confira se é um arquivo .xlsx do Excel.')
  }
  const xml = (path: string) => {
    const data = files[path]
    return data ? parseXml(strFromU8(data)) : null
  }

  // Textos repetidos ficam numa lista à parte (sharedStrings); a célula guarda só a posição.
  const shared = (() => {
    const doc = xml('xl/sharedStrings.xml')
    if (!doc) return []
    return all(doc, 'si').map((item) =>
      all(item, 't')
        .filter((t) => t.parentElement?.localName !== 'rPh')
        .map((t) => t.textContent ?? '')
        .join(''),
    )
  })()

  // Estilos: qual estilo de célula mostra o número como data.
  const dateStyles = (() => {
    const doc = xml('xl/styles.xml')
    if (!doc) return new Set<number>()
    const customDates = new Set(
      all(doc, 'numFmt')
        .filter((format) => isDateFormatCode(format.getAttribute('formatCode') ?? ''))
        .map((format) => Number(format.getAttribute('numFmtId'))),
    )
    const cellXfs = all(doc, 'cellXfs')[0]
    const styles = new Set<number>()
    if (!cellXfs) return styles
    Array.from(cellXfs.children)
      .filter((child) => child.localName === 'xf')
      .forEach((xf, index) => {
        const id = Number(xf.getAttribute('numFmtId') ?? 0)
        if (BUILTIN_DATE_FORMATS.has(id) || customDates.has(id)) styles.add(index)
      })
    return styles
  })()

  // Abas na ordem do arquivo, com o caminho de cada uma.
  const workbook = xml('xl/workbook.xml')
  const rels = xml('xl/_rels/workbook.xml.rels')
  const date1904 = workbook
    ? ['1', 'true'].includes(all(workbook, 'workbookPr')[0]?.getAttribute('date1904') ?? '')
    : false
  const targets = new Map(
    (rels ? all(rels, 'Relationship') : []).map((rel) => [
      rel.getAttribute('Id') ?? '',
      rel.getAttribute('Target') ?? '',
    ]),
  )
  let sheetPaths = (workbook ? all(workbook, 'sheet') : []).map((sheet) => {
    const id = sheet.getAttributeNS(REL_NS, 'id') ?? sheet.getAttribute('r:id') ?? ''
    const target = targets.get(id) ?? ''
    return {
      name: sheet.getAttribute('name') ?? '',
      path: target.startsWith('/') ? target.slice(1) : `xl/${target}`,
    }
  })
  if (sheetPaths.length === 0) {
    sheetPaths = Object.keys(files)
      .filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/.test(path))
      .sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]))
      .map((path, index) => ({ name: `Planilha ${index + 1}`, path }))
  }

  function cellText(cell: Element): string {
    const type = cell.getAttribute('t') ?? 'n'
    const value = all(cell, 'v')[0]?.textContent ?? ''
    switch (type) {
      case 's':
        return shared[Number(value)] ?? ''
      case 'inlineStr':
        return all(cell, 't')
          .map((t) => t.textContent ?? '')
          .join('')
      case 'str':
      case 'd':
        return value
      case 'b':
      case 'e':
        return ''
      default: {
        if (!value) return ''
        const number = Number(value)
        if (Number.isNaN(number)) return value
        if (dateStyles.has(Number(cell.getAttribute('s') ?? 0))) {
          return serialToDate(number, date1904)
        }
        return /e/i.test(value) ? String(number) : value
      }
    }
  }

  return sheetPaths.flatMap(({ name, path }) => {
    const doc = xml(path)
    if (!doc) return []
    const rows: string[][] = []
    for (const row of all(doc, 'row')) {
      const cells: string[] = []
      let next = 0
      for (const cell of all(row, 'c')) {
        const ref = cell.getAttribute('r')
        const index = ref ? columnIndex(ref) : next
        cells[index] = cellText(cell).trim()
        next = index + 1
      }
      const filled = Array.from(cells, (cell) => cell ?? '')
      if (filled.some((cell) => cell !== '')) rows.push(filled)
    }
    // Todas as linhas com a mesma largura, como no CSV.
    const width = Math.max(0, ...rows.map((row) => row.length))
    for (const row of rows) while (row.length < width) row.push('')
    return [{ name, rows }]
  })
}
