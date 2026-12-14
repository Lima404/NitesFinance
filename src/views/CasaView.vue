<script setup lang="ts">
import { ExternalLink, Pencil, Plus, ShoppingBag, Wrench } from '@lucide/vue'
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import EmptyState from '@/components/EmptyState.vue'
import HomeItemDialog from '@/components/home/HomeItemDialog.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  linkHost,
  PRIORITIES,
  PRIORITY_LABELS,
  purchaseTotal,
  sortHomeItems,
  summarizePurchases,
  validateHomeDraft,
  type HomeItem,
  type HomeKind,
} from '@/lib/home'
import { formatCurrency } from '@/lib/format'
import { addHomeItem, listHomeItems, setHomeItemDone } from '@/services/home'
import { useHouseholdStore } from '@/stores/household'

const route = useRoute()
const router = useRouter()
const household = useHouseholdStore()

// A aba fica na URL (?aba=comprar), pra voltar nela ao recarregar.
const tab = computed<HomeKind>({
  get: () => (route.query.aba === 'comprar' ? 'purchase' : 'task'),
  set: (value) => {
    void router.replace({ query: { ...route.query, aba: value === 'purchase' ? 'comprar' : undefined } })
  },
})

const items = ref<HomeItem[]>([])
const loading = ref(true)
const loadError = ref(false)
const actionError = ref('')

const tasks = computed(() => sortHomeItems(items.value.filter((i) => i.kind === 'task')))
const purchases = computed(() => sortHomeItems(items.value.filter((i) => i.kind === 'purchase')))
const summary = computed(() => summarizePurchases(items.value))

const current = computed(() => (tab.value === 'task' ? tasks.value : purchases.value))
const pending = computed(() => current.value.filter((i) => !i.done))
const done = computed(() => current.value.filter((i) => i.done))

const tabs = computed(() => [
  { kind: 'task' as const, label: 'Tarefas', count: tasks.value.filter((i) => !i.done).length },
  { kind: 'purchase' as const, label: 'Comprar', count: summary.value.openCount },
])

async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  loading.value = true
  loadError.value = false
  try {
    items.value = await listHomeItems(householdId)
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}
void load()

// ---------------------------------------------------------------------------
// Tarefa rápida (só o nome)
// ---------------------------------------------------------------------------

const quickTitle = ref('')
const quickError = ref('')
const quickSaving = ref(false)

async function addQuickTask() {
  const householdId = household.current?.id
  if (!householdId || quickSaving.value) return
  const result = validateHomeDraft({
    kind: 'task',
    title: quickTitle.value,
    price: '',
    quantity: '',
    url: '',
    priority: '',
  })
  quickError.value = result.errors.title
  if (!result.value) return
  quickSaving.value = true
  try {
    items.value.push(await addHomeItem(householdId, result.value))
    quickTitle.value = ''
  } catch {
    quickError.value = 'Não foi possível adicionar. Tente de novo.'
  } finally {
    quickSaving.value = false
  }
}

// ---------------------------------------------------------------------------
// Marcar como feita / comprada
// ---------------------------------------------------------------------------

const toggling = reactive(new Set<string>())

async function toggle(item: HomeItem) {
  if (toggling.has(item.id)) return
  const before = { done: item.done, doneAt: item.doneAt }
  const next = !item.done
  Object.assign(item, { done: next, doneAt: next ? new Date().toISOString() : null })
  actionError.value = ''
  toggling.add(item.id)
  try {
    Object.assign(item, await setHomeItemDone(item.id, next))
  } catch (err) {
    Object.assign(item, before)
    actionError.value =
      err instanceof Error && err.message === 'not_found'
        ? `${item.title} não está mais na lista.`
        : `Não foi possível marcar ${item.title}. Confira a conexão e tente de novo.`
  } finally {
    toggling.delete(item.id)
  }
}

// ---------------------------------------------------------------------------
// Adicionar e editar
// ---------------------------------------------------------------------------

const dialogOpen = ref(false)
const editing = ref<HomeItem | null>(null)

function openNew() {
  editing.value = null
  dialogOpen.value = true
}

function openEdit(item: HomeItem) {
  editing.value = item
  dialogOpen.value = true
}

function onSaved(saved: HomeItem) {
  const index = items.value.findIndex((item) => item.id === saved.id)
  if (index === -1) items.value.push(saved)
  else items.value[index] = saved
}

function onDeleted(id: string) {
  items.value = items.value.filter((item) => item.id !== id)
}

