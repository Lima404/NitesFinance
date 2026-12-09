import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { csvRowsToParsed, readStatementXlsx } from '../import'
import { readXlsx } from '../import/xlsx'

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

/** Monta um .xlsx mínimo (dados fictícios) com as abas dadas. */
function makeXlsx(options: {
  sheets: { name: string; xml: string }[]
  shared?: string
  date1904?: boolean
  prefixed?: boolean
}): Uint8Array {
  const sheetTags = options.sheets
    .map((sheet, i) => `<sheet name="${sheet.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')
  const rels = options.sheets
    .map(
      (_, i) =>
        // A segunda aba usa caminho absoluto, como alguns programas gravam.
        `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="${i === 1 ? '/xl/' : ''}worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('')
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${MAIN}" xmlns:r="${REL}"><workbookPr${options.date1904 ? ' date1904="1"' : ''}/><sheets>${sheetTags}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`,
    ),
    'xl/styles.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy;@"/><numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="14"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
    ),
  }
  if (options.shared) {
    files['xl/sharedStrings.xml'] = strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="${MAIN}">${options.shared}</sst>`,
    )
  }
  options.sheets.forEach((sheet, i) => {
    const xml = options.prefixed
      ? `<x:worksheet xmlns:x="${MAIN}"><x:sheetData>${sheet.xml}</x:sheetData></x:worksheet>`
      : `<worksheet xmlns="${MAIN}"><sheetData>${sheet.xml}</sheetData></worksheet>`
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>${xml}`)
  })
  return zipSync(files)
}

// Textos compartilhados: 0 Data, 1 Descrição (em dois pedaços), 2 Valor, 3 NETFLIX.COM
const SHARED =
  '<si><t>Data</t></si><si><r><t>Descri</t></r><r><t>ção</t></r></si><si><t>Valor</t></si><si><t>NETFLIX.COM</t></si>'

const EXTRATO = [
  '<row r="1"><c r="A1" t="inlineStr"><is><t>Extrato de conta corrente</t></is></c></row>',
  '<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="C3" t="s"><v>2</v></c></row>',
  // Data com formato próprio (dd/mm/yyyy), valor negativo com sobra de casas decimais do Excel.
  '<row r="4"><c r="A4" s="1"><v>46365</v></c><c r="B4" t="s"><v>3</v></c><c r="C4" s="3"><v>-59.900000000000006</v></c></row>',
  // Data com formato embutido (14), texto direto na célula e coluna D sobrando.
  '<row r="5"><c r="A5" s="2"><v>46366</v></c><c r="B5" t="inlineStr"><is><t>Pix recebido</t></is></c><c r="C5"><v>1500</v></c><c r="D5" t="b"><v>1</v></c></row>',
].join('')

describe('readXlsx', () => {
  it('lê textos, datas e números como texto, com todas as linhas da mesma largura', () => {
    const sheets = readXlsx(
      makeXlsx({
        sheets: [
          { name: 'Capa', xml: '<row r="1"><c r="B1" t="inlineStr"><is><t>Relatório</t></is></c></row>' },
          { name: 'Extrato', xml: EXTRATO },
        ],
        shared: SHARED,
      }),
    )
    expect(sheets.map((sheet) => sheet.name)).toEqual(['Capa', 'Extrato'])
    expect(sheets[0]!.rows).toEqual([['', 'Relatório']])
    expect(sheets[1]!.rows).toEqual([
      ['Extrato de conta corrente', '', '', ''],
      ['Data', 'Descrição', 'Valor', ''],
      ['09/12/2026', 'NETFLIX.COM', '-59.900000000000006', ''],
      ['10/12/2026', 'Pix recebido', '1500', ''],
    ])
  })

  it('entende planilha com datas a partir de 1904 e tags com prefixo', () => {
    const sheets = readXlsx(
      makeXlsx({
        sheets: [{ name: 'Plan1', xml: '<x:row r="1"><x:c r="A1" s="2"><x:v>44903</x:v></x:c></x:row>' }],
        date1904: true,
        prefixed: true,
      }),
    )
    expect(sheets[0]!.rows).toEqual([['09/12/2026']])
  })

  it('recusa arquivo que não é planilha com mensagem clara', () => {
    expect(() => readXlsx(strToU8('isso não é um zip'))).toThrow(/Não foi possível abrir a planilha/)
  })
})

describe('readStatementXlsx', () => {
  it('escolhe a aba com cara de extrato e lê as movimentações', async () => {
    const file = await readStatementXlsx(
      'extrato.xlsx',
      makeXlsx({
        sheets: [
          { name: 'Capa', xml: '<row r="1"><c r="A1" t="inlineStr"><is><t>Relatório</t></is></c></row>' },
          { name: 'Extrato', xml: EXTRATO },
        ],
        shared: SHARED,
      }),
    )
    expect(file.format).toBe('xlsx')
    expect(file.csv?.headers).toEqual(['Data', 'Descrição', 'Valor', ''])
    expect(csvRowsToParsed(file.csv!.rows, file.csv!.mapping)).toEqual([
      { date: '2026-12-09', description: 'NETFLIX.COM', amount: -59.9, externalId: null },
      { date: '2026-12-10', description: 'Pix recebido', amount: 1500, externalId: null },
    ])
  })
})
