<script setup lang="ts">
import { CircleCheck, FileText } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import AccountPicker from '@/components/import/AccountPicker.vue'
import ColumnMapping from '@/components/import/ColumnMapping.vue'
import FileDropzone from '@/components/import/FileDropzone.vue'
import ImportHistory from '@/components/import/ImportHistory.vue'
import ReviewTable from '@/components/import/ReviewTable.vue'
import { Button } from '@/components/ui/button'
import type { AccountType } from '@/lib/accounts'
import { formatCurrency } from '@/lib/format'
import {
  csvRowsToParsed,
  isMappingComplete,
  readStatementFile,
  type ColumnMapping as Mapping,
  type ParsedRow,
  type StatementFile,
} from '@/lib/import'
import {
  buildReviewItems,
  markDuplicates,
  selectionTotals,
  type CategoryHint,
  type ExistingTransaction,
  type ReviewItem,
} from '@/lib/import/review'
import {
  fetchCategoryHints,
  fetchExistingInRange,
  importTransactions,
  type ImportResult,
} from '@/services/imports'
import { useAccountsStore } from '@/stores/accounts'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'
import { useRecurringStore } from '@/stores/recurring'

type Step = 'pick' | 'review' | 'done'
type Filter = 'all' | 'new' | 'existing' | 'ignored'

const PAGE_SIZE = 200

const household = useHouseholdStore()
const accounts = useAccountsStore()
const categories = useCategoriesStore()
const recurringStore = useRecurringStore()

const step = ref<Step>('pick')
const reading = ref(false)
const readError = ref('')
const statement = ref<StatementFile | null>(null)
const mapping = ref<Mapping | null>(null)
const accountId = ref('')
const accountError = ref('')
const invertOverride = ref<boolean | null>(null)
const hints = ref(new Map<string, CategoryHint>())
const existing = ref<ExistingTransaction[]>([])
const checkingExisting = ref(false)
const existingFailed = ref(false)
const items = ref<ReviewItem[]>([])
const filter = ref<Filter>('all')
const visibleCount = ref(PAGE_SIZE)
const importing = ref(false)
const importError = ref('')
const result = ref<(ImportResult & { month: string | null }) | null>(null)

const account = computed(() => accounts.items.find((item) => item.id === accountId.value) ?? null)

const parsedRows = computed<ParsedRow[]>(() => {
  const file = statement.value
  if (!file) return []
  if (file.ofxRows) return file.ofxRows
  if (!file.csv || !mapping.value || !isMappingComplete(mapping.value)) return []
  return csvRowsToParsed(file.csv.rows, mapping.value)
})

/**
 * Se o gasto vem positivo no arquivo. OFX já traz o sinal certo; os layouts do Nubank são
 * conhecidos; nos outros CSV, fatura de cartão costuma trazer compra positiva.
 */
const invertSign = computed({
  get(): boolean {
    const file = statement.value
    if (!file || file.format === 'ofx') return false
    if (invertOverride.value !== null) return invertOverride.value
    if (file.profile === 'nubank-cartao') return true
    if (file.profile === 'nubank-conta') return false
    if (account.value?.type !== 'credit_card') return false
    const amounts = parsedRows.value.map((row) => row.amount ?? 0)
    return amounts.filter((value) => value > 0).length > amounts.filter((value) => value < 0).length
  },
  set(value: boolean) {
    invertOverride.value = value
  },
})

function categoryIdByName(name: string, kind: 'expense' | 'income'): string | null {
  return (
    categories.items.find(
      (category) => category.name === name && category.kind === kind && !category.archived,
    )?.id ?? null
  )
}

const baseItems = computed(() =>
  buildReviewItems(parsedRows.value, {
    invertSign: invertSign.value,
    hints: hints.value,
    categoryIdByName,
    findRecurring: recurringStore.find,
  }),
)

// Mapeamento ou sinal mudou: refaz a lista (o que a pessoa editou nas linhas recomeça).
watch(baseItems, (base) => {
  items.value = markDuplicates(base, existing.value, accountId.value || null)
  visibleCount.value = PAGE_SIZE
})

// Trocou a conta ou chegou a conferência: só remarca o que já foi lançado.
watch([existing, accountId], () => {
  items.value = markDuplicates(items.value, existing.value, accountId.value || null)
})

watch(accountId, () => {
  accountError.value = ''
})

/** Período do arquivo, pra buscar só o que já existe nessas datas. */
const dateRange = computed(() => {
  const dates = baseItems.value
    .filter((item) => item.date && item.status !== 'invalid')
    .map((item) => item.date)
    .sort()
  return dates.length ? `${dates[0]}|${dates[dates.length - 1]}` : ''
})

