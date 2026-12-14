<script setup lang="ts">
import { Pencil, Plus, Wallet } from '@lucide/vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import BudgetEntryDialog from '@/components/budget/BudgetEntryDialog.vue'
import EmptyState from '@/components/EmptyState.vue'
import MonthSwitcher from '@/components/transactions/MonthSwitcher.vue'
import { Button } from '@/components/ui/button'
import {
  entryStatus,
  entryValue,
  isOverdue,
  sortEntries,
  summarizeBudget,
  type BudgetEntry,
  type BudgetKind,
} from '@/lib/budget'
import { currentMonth, formatMonth, isMonth } from '@/lib/dates'
import { formatCurrency } from '@/lib/format'
import {
  fillBudgetMonth,
  findPreviousBudgetMonth,
  listBudget,
  setBudgetPaid,
} from '@/services/budget'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'
import { useRecurringStore } from '@/stores/recurring'

const route = useRoute()
const router = useRouter()
const household = useHouseholdStore()
const categories = useCategoriesStore()
const recurring = useRecurringStore()

// O mês fica na URL (?mes=2026-11), como em Movimentações.
const month = computed({
  get: () => (isMonth(route.query.mes) ? route.query.mes : currentMonth()),
  set: (value: string) => {
    void router.replace({ query: { ...route.query, mes: value === currentMonth() ? undefined : value } })
  },
})
const monthName = computed(() => formatMonth(month.value).split(' ')[0]!.toLowerCase())

const entries = ref<BudgetEntry[]>([])
const loading = ref(true)
const loadError = ref(false)
const actionError = ref('')
/** Último mês com orçamento antes deste (pra copiar). */
const previousMonth = ref<string | null>(null)

const summary = computed(() => summarizeBudget(entries.value))
const incomes = computed(() => sortEntries(entries.value.filter((e) => e.kind === 'income')))
const expenses = computed(() => sortEntries(entries.value.filter((e) => e.kind === 'expense')))
const activeRecurring = computed(() => recurring.items.filter((item) => item.active).length)

let loadToken = 0
async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  const token = ++loadToken
  loading.value = true
  loadError.value = false
  actionError.value = ''
  try {
    const [rows, previous] = await Promise.all([
      listBudget(householdId, month.value),
      findPreviousBudgetMonth(householdId, month.value),
      categories.load(),
      recurring.load(),
    ])
    if (token !== loadToken) return
    entries.value = rows
    previousMonth.value = previous
  } catch {
    if (token === loadToken) loadError.value = true
  } finally {
    if (token === loadToken) loading.value = false
  }
}

watch(month, load, { immediate: true })

// ---------------------------------------------------------------------------
// Começar o mês
// ---------------------------------------------------------------------------

const filling = ref<'' | 'copy' | 'recurring'>('')

async function fill(source: 'copy' | 'recurring') {
  const householdId = household.current?.id
  if (!householdId || filling.value) return
  filling.value = source
  actionError.value = ''
  try {
    const count = await fillBudgetMonth(
      householdId,
      month.value,
      source === 'copy' ? previousMonth.value : null,
    )
    if (count === 0) {
      actionError.value =
        source === 'copy'
          ? 'Não havia linhas pra copiar.'
          : 'Nenhuma recorrente ativa neste mês. Adicione as linhas à mão.'
    }
    entries.value = await listBudget(householdId, month.value)
  } catch {
    actionError.value = 'Não foi possível montar o orçamento. Tente de novo.'
  } finally {
    filling.value = ''
  }
}

// ---------------------------------------------------------------------------
// Marcar como pago / recebido
// ---------------------------------------------------------------------------

const toggling = reactive(new Set<string>())

