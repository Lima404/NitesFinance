import type { ParsedRow } from './types'
import { parseSignedAmount } from './values'

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Lê "<TAG>valor" (no OFX antigo as tags nem sempre são fechadas). */
function readTag(block: string, tag: string): string {
  const match = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block)
  return match ? decodeEntities((match[1] ?? '').trim()) : ''
}

function ofxDate(raw: string): string | null {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(raw)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}

/** OFX (extrato ou fatura). No OFX, débito sempre vem negativo, inclusive no cartão. */
export function parseOfx(text: string): { rows: ParsedRow[]; isCreditCard: boolean } {
  const isCreditCard = /<CCSTMTRS>|<CCACCTFROM>/i.test(text)
  const blocks = text
    .split(/<STMTTRN>/i)
    .slice(1)
    .map((block) => block.split(/<\/STMTTRN>/i)[0] ?? '')

  const rows = blocks.map((block) => {
    const name = readTag(block, 'NAME')
    const memo = readTag(block, 'MEMO')
    const parts = [name, memo].filter(Boolean)
    const description =
      parts.length === 2 && (memo.includes(name) || name.includes(memo))
        ? parts.sort((a, b) => b.length - a.length)[0]!
        : parts.join(' - ')
    return {
      date: ofxDate(readTag(block, 'DTPOSTED')),
      amount: parseSignedAmount(readTag(block, 'TRNAMT')),
      description,
      externalId: readTag(block, 'FITID') || null,
    }
  })
  return { rows, isCreditCard }
}