let rangeRequest = 0
watch(dateRange, async (range) => {
  const householdId = household.current?.id
  existingFailed.value = false
  if (!range || !householdId) {
    existing.value = []
    return
  }
  const request = ++rangeRequest
  const [start, end] = range.split('|') as [string, string]
  checkingExisting.value = true
  try {
    const rows = await fetchExistingInRange(householdId, start, end)
    if (request === rangeRequest) existing.value = rows
  } catch {
    if (request === rangeRequest) {
      existing.value = []
      existingFailed.value = true
    }
  } finally {
    if (request === rangeRequest) checkingExisting.value = false
  }
})

const suggestedAccount = computed<{ name: string; type: AccountType }>(() => {
  const file = statement.value
  const isCard = file?.isCreditCard ?? false
  const isNubank = file?.profile !== null && file?.profile !== undefined
  if (isNubank)
    return { name: isCard ? 'Cartão Nubank' : 'Nubank', type: isCard ? 'credit_card' : 'checking' }
  return { name: '', type: isCard ? 'credit_card' : 'checking' }
})

/** Se só existe uma conta do tipo do arquivo, já escolhe ela. */
function preselectAccount() {
  const sameType = accounts.items.filter((item) => item.type === suggestedAccount.value.type)
  const byName = accounts.items.find(
    (item) => item.name.toLowerCase() === suggestedAccount.value.name.toLowerCase(),
  )
  accountId.value = byName?.id ?? (sameType.length === 1 ? sameType[0]!.id : '')
}

async function handleFile(file: File) {
  readError.value = ''
  reading.value = true
  try {
    const parsed = await readStatementFile(file)
    const rowCount = parsed.ofxRows?.length ?? parsed.csv?.rows.length ?? 0
    if (rowCount === 0) {
      readError.value =
        'Não encontramos movimentações nesse arquivo. Confira se é o extrato exportado do banco, em CSV, OFX ou XLSX.'
      return
    }
    const householdId = household.current?.id
    const [loadedHints] = await Promise.all([
      householdId
        ? fetchCategoryHints(householdId).catch(() => new Map<string, CategoryHint>())
        : new Map<string, CategoryHint>(),
      categories.load(),
      accounts.load(),
      recurringStore.load(),
    ])
    hints.value = loadedHints
    invertOverride.value = null
    existing.value = []
    filter.value = 'all'
    importError.value = ''
    mapping.value = parsed.csv ? { ...parsed.csv.mapping } : null
    statement.value = parsed
    preselectAccount()
    step.value = 'review'
  } catch (error) {
    readError.value =
      error instanceof Error && error.message
        ? error.message
        : 'Não foi possível ler o arquivo. Tente de novo.'
  } finally {
    reading.value = false
  }
}

function reset() {
  step.value = 'pick'
  statement.value = null
  mapping.value = null
  result.value = null
  importError.value = ''
  readError.value = ''
}

function changeItem(key: string, patch: Partial<ReviewItem>) {
  items.value = items.value.map((item) => {
    if (item.key !== key) return item
    const next = { ...item, ...patch }
    // Trocou o tipo: a recorrente de despesa não serve pra receita (e transferência não repete).
    if (patch.kind && patch.kind !== item.kind) {
      next.recurringId = recurringStore.find(next.kind, next.description)
      next.recurring = next.kind !== 'transfer' && (item.recurring || next.recurringId !== null)
    }
    return next
  })
}

function isEditable(item: ReviewItem) {
  return item.status === 'new' || item.status === 'similar'
}

const groups: Record<Filter, (item: ReviewItem) => boolean> = {
  all: () => true,
  new: (item) => item.status === 'new',
  existing: (item) => item.status === 'imported' || item.status === 'similar',
  ignored: (item) => item.status === 'ignored' || item.status === 'invalid',
}
const filterLabels: Record<Filter, string> = {
  all: 'Todas',
  new: 'Novas',
  existing: 'Já lançadas',
  ignored: 'Ignoradas',
}
const filters = computed(() =>
  (Object.keys(groups) as Filter[])
    .map((key) => ({
      key,
      label: filterLabels[key],
      count: items.value.filter(groups[key]).length,
    }))
    .filter((entry) => entry.key === 'all' || entry.count > 0),
)
const filtered = computed(() => items.value.filter(groups[filter.value]))
const visible = computed(() => filtered.value.slice(0, visibleCount.value))

watch(filter, () => {
  visibleCount.value = PAGE_SIZE
})

