<script setup lang="ts">
import { ArrowLeftRight, ListFilter, Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import MonthSummary from '@/components/transactions/MonthSummary.vue'
import MonthSwitcher from '@/components/transactions/MonthSwitcher.vue'
import TransactionFilters from '@/components/transactions/TransactionFilters.vue'
import TransactionFormDialog from '@/components/transactions/TransactionFormDialog.vue'
import TransactionList from '@/components/transactions/TransactionList.vue'
import { Button } from '@/components/ui/button'
import { useMonthTransactions } from '@/composables/useMonthTransactions'
import { currentMonth, formatMonth, isMonth, todayISO } from '@/lib/dates'
import {
  applyFilters,
  countActiveFilters,
  emptyFilters,
  filtersFromQuery,
  filtersToQuery,
  type TransactionFilters as Filters,
} from '@/lib/transactionFilters'
import { groupByDay, monthTotals, type Transaction } from '@/lib/transactions'

const route = useRoute()
const router = useRouter()

// O mês fica na URL (?mes=2026-11) pra sobreviver a recarregar a página e ao "voltar".
const month = computed({
  get: () => (isMonth(route.query.mes) ? route.query.mes : currentMonth()),
  set: (value: string) => {
    void router.replace({
      query: { ...route.query, mes: value === currentMonth() ? undefined : value },
    })
  },
})

// Os filtros também ficam na URL e continuam valendo ao trocar de mês.
const filters = computed({
  get: () => filtersFromQuery(route.query),
  set: (value: Filters) => {
    void router.replace({ query: { ...route.query, ...filtersToQuery(value) } })
  },
})

const { items, loading, error, reload } = useMonthTransactions(month)

const filtered = computed(() => countActiveFilters(filters.value) > 0)
const visible = computed(() => applyFilters(items.value, filters.value))
const totals = computed(() => monthTotals(visible.value))
const groups = computed(() => groupByDay(visible.value))

const filterStatus = computed(() => {
  if (!filtered.value || loading.value || error.value) return ''
  const noun = items.value.length === 1 ? 'movimentação' : 'movimentações'
  return `Mostrando ${visible.value.length} de ${items.value.length} ${noun} do mês. Os totais somam só as filtradas.`
})

function clearFilters() {
  filters.value = emptyFilters()
}

const dialogOpen = ref(false)
const selected = ref<Transaction | null>(null)
// Mês atual: hoje. Outro mês: dia 1º dele, pra lançar algo que ficou pra trás.
const defaultDate = computed(() =>
  month.value === currentMonth() ? todayISO() : `${month.value}-01`,
)

function openNew() {
  selected.value = null
  dialogOpen.value = true
}

function openEdit(transaction: Transaction) {
  selected.value = transaction
  dialogOpen.value = true
}

function handleSaved(date: string) {
  const savedMonth = date.slice(0, 7)
  // Se a data caiu em outro mês, mostra esse mês pra pessoa ver o que lançou.
  if (savedMonth !== month.value) month.value = savedMonth
  else void reload()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <MonthSwitcher v-model="month" class="-ml-3" />
      <div class="flex flex-wrap items-center gap-3">
        <TransactionFilters v-model="filters" :items="items" />
        <Button @click="openNew">
          <Plus aria-hidden="true" />
          Nova movimentação
        </Button>
      </div>
    </div>

    <!-- Sempre na página, pra o leitor de tela anunciar quando o filtro muda. -->
    <p class="sr-only" aria-live="polite">{{ filterStatus }}</p>
    <div
      v-if="filterStatus"
      class="-mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
      data-testid="filter-status"
    >
      <p class="text-muted-foreground">{{ filterStatus }}</p>
      <Button variant="link" class="h-auto px-0" @click="clearFilters">Limpar filtros</Button>
    </div>

    <MonthSummary :totals="totals" :loading="loading" />

    <div v-if="error" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar as movimentações.</p>
      <Button variant="outline" @click="reload">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && items.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>
    <EmptyState
      v-else-if="items.length === 0"
      :icon="ArrowLeftRight"
      :title="`Nenhuma movimentação em ${formatMonth(month).toLowerCase()}`"
      description="Lance as despesas e receitas da casa pra acompanhar o mês."
    >
      <Button @click="openNew">
        <Plus aria-hidden="true" />
        Lançar movimentação
      </Button>
    </EmptyState>
    <EmptyState
      v-else-if="visible.length === 0"
      :icon="ListFilter"
      title="Nenhuma movimentação com esses filtros"
      :description="`Nada em ${formatMonth(month).toLowerCase()} bate com o que está marcado. Troque as opções ou limpe os filtros pra ver o mês inteiro.`"
    >
      <Button variant="outline" @click="clearFilters">Limpar filtros</Button>
    </EmptyState>
    <TransactionList v-else :groups="groups" @select="openEdit" />

    <TransactionFormDialog
      v-model:open="dialogOpen"
      :transaction="selected"
      :default-date="defaultDate"
      @saved="handleSaved"
      @deleted="reload"
    />
  </div>
</template>
