/**
 * Liberação pra criar uma casa nova: quem administra o app libera o e-mail de alguém
 * (ex: a mãe), que entra com o Google e cria a casa dela, separada da sua.
 */

export interface HouseholdPass {
  id: string
  email: string
  createdAt: string
  usedAt: string | null
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function cleanEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/** Pendentes primeiro (mais antigas no topo), depois as já usadas (mais recentes no topo). */
export function sortPasses(passes: HouseholdPass[]): HouseholdPass[] {
  return [...passes].sort((a, b) => {
    if (!a.usedAt !== !b.usedAt) return a.usedAt ? 1 : -1
    if (a.usedAt && b.usedAt) return b.usedAt.localeCompare(a.usedAt)
    return a.createdAt.localeCompare(b.createdAt)
  })
}

/**
 * Erro do e-mail digitado, ou null se dá pra liberar.
 * `members` e `invites` são os e-mails da sua casa: convite pendente faz a pessoa entrar
 * na sua casa, então os dois caminhos não podem existir juntos.
 */
export function passEmailError(
  raw: string,
  context: { members: string[]; invites: string[]; passes: HouseholdPass[] },
): string | null {
  const email = cleanEmail(raw)
  if (!EMAIL_PATTERN.test(email)) return 'Confira o e-mail digitado.'
  if (context.members.some((m) => cleanEmail(m) === email)) {
    return 'Essa pessoa já participa da casa de vocês.'
  }
  if (context.invites.some((i) => cleanEmail(i) === email)) {
    return 'Esse e-mail tem um convite pra casa de vocês. Cancele o convite antes de liberar uma casa nova.'
  }
  const existing = context.passes.find((p) => p.email === email)
  if (existing && !existing.usedAt) return 'Esse e-mail já está liberado.'
  if (existing) return 'Esse e-mail já criou uma casa.'
  return null
}
