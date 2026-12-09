/** Minúsculas, sem acento e com espaços simples: "Descrição  " → "descricao". */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Chave pra reconhecer a "mesma" descrição em extratos diferentes: sem números,
 * pontuação e acentos. "Uber *Trip 12/11" → "uber trip".
 */
export function descriptionKey(text: string): string {
  return normalizeText(text)
    .replace(/[0-9]/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Lê o conteúdo do arquivo como texto. Tenta UTF-8; se não for UTF-8 válido, usa
 * Windows-1252 (Latin-1), comum em extratos de bancos brasileiros.
 */
export function decodeBytes(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    text = new TextDecoder('windows-1252').decode(data)
  }
  return text.replace(/^﻿/, '')
}

/** Hash curto e estável (cyrb53) pra gerar um id de linha quando o banco não manda um. */
export function stableHash(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