function purchaseDetails(item: HomeItem): string {
  const parts = [PRIORITY_LABELS[item.priority ?? 'low']]
  if (item.quantity && item.quantity > 1) {
    parts.push(`${item.quantity} × ${formatCurrency(item.price ?? 0)}`)
  }
  if (item.url) parts.push(linkHost(item.url))
  return parts.join(' · ')
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div role="tablist" aria-label="Casa" class="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:w-80">
      <button
        v-for="option in tabs"
        :id="`tab-${option.kind}`"
        :key="option.kind"
        type="button"
        role="tab"
        :aria-selected="tab === option.kind"
        aria-controls="home-panel"
        class="h-10 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        :class="
          tab === option.kind
            ? 'bg-card text-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground'
        "
        @click="tab = option.kind"
      >
        {{ option.label }}<template v-if="option.count > 0"> ({{ option.count }})</template>
      </button>
    </div>

    <div id="home-panel" role="tabpanel" :aria-labelledby="`tab-${tab}`" class="flex flex-col gap-6">
      <div v-if="loadError" role="alert" class="flex flex-col items-start gap-3 text-sm">
        <p class="text-destructive">Não foi possível carregar a lista.</p>
        <Button variant="outline" @click="load">Tentar de novo</Button>
      </div>
      <p v-else-if="loading" class="text-sm text-muted-foreground">Carregando…</p>

      <template v-else>
        <!-- Tarefas: adicionar rápido, só com o nome -->
        <form
          v-if="tab === 'task'"
          class="flex flex-col gap-2"
          novalidate
          @submit.prevent="addQuickTask"
        >
          <label for="quick-task" class="sr-only">Nova tarefa</label>
          <div class="flex gap-2">
            <Input
              id="quick-task"
              v-model="quickTitle"
              maxlength="120"
              autocomplete="off"
              placeholder="Ex: Trocar a tomada"
              class="min-w-0 flex-1"
              :aria-invalid="quickError ? true : undefined"
              :aria-describedby="quickError ? 'quick-task-error' : undefined"
              @input="quickError = ''"
            />
            <Button type="submit" :disabled="quickSaving">
              <Plus class="size-4" aria-hidden="true" />
              Adicionar
            </Button>
          </div>
          <p v-if="quickError" id="quick-task-error" class="text-sm text-destructive">
            {{ quickError }}
          </p>
        </form>

        <!-- Compras: quanto falta gastar -->
        <template v-else-if="purchases.length > 0">
          <div class="rounded-[1rem] border border-border bg-card p-5" data-testid="home-summary">
            <p class="text-sm text-muted-foreground">Falta comprar</p>
            <p class="mt-1 text-2xl font-bold tabular-nums" data-testid="home-open-total">
              {{ formatCurrency(summary.open) }}
            </p>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ summary.openCount }} {{ summary.openCount === 1 ? 'item' : 'itens' }}
              <template v-if="summary.bought > 0">
                · {{ formatCurrency(summary.bought) }} já comprado
              </template>
            </p>
            <dl
              v-if="summary.openCount > 0"
              class="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4"
            >
              <div v-for="priority in PRIORITIES" :key="priority">
                <dt class="text-xs text-muted-foreground">Prioridade {{ PRIORITY_LABELS[priority].toLowerCase() }}</dt>
                <dd class="mt-0.5 text-sm font-medium tabular-nums">
                  {{ formatCurrency(summary.byPriority[priority]) }}
                </dd>
              </div>
            </dl>
          </div>
          <div>
            <Button @click="openNew">
              <Plus class="size-4" aria-hidden="true" />
              Adicionar compra
            </Button>
          </div>
        </template>

        <p v-if="actionError" role="alert" class="text-sm text-destructive">{{ actionError }}</p>

        <EmptyState
          v-if="current.length === 0"
          :icon="tab === 'task' ? Wrench : ShoppingBag"
          :title="tab === 'task' ? 'Nenhuma tarefa ainda' : 'Nada pra comprar ainda'"
          :description="
            tab === 'task'
              ? 'Coloque aqui os consertos e manutenções da casa, como trocar uma tomada ou a resistência do chuveiro.'
              : 'Coloque aqui o que falta pra casa, como gela-água, fruteira ou varal, com o valor e a prioridade.'
          "
        >
          <Button v-if="tab === 'purchase'" @click="openNew">
            <Plus class="size-4" aria-hidden="true" />
            Adicionar compra
          </Button>
        </EmptyState>

        <section
          v-for="group in [
            { key: 'pending', title: tab === 'task' ? 'Para fazer' : 'Para comprar', list: pending },
            { key: 'done', title: tab === 'task' ? 'Feitas' : 'Comprados', list: done },
          ]"
          v-show="group.list.length > 0"
          :key="group.key"
          :aria-labelledby="`home-${group.key}-title`"
          class="flex flex-col gap-2"
        >
          <h2 :id="`home-${group.key}-title`" class="text-sm font-medium text-muted-foreground">
            {{ group.title }} ({{ group.list.length }})
          </h2>
          <ul class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card">
            <li v-for="item in group.list" :key="item.id" class="flex items-center gap-1 pr-2">
              <label class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2">
                <input
                  type="checkbox"
                  class="size-5 shrink-0 accent-primary"
                  :checked="item.done"
                  :disabled="toggling.has(item.id)"
                  :aria-label="`${item.title}: ${item.kind === 'task' ? 'feita' : 'comprado'}`"
                  @change="toggle(item)"
                />
                <span class="flex min-w-0 flex-1 flex-col">
                  <span
                    class="text-sm font-medium break-words"
                    :class="item.done ? 'text-muted-foreground line-through' : ''"
                  >
                    {{ item.title }}
                  </span>
                  <span
                    v-if="item.kind === 'purchase'"
                    class="text-xs break-words"
                    :class="
                      item.priority === 'high' && !item.done
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground'
                    "
                  >
                    {{ purchaseDetails(item) }}
                  </span>
                </span>
                <span
                  v-if="item.kind === 'purchase'"
                  class="shrink-0 text-sm font-medium tabular-nums"
                  :class="item.done ? 'text-muted-foreground' : ''"
                >
                  {{ formatCurrency(purchaseTotal(item)) }}
                </span>
              </label>
              <a
                v-if="item.url"
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                class="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                :aria-label="`Abrir o link de ${item.title} (${linkHost(item.url)})`"
              >
                <ExternalLink class="size-4" aria-hidden="true" />
              </a>
              <Button
                variant="ghost"
                size="icon"
                class="shrink-0 text-muted-foreground"
                :aria-label="`Editar ${item.title}`"
                @click="openEdit(item)"
              >
                <Pencil class="size-4" aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </section>
      </template>
    </div>

    <HomeItemDialog
      v-model:open="dialogOpen"
      :item="editing"
      :kind="tab"
      @saved="onSaved"
      @deleted="onDeleted"
    />
  </div>
</template>