async function toggle(entry: BudgetEntry) {
  if (toggling.has(entry.id)) return
  const before = { paid: entry.paid, paidAt: entry.paidAt, paidAmount: entry.paidAmount }
  const paid = !entry.paid
  Object.assign(entry, { paid, paidAt: paid ? new Date().toISOString() : null, paidAmount: null })
  actionError.value = ''
  toggling.add(entry.id)
  try {
    Object.assign(entry, await setBudgetPaid(entry.id, paid))
  } catch (err) {
    Object.assign(entry, before)
    actionError.value =
      err instanceof Error && err.message === 'not_found'
        ? `${entry.description} não está mais no orçamento.`
        : `Não foi possível marcar ${entry.description}. Confira a conexão e tente de novo.`
  } finally {
    toggling.delete(entry.id)
  }
}

// ---------------------------------------------------------------------------
// Adicionar e editar
// ---------------------------------------------------------------------------

const dialogOpen = ref(false)
const editing = ref<BudgetEntry | null>(null)
const newKind = ref<BudgetKind>('expense')

function openNew(kind: BudgetKind) {
  editing.value = null
  newKind.value = kind
  dialogOpen.value = true
}

function openEdit(entry: BudgetEntry) {
  editing.value = entry
  dialogOpen.value = true
}

function onSaved(saved: BudgetEntry) {
  const index = entries.value.findIndex((entry) => entry.id === saved.id)
  if (index === -1) entries.value.push(saved)
  else entries.value[index] = saved
}

function onDeleted(id: string) {
  entries.value = entries.value.filter((entry) => entry.id !== id)
}

function details(entry: BudgetEntry): string {
  const category = categories.nameOf(entry.categoryId)
  const status = entryStatus(entry)
  return category ? `${category} · ${status}` : status
}

const sections = computed(() => [
  {
    kind: 'income' as const,
    title: 'Entradas',
    add: 'Adicionar entrada',
    items: incomes.value,
    totals: summary.value.income,
    doneLabel: 'recebido',
  },
  {
    kind: 'expense' as const,
    title: 'Saídas',
    add: 'Adicionar saída',
    items: expenses.value,
    totals: summary.value.expense,
    doneLabel: 'pago',
  },
])
</script>