const editableInFilter = computed(() => filtered.value.filter(isEditable))
const allInFilterChecked = computed(
  () => editableInFilter.value.length > 0 && editableInFilter.value.every((item) => item.include),
)

function toggleAllInFilter(checked: boolean) {
  const keys = new Set(editableInFilter.value.map((item) => item.key))
  items.value = items.value.map((item) =>
    keys.has(item.key) ? { ...item, include: checked } : item,
  )
}

const selected = computed(() => items.value.filter((item) => item.include && isEditable(item)))
const totals = computed(() => selectionTotals(selected.value))
/** Só o que tem valor: "Despesas R$ 292,90 · Transferências R$ 1.200,00". */
const totalsText = computed(() =>
  [
    ['Receitas', totals.value.income],
    ['Despesas', totals.value.expense],
    ['Transferências', totals.value.transfer],
  ]
    .filter(([, value]) => Number(value) > 0)
    .map(([label, value]) => `${label} ${formatCurrency(Number(value))}`)
    .join(' · '),
)
const mappingIncomplete = computed(
  () => Boolean(statement.value?.csv) && (!mapping.value || !isMappingComplete(mapping.value)),
)

async function submit() {
  importError.value = ''
  const file = statement.value
  if (!file) return
  if (!accountId.value) {
    accountError.value = 'Escolha em qual conta essas movimentações entram.'
    document
      .getElementById('account-section')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }
  if (selected.value.length === 0) return

  importing.value = true
  try {
    const response = await importTransactions(
      accountId.value,
      file.fileName,
      file.format,
      selected.value,
    )
    if (selected.value.some((item) => item.recurring)) void recurringStore.refresh()
    const dates = selected.value.map((item) => item.date).sort()
    const lastDate = dates[dates.length - 1]
    result.value = { ...response, month: lastDate ? lastDate.slice(0, 7) : null }
    step.value = 'done'
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    importError.value =
      code === 'P0002'
        ? 'Essa conta não foi encontrada. Escolha outra conta e tente de novo.'
        : 'Não foi possível importar. Nada foi gravado; tente de novo.'
  } finally {
    importing.value = false
  }
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <!-- 1. Escolher o arquivo -->
    <template v-if="step === 'pick'">
      <div class="flex flex-col gap-4">
        <p class="max-w-2xl text-muted-foreground">
          Envie o extrato exportado do banco. Antes de gravar, vocês conferem cada linha, ajustam as
          categorias e veem o que já estava lançado.
        </p>
        <FileDropzone :busy="reading" @file="handleFile" />
        <p v-if="readError" role="alert" class="text-sm text-destructive">{{ readError }}</p>
        <div class="rounded-[1rem] border border-border bg-card p-4 text-sm">
          <p class="font-medium">Onde achar o arquivo</p>
          <p class="mt-1 text-muted-foreground">
            No app ou no site do banco, procure a opção de exportar o extrato e escolha CSV, OFX ou
            Excel (XLSX). No Nubank, o extrato da conta e a fatura do cartão são arquivos separados:
            importe cada um na sua conta.
          </p>
        </div>
      </div>
      <ImportHistory />
    </template>

    <!-- 2. Conferir -->
    <template v-else-if="step === 'review' && statement">
      <div
        class="flex flex-wrap items-center gap-3 rounded-[1rem] border border-border bg-card p-4"
      >
        <FileText class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">{{ statement.fileName }}</p>
          <p class="text-xs text-muted-foreground">
            {{ statement.format === 'xlsx' ? 'Planilha do Excel' : statement.format.toUpperCase() }}
            <template v-if="statement.profile === 'nubank-conta'">
              · Extrato da conta Nubank</template
            >
            <template v-else-if="statement.profile === 'nubank-cartao'">
              · Fatura do cartão Nubank</template
            >
            <template v-else-if="statement.isCreditCard"> · Fatura de cartão</template>
          </p>
        </div>
        <Button variant="ghost" class="-mr-2" :disabled="importing" @click="reset">
          Trocar arquivo
        </Button>
      </div>

      <section id="account-section" class="flex flex-col gap-2">
        <AccountPicker
          v-model="accountId"
          :suggested-name="suggestedAccount.name"
          :suggested-type="suggestedAccount.type"
        />
        <p v-if="accountError" role="alert" class="text-sm text-destructive">{{ accountError }}</p>
      </section>

      <ColumnMapping
        v-if="statement.csv && mapping"
        v-model="mapping"
        v-model:invert-sign="invertSign"
        :headers="statement.csv.headers"
        :sample="statement.csv.rows[0] ?? []"
        :recognized="statement.profile !== null"
      />

      <section v-if="!mappingIncomplete" aria-labelledby="review-title" class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <h2 id="review-title" class="text-lg font-semibold">Conferir movimentações</h2>
          <p class="text-sm text-muted-foreground">
            Ajuste o tipo e a categoria se precisar. Desmarque o que não deve entrar.
          </p>
        </div>

        <p v-if="checkingExisting" class="text-sm text-muted-foreground">
          Conferindo o que já está lançado…
        </p>
        <p v-else-if="existingFailed" class="text-sm text-muted-foreground">
          Não deu pra conferir o que já está lançado. Linhas desse mesmo arquivo que já foram
          importadas são puladas de qualquer jeito.
        </p>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Filtrar linhas" class="flex flex-wrap gap-2">
            <button
              v-for="entry in filters"
              :key="entry.key"
              type="button"
              role="tab"
              :aria-selected="filter === entry.key"
              class="h-11 rounded-lg border px-4 text-sm font-medium transition-colors"
              :class="
                filter === entry.key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              "
              @click="filter = entry.key"
            >
              {{ entry.label }} <span class="tabular-nums">({{ entry.count }})</span>
            </button>
          </div>
          <label
            v-if="editableInFilter.length"
            class="flex min-h-11 items-center gap-3 text-sm text-muted-foreground"
          >
            <input
              type="checkbox"
              class="size-5 accent-primary"
              :checked="allInFilterChecked"
              @change="toggleAllInFilter(($event.target as HTMLInputElement).checked)"
            />
            Marcar todas
          </label>
        </div>

        <ReviewTable v-if="visible.length" :items="visible" @change="changeItem" />
        <p
          v-else
          class="rounded-[1rem] border border-border bg-card p-4 text-sm text-muted-foreground"
        >
          Nenhuma linha nesse filtro.
        </p>
        <Button
          v-if="filtered.length > visible.length"
          variant="outline"
          class="self-center"
          @click="visibleCount += PAGE_SIZE"
        >
          Mostrar mais ({{ filtered.length - visible.length }} restantes)
        </Button>
      </section>

      <!-- Barra fixa com o resumo e o botão -->
      <div
        v-if="!mappingIncomplete"
        class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[5] -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur md:bottom-0 md:-mx-8 md:px-8"
      >
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div class="flex-1 text-sm">
            <p class="font-medium">
              {{ plural(totals.count, 'movimentação marcada', 'movimentações marcadas') }}
            </p>
            <p v-if="totalsText" class="text-muted-foreground tabular-nums">{{ totalsText }}</p>
          </div>
          <Button
            :disabled="importing || checkingExisting || totals.count === 0"
            class="w-full sm:w-auto"
            @click="submit"
          >
            {{
              importing
                ? 'Importando…'
                : `Importar ${plural(totals.count, 'movimentação', 'movimentações')}`
            }}
          </Button>
        </div>
        <p v-if="importError" role="alert" class="mt-2 text-sm text-destructive">
          {{ importError }}
        </p>
      </div>
    </template>

    <!-- 3. Pronto -->
    <template v-else-if="step === 'done' && result">
      <div
        class="flex flex-col items-start gap-4 rounded-[1rem] border border-border bg-card p-6"
        role="status"
      >
        <CircleCheck class="size-8 text-primary" aria-hidden="true" />
        <div>
          <p class="text-lg font-semibold">
            {{
              result.imported === 0
                ? 'Nada novo pra importar'
                : `${plural(result.imported, 'movimentação importada', 'movimentações importadas')}`
            }}
          </p>
          <p v-if="result.skipped > 0" class="mt-1 text-sm text-muted-foreground">
            {{ plural(result.skipped, 'linha já estava', 'linhas já estavam') }} no app e
            {{ result.skipped === 1 ? 'foi pulada' : 'foram puladas' }}.
          </p>
          <p v-if="result.imported > 0" class="mt-1 text-sm text-muted-foreground">
            Se algo saiu errado, dá pra desfazer a importação inteira no histórico.
          </p>
        </div>
        <div class="flex flex-col gap-2 sm:flex-row">
          <Button v-if="result.imported > 0" as-child>
            <RouterLink
              :to="{ name: 'movimentacoes', query: result.month ? { mes: result.month } : {} }"
            >
              Ver movimentações
            </RouterLink>
          </Button>
          <Button variant="outline" @click="reset">Importar outro arquivo</Button>
        </div>
      </div>
      <ImportHistory />
    </template>
  </div>
</template>
