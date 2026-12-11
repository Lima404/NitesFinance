<script setup lang="ts">
import { ChevronRight, Plus, ShoppingCart } from '@lucide/vue'
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import { Button } from '@/components/ui/button'
import { formatTimestampDate } from '@/lib/format'
import type { ShoppingList } from '@/lib/shopping'
import { listShoppingLists } from '@/services/shopping'
import { useHouseholdStore } from '@/stores/household'

import NewListDialog from './NewListDialog.vue'

const emit = defineEmits<{ open: [id: string] }>()

const household = useHouseholdStore()

const lists = ref<ShoppingList[]>([])
const loading = ref(true)
const error = ref(false)
const creating = ref(false)

async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  loading.value = true
  error.value = false
  try {
    lists.value = await listShoppingLists(householdId)
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)

function progress(list: ShoppingList): string {
  if (list.total === 0) return 'Sem itens ainda'
  if (list.checked === list.total) return `Tudo no carrinho (${list.total})`
  return `${list.checked} de ${list.total} no carrinho`
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div v-if="error" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar as listas.</p>
      <Button variant="outline" @click="load">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && lists.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>
    <EmptyState
      v-else-if="lists.length === 0"
      :icon="ShoppingCart"
      title="Nenhuma lista de compras"
      description="Monte a lista da feira com o que falta em casa. No mercado, marque cada item ao colocar no carrinho."
    >
      <Button @click="creating = true">
        <Plus class="size-4" aria-hidden="true" />
        Nova lista
      </Button>
    </EmptyState>

    <template v-else>
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm text-muted-foreground">
          {{ lists.length }} {{ lists.length === 1 ? 'lista' : 'listas' }}
        </p>
        <Button @click="creating = true">
          <Plus class="size-4" aria-hidden="true" />
          Nova lista
        </Button>
      </div>
      <ul class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card">
        <li v-for="list in lists" :key="list.id">
          <RouterLink
            :to="{ name: 'feira', query: { lista: list.id } }"
            class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-full"
              :class="
                list.total > 0 && list.checked === list.total
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-muted text-muted-foreground'
              "
              aria-hidden="true"
            >
              <ShoppingCart class="size-5" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ list.name }}</span>
              <span class="block truncate text-xs text-muted-foreground">
                {{ progress(list) }} · criada em {{ formatTimestampDate(list.createdAt) }}
              </span>
            </span>
            <ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </RouterLink>
        </li>
      </ul>
    </template>

    <NewListDialog v-model:open="creating" :lists="lists" @created="(id) => emit('open', id)" />
  </div>
</template>
