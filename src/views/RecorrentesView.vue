<script setup lang="ts">
import { Repeat } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import { Button } from '@/components/ui/button'
import { currentMonth, formatMonth } from '@/lib/dates'
import { formatCurrency } from '@/lib/format'
import { summarizeRecurring, type Recurring } from '@/lib/recurring'
import { listLaunchedInMonth, stopRecurring } from '@/services/recurring'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'
import { useRecurringStore } from '@/stores/recurring'

const household = useHouseholdStore()
const categories = useCategoriesStore()
const recurring = useRecurringStore()

const month = currentMonth()
const monthName = formatMonth(month).split(' ')[0]!.toLowerCase()

/** Recorrente → data em que já apareceu neste mês. */
const launched = ref(new Map<string, string>())
const loading = ref(true)
const error = ref(false)
const confirmingId = ref<string | null>(null)
const stoppingId = ref<string | null>(null)
const stopError = ref('')

const active = computed(() => recurring.items.filter((item) => item.active))
const expenses = computed(() => active.value.filter((item) => item.kind === 'expense'))
const incomes = computed(() => active.value.filter((item) => item.kind === 'income'))
const stopped = computed(() => recurring.items.filter((item) => !item.active))
const summary = computed(() =>
  summarizeRecurring(recurring.items, new Set(launched.value.keys())),
)

async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  loading.value = true
  error.value = false
  try {
    const [, launchedInMonth] = await Promise.all([
      recurring.refresh(),
      listLaunchedInMonth(householdId, month),
      categories.load(),
    ])
    if (recurring.loadError) throw new Error('load')
    launched.value = launchedInMonth
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)

function details(item: Recurring): string {
  const category = categories.nameOf(item.categoryId) ?? 'Sem categoria'
  return `${category} · todo dia ${item.dayOfMonth}`
}

function status(item: Recurring): string {
  const date = launched.value.get(item.id)
  if (!date) return 'Falta lançar'
  const day = Number(date.slice(8, 10))
  return item.kind === 'income' ? `Entrou dia ${day}` : `Lançada dia ${day}`
}

async function stop(item: Recurring) {
  stopError.value = ''
  stoppingId.value = item.id
  try {
    await stopRecurring(item.id)
    confirmingId.value = null
    await recurring.refresh()
  } catch {
    stopError.value = 'Não foi possível parar de repetir. Tente de novo.'
  } finally {
    stoppingId.value = null
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div v-if="error" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar as recorrentes.</p>
      <Button variant="outline" @click="load">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && recurring.items.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>
    <EmptyState
      v-else-if="active.length === 0"
      :icon="Repeat"
      title="Nenhuma despesa recorrente"
      description="Ao lançar ou importar uma movimentação, marque “Repete todo mês”. Aluguel, internet e assinaturas ficam aqui, com o total que sai todo mês."
    >
      <Button as-child>
        <RouterLink :to="{ name: 'movimentacoes' }">Ir para Movimentações</RouterLink>
      </Button>
    </EmptyState>

    <template v-else>
      <div
        class="grid grid-cols-2 rounded-[1rem] border border-border bg-card sm:grid-cols-3"
        :aria-busy="loading || undefined"
      >
        <div
          class="col-span-2 border-b border-border p-5 sm:col-span-1 sm:border-b-0"
        >
          <p class="text-sm text-muted-foreground">Sai todo mês</p>
          <p class="mt-1 text-2xl font-bold tabular-nums sm:text-xl sm:font-semibold">
            {{ formatCurrency(summary.monthly) }}
          </p>
        </div>
        <div class="p-5 sm:border-l sm:border-border">
          <p class="text-sm text-muted-foreground">Já lançado em {{ monthName }}</p>
          <p class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatCurrency(summary.launched) }}
          </p>
        </div>
        <div class="border-l border-border p-5">
          <p class="text-sm text-muted-foreground">Falta em {{ monthName }}</p>
          <p class="mt-1 text-xl font-semibold tabular-nums">
            {{ formatCurrency(summary.pending) }}
          </p>
        </div>
      </div>

      <p v-if="stopError" role="alert" class="text-sm text-destructive">{{ stopError }}</p>

      <section
        v-for="group in [
          { id: 'expenses', title: 'Despesas', items: expenses },
          { id: 'incomes', title: 'Receitas', items: incomes },
        ].filter((g) => g.items.length > 0)"
        :key="group.id"
        :aria-labelledby="`${group.id}-title`"
      >
        <h2 :id="`${group.id}-title`" class="text-sm font-medium text-muted-foreground">
          {{ group.title }}
        </h2>
        <ul
          class="mt-2 divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card"
        >
          <li v-for="item in group.items" :key="item.id" class="flex flex-col gap-3 px-4 py-3">
            <div class="flex items-center gap-3">
              <span
                class="flex size-10 shrink-0 items-center justify-center rounded-full"
                :class="
                  item.kind === 'income'
                    ? 'bg-accent text-accent-foreground'
                    : 'bg-muted text-muted-foreground'
                "
                aria-hidden="true"
              >
                <Repeat class="size-5" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ item.description }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ details(item) }}</p>
                <p
                  class="text-xs"
                  :class="launched.has(item.id) ? 'text-primary' : 'text-muted-foreground'"
                >
                  {{ status(item) }}
                </p>
              </div>
              <div class="flex shrink-0 flex-col items-end gap-1">
                <span
                  class="text-sm font-semibold tabular-nums"
                  :class="{ 'text-primary': item.kind === 'income' }"
                >
                  {{ item.kind === 'income' ? '+' : '−' }}{{ formatCurrency(item.amount) }}
                </span>
                <Button
                  v-if="confirmingId !== item.id"
                  variant="ghost"
                  size="sm"
                  class="-mr-2 text-muted-foreground"
                  :aria-label="`Parar de repetir ${item.description}`"
                  @click="confirmingId = item.id"
                >
                  Parar de repetir
                </Button>
              </div>
            </div>
            <div
              v-if="confirmingId === item.id"
              role="alert"
              class="flex flex-col gap-3 rounded-lg bg-muted p-3 text-sm sm:flex-row sm:items-center"
            >
              <p class="flex-1">
                Parar de repetir “{{ item.description }}”? O que já foi lançado continua nas
                movimentações.
              </p>
              <div class="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="stoppingId === item.id"
                  @click="confirmingId = null"
                >
                  Voltar
                </Button>
                <Button size="sm" :disabled="stoppingId === item.id" @click="stop(item)">
                  {{ stoppingId === item.id ? 'Parando…' : 'Parar' }}
                </Button>
              </div>
            </div>
          </li>
        </ul>
      </section>

      <p class="text-sm text-muted-foreground">
        Valor e dia seguem a última vez que a movimentação foi lançada. Pra incluir outra, marque
        “Repete todo mês” ao lançar ou importar.
      </p>
    </template>

    <details v-if="!loading && !error && stopped.length > 0" class="text-sm">
      <summary class="cursor-pointer text-muted-foreground">
        Pararam de repetir ({{ stopped.length }})
      </summary>
      <ul class="mt-2 flex flex-col gap-1 pl-4 text-muted-foreground">
        <li v-for="item in stopped" :key="item.id">
          {{ item.description }} · {{ formatCurrency(item.amount) }}
        </li>
      </ul>
      <p class="mt-2 text-muted-foreground">
        Pra voltar a repetir, marque “Repete todo mês” na próxima vez que lançar.
      </p>
    </details>
  </div>
</template>
