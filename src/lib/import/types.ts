/** Uma linha lida do arquivo, antes de virar movimentação. */
export interface ParsedRow {
  /** "2026-12-09", ou null se a data não foi reconhecida. */
  date: string | null
  /** Valor com sinal como está no arquivo, ou null se não foi reconhecido. */
  amount: number | null
  description: string
  /** Id da linha no banco (FITID do OFX, "Identificador" do Nubank), quando existe. */
  externalId: string | null
}
