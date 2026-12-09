/**
 * Aceita só caminhos internos do app ("/movimentacoes"), pra que o parâmetro
 * ?redirect= do login não possa mandar o usuário pra outro site.
 * "//site.com" e "/\site.com" são tratados pelo navegador como outro domínio.
 */
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  const second = value.charAt(1)
  if (second === '/' || second === '\\') return '/'
  return value
}
