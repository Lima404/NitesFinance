import { normalizeText } from './text'

/**
 * Movimentações entre contas da própria casa. Viram transferência pra não contar duas vezes:
 * a compra no cartão já é a despesa; o pagamento da fatura só move o dinheiro.
 */
const TRANSFER_WORDS = [
  'pagamento de fatura',
  'pagamento fatura',
  'pgto fatura',
  'pagto fatura',
  'pagamento recebido',
  'aplicacao rdb',
  'resgate rdb',
]

/** Nomes que parecem categoria mas não são (Mercado Pago é meio de pagamento, não mercado). */
const NO_CATEGORY_WORDS = ['mercado pago', 'mercadopago']

/** Ordem importa: a primeira regra que bater vence (as mais específicas vêm antes). */
const CATEGORY_RULES: { category: string; kind: 'expense' | 'income'; words: string[] }[] = [
  {
    category: 'Assinaturas',
    kind: 'expense',
    words: [
      'netflix',
      'spotify',
      'amazon prime',
      'prime video',
      'primevideo',
      'disney',
      'disneyplus',
      'hbo',
      'hbomax',
      'globoplay',
      'youtube premium',
      'youtubepremium',
      'apple com bill',
      'icloud',
      'google one',
      'deezer',
      'paramount',
      'crunchyroll',
      'chatgpt',
      'openai',
    ],
  },
  {
    category: 'Alimentação fora',
    kind: 'expense',
    words: [
      'ifood',
      'uber eats',
      'ubereats',
      'rappi',
      'ze delivery',
      'restaurante',
      'lanchonete',
      'pizzaria',
      'hamburgueria',
      'burger',
      'mcdonalds',
      'mc donalds',
      'burger king',
      'subway',
      'outback',
      'sushi',
      'padaria',
      'panificadora',
      'cafeteria',
      'starbucks',
      'bar',
      'churrascaria',
      'acai',
      'sorveteria',
      'delivery',
    ],
  },
  {
    category: 'Compras',
    kind: 'expense',
    words: [
      'mercado livre',
      'mercadolivre',
      'amazon',
      'shopee',
      'magalu',
      'magazine luiza',
      'americanas',
      'aliexpress',
      'shein',
      'renner',
      'riachuelo',
      'zara',
      'centauro',
      'netshoes',
      'kabum',
      'casas bahia',
      'leroy merlin',
      'tok stok',
      'ikea',
    ],
  },
  {
    category: 'Supermercado',
    kind: 'expense',
    words: [
      'supermercado',
      'supermercados',
      'mercado',
      'mercadinho',
      'atacadao',
      'atacadista',
      'assai',
      'carrefour',
      'pao de acucar',
      'hortifruti',
      'sacolao',
      'hipermercado',
    ],
  },
  {
    category: 'Transporte',
    kind: 'expense',
    words: [
      'uber',
      '99',
      '99app',
      '99pop',
      '99 tecnologia',
      'cabify',
      'indriver',
      'posto',
      'combustivel',
      'gasolina',
      'shell',
      'ipiranga',
      'petrobras',
      'br mania',
      'estacionamento',
      'estapar',
      'metro',
      'cptm',
      'onibus',
      'bilhete unico',
      'sem parar',
      'conectcar',
      'veloe',
      'pedagio',
    ],
  },
  {
    category: 'Contas da casa',
    kind: 'expense',
    words: [
      'enel',
      'cemig',
      'light',
      'copel',
      'celesc',
      'coelba',
      'cpfl',
      'energia',
      'eletropaulo',
      'equatorial',
      'neoenergia',
      'sabesp',
      'cedae',
      'copasa',
      'sanepar',
      'embasa',
      'saneamento',
      'agua',
      'comgas',
      'gas',
      'naturgy',
      'ultragaz',
      'liquigas',
      'internet',
      'vivo',
      'claro',
      'tim',
      'oi',
      'sky',
      'telefonica',
    ],
  },
  {
    category: 'Moradia',
    kind: 'expense',
    words: ['aluguel', 'condominio', 'quintoandar', 'quinto andar', 'imobiliaria'],
  },
  {
    category: 'Imposto',
    kind: 'expense',
    words: [
      'imposto',
      'impostos',
      'iptu',
      'ipva',
      'licenciamento',
      'darf',
      'irpf',
      'receita federal',
      'sefaz',
      'tributo',
      'tributos',
      'iof',
    ],
  },
  {
    category: 'Saúde',
    kind: 'expense',
    words: [
      'farmacia',
      'drogaria',
      'droga raia',
      'drogasil',
      'pague menos',
      'panvel',
      'hospital',
      'clinica',
      'laboratorio',
      'unimed',
      'amil',
      'hapvida',
      'sulamerica',
      'odonto',
      'dentista',
      'smartfit',
      'smart fit',
      'academia',
      'bluefit',
      'consulta',
    ],
  },
  {
    category: 'Educação',
    kind: 'expense',
    words: [
      'escola',
      'colegio',
      'faculdade',
      'universidade',
      'curso',
      'udemy',
      'alura',
      'coursera',
      'livraria',
    ],
  },
  {
    category: 'Lazer',
    kind: 'expense',
    words: [
      'cinema',
      'cinemark',
      'ingresso',
      'ingressos',
      'sympla',
      'eventim',
      'show',
      'steam',
      'playstation',
      'xbox',
      'nintendo',
      'viagem',
      'hotel',
      'pousada',
      'airbnb',
      'booking',
      'decolar',
      'latam',
    ],
  },
  {
    category: 'Salário',
    kind: 'income',
    words: ['salario', 'folha', 'proventos', 'remuneracao', 'vencimentos', 'adiantamento salarial'],
  },
  {
    category: 'Rendimentos',
    kind: 'income',
    words: ['rendimento', 'rendimentos', 'juros', 'dividendo', 'dividendos', 'jcp'],
  },
]

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A palavra (ou expressão) aparece inteira na descrição. */
function hasWord(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(word)}($|[^a-z0-9])`).test(text)
}

function prepare(description: string): string {
  // "UBER *TRIP" e "apple.com/bill" viram "uber trip" e "apple com bill".
  return normalizeText(description)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function looksLikeTransfer(description: string): boolean {
  const text = prepare(description)
  return TRANSFER_WORDS.some((word) => hasWord(text, word))
}

/** Nome da categoria sugerida pela descrição, ou null. */
export function suggestCategoryName(
  description: string,
  kind: 'expense' | 'income',
): string | null {
  const text = prepare(description)
  if (NO_CATEGORY_WORDS.some((word) => hasWord(text, word))) return null
  for (const rule of CATEGORY_RULES) {
    if (rule.kind === kind && rule.words.some((word) => hasWord(text, word))) return rule.category
  }
  return null
}

/** A importação sugere essa categoria pelo nome (renomear faz ela deixar de ser sugerida). */
export function isRuleCategory(name: string, kind: 'expense' | 'income'): boolean {
  return CATEGORY_RULES.some((rule) => rule.category === name && rule.kind === kind)
}
