<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

import { Button } from '@/components/ui/button'
import {
  entryStatus,
  isOverdue,
  sortEntries,
  summarizeBudget,
  type BudgetEntry,
} from '@/lib/budget'
import { currentMonth, formatMonth } from '@/lib/dates'
import { formatCurrency, formatPercent } from '@/lib/format'
import { listBudget } from '@/services/budget'
import { useHouseholdStore } from '@/stores/household'

/** Resumo do orçamento do mês na Visão geral: sobra, quanto já entrou e saiu, próximas contas. */
const props = defineProps<{ month: string }>()

const household = useHouseholdStore()

const entries = ref<BudgetEntry[]>([])
const loading = ref(true)
const error = ref(false)

const monthName = computed(() => formatMonth(props.month).split(' ')[0]!.toLowerCase())
const budgetLink = computed(() => ({
  name: 'orcamento',
  query: props.month === currentMonth() ? {} : { mes: props.month },
}))
const summary = computed(() => summarizeBudget(entries.value))
/** As 3 próximas saídas em aberto (as vencidas aparecem primeiro). */
const upcoming = computed(() =>
  sortEntries(entries.value.filter((entry) => entry.kind === 'expense' && !entry.paid)).slice(0, 3),
)
const openExpenses = computed(
  () => entries.value.filter((entry) => entry.kind === 'expense' && !entry.paid).length,
)

const bars = computed(() => [
  {
    id: 'income',
    label: 'Entradas',
    doneLabel: 'recebido',
    ...summary.value.income,
  },
  {
    id: 'expense',
    label: 'Saídas',
    doneLabel: 'pago',
    ...summary.value.expense,
  },
])

function share(done: number, total: number): number {
  return total > 0 ? Math.min(done / total, 1) : 0
}

let token = 0
async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  const current = ++token
  loading.value = true
  error.value = false
  try {
    const rows = await listBudget(householdId, props.month)
    if (current === token) entries.value = rows
  } catch {
    if (current === token) error.value = true
  } finally {
    if (current === token) loading.value = false
  }
}

watch(() => props.month, load, { immediate: true })

defineExpose({ reload: load })
</script>

<template>
  <section
    aria-labelledby="budget-overview-title"
    class="flex flex-col gap-5 rounded-[1rem] border border-border bg-card p-5"
    :aria-busy="loading || undefined"
    data-testid="budget-overview"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <h2 id="budget-overview-title" class="text-lg font-semibold">Orçamento de {{ monthName }}</h2>
        <p class="text-sm text-muted-foreground">O que vocês planejaram receber e pagar</p>
      </div>
      <Button as-child variant="ghost" class="-mr-3 shrink-0">
        <RouterLink :to="budgetLink">
          Abrir
          <ChevronRight aria-hidden="true" />
        </RouterLink>
      </Button>
    </div>

    <p v-if="error" class="text-sm text-muted-foreground">
      Não foi possível carregar o orçamento.
      <button type="button" class="font-medium text-primary underline" @click="load">
        Tentar de novo
      </button>
    </p>
    <p v-else-if="loading && entries.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>
    <div
      v-else-if="entries.length === 0"
      class="flex flex-col items-start gap-3 rounded-lg bg-muted p-4 text-sm"
    >
      <p>
        Nenhum orçamento em {{ monthName }} ainda. Coloque tudo o que vai entrar e sair no mês pra
        saber quanto sobra.
      </p>
      <Button as-child size="sm">
        <RouterLink :to="budgetLink">Montar o orçamento</RouterLink>
      </Button>
    </div>

    <template v-else>
      <div class="grid gap-5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-8">
        <div>
          <p class="text-sm text-muted-foreground">
            {{ summary.balance >= 0 ? 'Sobra no fim do mês' : 'Falta pra fechar o mês' }}
          </p>
          <p class="mt-1 text-2xl font-bold tabular-nums" data-testid="budget-overview-balance">
            {{ formatCurrency(Math.abs(summary.balance)) }}
          </p>
          <p
            v-if="summary.plannedBalance !== summary.balance"
            class="mt-1 text-xs text-muted-foreground"
          >
            Planejado: {{ formatCurrency(summary.plannedBalance) }}
          </p>
        </div>

        <ul class="flex flex-col gap-4">
          <li v-for="bar in bars" :key="bar.id">
            <div class="flex items-baseline justify-between gap-3 text-sm">
              <span>{{ bar.label }}</span>
              <span class="shrink-0 tabular-nums">
                <span class="font-medium">{{ formatCurrency(bar.done) }}</span>
                <span class="text-muted-foreground"> de {{ formatCurrency(bar.total) }}</span>
              </span>
            </div>
            <div
              class="mt-2 h-2 rounded-full bg-muted"
              role="meter"
              :aria-label="`${bar.label}: ${bar.doneLabel}`"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="Math.round(share(bar.done, bar.total) * 100)"
              :aria-valuetext="`${formatPercent(share(bar.done, bar.total))} ${bar.doneLabel}`"
            >
              <div
                class="h-2 rounded-full bg-primary transition-[width]"
                :style="{ width: `${share(bar.done, bar.total) * 100}%` }"
              />
            </div>
            <p class="mt-1 text-xs text-muted-foreground tabular-nums">
              {{ formatPercent(share(bar.done, bar.total)) }} {{ bar.doneLabel }}
              <template v-if="bar.open > 0">· falta {{ formatCurrency(bar.open) }}</template>
            </p>
          </li>
        </ul>
      </div>

      <div v-if="upcoming.length > 0" class="flex flex-col gap-2">
        <h3 class="text-sm font-medium text-muted-foreground">Próximas contas</h3>
        <ul class="divide-y divide-border rounded-lg border border-border">
          <li
            v-for="entry in upcoming"
            :key="entry.id"
            class="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span class="flex min-w-0 flex-col">
              <span class="truncate text-sm font-medium">{{ entry.description }}</span>
              <span
                class="truncate text-xs"
                :class="isOverdue(entry) ? 'font-medium text-foreground' : 'text-muted-foreground'"
              >
                {{ entryStatus(entry) }}
              </span>
            </span>
            <span class="shrink-0 text-sm font-medium tabular-nums">
              {{ formatCurrency(entry.amount) }}
            </span>
          </li>
        </ul>
        <RouterLink
          v-if="openExpenses > upcoming.length"
          :to="budgetLink"
          class="text-sm font-medium text-primary hover:underline"
        >
          Ver as {{ openExpenses }} contas em aberto
        </RouterLink>
      </div>
      <p v-else-if="summary.expense.total > 0" class="text-sm text-muted-foreground">
        Todas as saídas de {{ monthName }} estão pagas.
      </p>
    </template>
  </section>
</template>