<template>
  <div class="flex flex-col gap-6">
    <MonthSwitcher v-model="month" />

    <div v-if="loadError" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar o orçamento.</p>
      <Button variant="outline" @click="load">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && entries.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>

    <template v-else-if="entries.length === 0">
      <EmptyState
        :icon="Wallet"
        :title="`Orçamento de ${monthName} vazio`"
        description="Coloque tudo o que vocês vão receber e pagar no mês: salários, aluguel, contas, cartão, mercado. A sobra do mês sai daqui, sem depender do extrato."
      >
        <Button v-if="previousMonth" :disabled="filling !== ''" @click="fill('copy')">
          {{
            filling === 'copy'
              ? 'Copiando…'
              : `Copiar de ${formatMonth(previousMonth).split(' ')[0]!.toLowerCase()}`
          }}
        </Button>
        <Button
          v-if="activeRecurring > 0"
          :variant="previousMonth ? 'outline' : 'default'"
          :disabled="filling !== ''"
          @click="fill('recurring')"
        >
          {{ filling === 'recurring' ? 'Montando…' : `Começar com as recorrentes (${activeRecurring})` }}
        </Button>
        <Button
          :variant="previousMonth || activeRecurring > 0 ? 'outline' : 'default'"
          :disabled="filling !== ''"
          @click="openNew('income')"
        >
          <Plus class="size-4" aria-hidden="true" />
          Adicionar à mão
        </Button>
      </EmptyState>
      <p v-if="actionError" role="alert" class="text-sm text-destructive">{{ actionError }}</p>
    </template>

    <template v-else>
      <!-- Resumo do mês -->
      <div
        class="grid grid-cols-2 rounded-[1rem] border border-border bg-card sm:grid-cols-3"
        :aria-busy="loading || undefined"
        data-testid="budget-summary"
      >
        <div class="col-span-2 border-b border-border p-5 sm:order-last sm:col-span-1 sm:border-b-0 sm:border-l">
          <p class="text-sm text-muted-foreground">
            {{ summary.balance >= 0 ? 'Sobra no fim do mês' : 'Falta pra fechar o mês' }}
          </p>
          <p
            class="mt-1 text-2xl font-bold tabular-nums sm:text-xl sm:font-semibold"
            data-testid="budget-balance"
          >
            {{ formatCurrency(Math.abs(summary.balance)) }}
          </p>
          <p
            v-if="summary.plannedBalance !== summary.balance"
            class="mt-1 text-xs text-muted-foreground"
          >
            Planejado: {{ formatCurrency(summary.plannedBalance) }}
          </p>
        </div>
        <div
          v-for="section in sections"
          :key="section.kind"
          class="p-5"
          :class="section.kind === 'expense' ? 'border-l border-border' : ''"
        >
          <p class="text-sm text-muted-foreground">
            {{ section.kind === 'income' ? 'Entra' : 'Sai' }} em {{ monthName }}
          </p>
          <p class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatCurrency(section.totals.total) }}
          </p>
          <p class="mt-1 text-xs text-muted-foreground tabular-nums">
            {{ formatCurrency(section.totals.done) }} {{ section.doneLabel }}
            <template v-if="section.totals.open > 0">
              · falta {{ formatCurrency(section.totals.open) }}
            </template>
          </p>
        </div>
      </div>

      <p v-if="actionError" role="alert" class="text-sm text-destructive">{{ actionError }}</p>

      <section
        v-for="section in sections"
        :key="section.kind"
        :aria-labelledby="`${section.kind}-title`"
        class="flex flex-col gap-2"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 :id="`${section.kind}-title`" class="text-sm font-medium text-muted-foreground">
            {{ section.title }} ({{ section.items.length }})
          </h2>
          <Button variant="ghost" size="sm" @click="openNew(section.kind)">
            <Plus class="size-4" aria-hidden="true" />
            {{ section.add }}
          </Button>
        </div>
        <p
          v-if="section.items.length === 0"
          class="rounded-[1rem] border border-dashed border-input bg-card px-4 py-5 text-center text-sm text-muted-foreground"
        >
          {{
            section.kind === 'income'
              ? 'Nenhuma entrada ainda. Salários e outros ganhos do mês entram aqui.'
              : 'Nenhuma saída ainda. Aluguel, contas, cartão e mercado entram aqui.'
          }}
        </p>
        <ul
          v-else
          class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card"
        >
          <li v-for="entry in section.items" :key="entry.id" class="flex items-center gap-1 pr-2">
            <label class="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                :checked="entry.paid"
                :disabled="toggling.has(entry.id)"
                :aria-label="`${entry.description}: ${section.kind === 'income' ? 'recebido' : 'pago'}`"
                @change="toggle(entry)"
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span
                  class="truncate text-sm font-medium"
                  :class="entry.paid ? 'text-muted-foreground' : ''"
                >
                  {{ entry.description }}
                </span>
                <span
                  class="truncate text-xs"
                  :class="isOverdue(entry) ? 'font-medium text-foreground' : 'text-muted-foreground'"
                >
                  {{ details(entry) }}
                </span>
              </span>
              <span class="flex shrink-0 flex-col items-end">
                <span
                  class="text-sm font-medium tabular-nums"
                  :class="entry.paid ? 'text-muted-foreground' : ''"
                >
                  {{ formatCurrency(entryValue(entry)) }}
                </span>
                <span
                  v-if="entry.paid && entry.paidAmount !== null"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  previsto {{ formatCurrency(entry.amount) }}
                </span>
              </span>
            </label>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0 text-muted-foreground"
              :aria-label="`Editar ${entry.description}`"
              @click="openEdit(entry)"
            >
              <Pencil class="size-4" aria-hidden="true" />
            </Button>
          </li>
        </ul>
      </section>

      <p class="text-sm text-muted-foreground">
        Marque cada linha quando o dinheiro entrar ou sair. Se o valor for diferente do previsto,
        edite a linha e informe o valor certo.
      </p>
    </template>

    <BudgetEntryDialog
      v-model:open="dialogOpen"
      :entry="editing"
      :kind="newKind"
      :month="month"
      @saved="onSaved"
      @deleted="onDeleted"
    />
  </div>
</template>
