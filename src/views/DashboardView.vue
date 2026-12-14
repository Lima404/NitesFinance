<script setup lang="ts">
import { ChartColumn, Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import BudgetOverviewCard from '@/components/overview/BudgetOverviewCard.vue'
import CategoryBreakdown from '@/components/overview/CategoryBreakdown.vue'
import EvolutionCard from '@/components/overview/EvolutionCard.vue'
import MonthSummary from '@/components/transactions/MonthSummary.vue'
import MonthSwitcher from '@/components/transactions/MonthSwitcher.vue'
import TransactionFormDialog from '@/components/transactions/TransactionFormDialog.vue'
import TransactionList from '@/components/transactions/TransactionList.vue'
import { Button } from '@/components/ui/button'
import { useMonthTransactions } from '@/composables/useMonthTransactions'
import { useOverview } from '@/composables/useOverview'
import { currentMonth, formatMonth, isMonth, todayISO } from '@/lib/dates'
import { groupByDay, type Transaction } from '@/lib/transactions'

const route = useRoute()
const router = useRouter()

// O mês fica na URL (?mes=2026-11), como em Movimentações.
const month = computed({
  get: () => (isMonth(route.query.mes) ? route.query.mes : currentMonth()),
  set: (value: string) => {
    void router.replace({
      query: { ...route.query, mes: value === currentMonth() ? undefined : value },
    })
  },
})

const { items, loading, error, totals, reload } = useMonthTransactions(month)
const overview = useOverview(month)
const recentGroups = computed(() => groupByDay(items.value.slice(0, 5)))
const hasHistory = computed(() =>
  overview.points.value.some((point) => point.income > 0 || point.expense > 0),
)

const dialogOpen = ref(false)
const selected = ref<Transaction | null>(null)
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

function reloadAll() {
  void reload()
  void overview.reload()
}

function handleSaved(date: string) {
  const savedMonth = date.slice(0, 7)
  if (savedMonth !== month.value) month.value = savedMonth
  else reloadAll()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <MonthSwitcher v-model="month" class="-ml-3" />
      <Button @click="openNew">
        <Plus aria-hidden="true" />
        Nova movimentação
      </Button>
    </div>

    <BudgetOverviewCard :month="month" />

    <h2 class="-mb-3 text-lg font-semibold">Movimentações de {{ formatMonth(month).split(' ')[0]!.toLowerCase() }}</h2>

    <div v-if="error" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar o resumo do mês.</p>
      <Button variant="outline" @click="reloadAll">Tentar de novo</Button>
    </div>
    <template v-else>
      <EmptyState
        v-if="!loading && items.length === 0"
        :icon="ChartColumn"
        :title="`Nenhuma movimentação em ${formatMonth(month).toLowerCase()}`"
        description="Lance as despesas e receitas da casa ou importe o extrato do banco pra ver aqui o resumo do mês."
      >
        <Button @click="openNew">
          <Plus aria-hidden="true" />
          Lançar movimentação
        </Button>
        <Button as-child variant="outline">
          <RouterLink :to="{ name: 'importar' }">Importar extrato</RouterLink>
        </Button>
      </EmptyState>
      <MonthSummary v-else :totals="totals" :loading="loading" />

      <p v-if="overview.error.value" class="text-sm text-muted-foreground">
        Não foi possível carregar os gráficos.
        <button type="button" class="font-medium text-primary underline" @click="overview.reload">
          Tentar de novo
        </button>
      </p>
      <div v-else-if="hasHistory" class="grid gap-6 lg:grid-cols-2">
        <EvolutionCard :points="overview.points.value" :month="month" />
        <CategoryBreakdown :rows="overview.categories.value" />
      </div>

      <section v-if="items.length > 0" aria-labelledby="recent-title" class="flex flex-col gap-3">
        <div class="flex items-center justify-between gap-3">
          <h2 id="recent-title" class="text-lg font-semibold">Últimas movimentações</h2>
          <Button as-child variant="ghost" class="-mr-3">
            <RouterLink
              :to="{
                name: 'movimentacoes',
                query: month === currentMonth() ? {} : { mes: month },
              }"
            >
              Ver todas
            </RouterLink>
          </Button>
        </div>
        <TransactionList :groups="recentGroups" @select="openEdit" />
      </section>
    </template>

    <TransactionFormDialog
      v-model:open="dialogOpen"
      :transaction="selected"
      :default-date="defaultDate"
      @saved="handleSaved"
      @deleted="reloadAll"
    />
  </div>
</template>
