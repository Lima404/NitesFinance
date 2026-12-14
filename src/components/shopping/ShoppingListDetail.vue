<script setup lang="ts">
import { ArrowLeft, Pencil, Plus } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  buildKnownItems,
  countByStore,
  DEFAULT_CATEGORY,
  DEFAULT_STORE,
  formatQuantity,
  formatQuantityInput,
  groupByCategory,
  itemKey,
  splitByCart,
  STORE_LABELS,
  validateItemDraft,
  type ItemDraft,
  type KnownItem,
  type ShoppingItem,
  type ShoppingStore,
} from '@/lib/shopping'
import {
  addShoppingItem,
  deleteShoppingList,
  getShoppingList,
  listKnownItems,
  listShoppingItems,
  renameShoppingList,
  setItemChecked,
  watchShoppingItems,
} from '@/services/shopping'
import { useHouseholdStore } from '@/stores/household'

import EditItemDialog from './EditItemDialog.vue'
import ItemFields from './ItemFields.vue'

const props = defineProps<{ listId: string }>()

const household = useHouseholdStore()
const router = useRouter()

const list = ref<{ id: string; name: string; createdAt: string } | null>(null)
const items = ref<ShoppingItem[]>([])
const loading = ref(true)
const loadError = ref<'' | 'error' | 'not_found'>('')
const actionError = ref('')
const known = shallowRef(new Map<string, KnownItem>())

const pending = computed(() => splitByCart(items.value).pending)
const inCart = computed(() => splitByCart(items.value).inCart)
/** Lugares com itens pra pegar. O filtro só aparece quando a lista usa mais de um. */
const storeCounts = computed(() => countByStore(pending.value))
const storeFilter = ref<ShoppingStore | 'all'>('all')
const showStoreFilter = computed(() => storeCounts.value.length > 1)
const mixedStores = computed(() => new Set(items.value.map((item) => item.store)).size > 1)
const visiblePending = computed(() =>
  storeFilter.value === 'all' || !showStoreFilter.value
    ? pending.value
    : pending.value.filter((item) => item.store === storeFilter.value),
)
const groups = computed(() => groupByCategory(visiblePending.value))

// O lugar escolhido ficou sem itens (pegou tudo de lá): volta pra "Todos".
watch(storeCounts, (counts) => {
  if (storeFilter.value !== 'all' && !counts.some((entry) => entry.store === storeFilter.value)) {
    storeFilter.value = 'all'
  }
})
const suggestions = computed(() => [...known.value.values()])
const pendingNames = computed(() => pending.value.map((item) => item.name))
const progressText = computed(() => {
  const total = items.value.length
  if (total === 0) return 'Lista vazia'
  if (inCart.value.length === total) return `Tudo no carrinho (${total})`
  return `${inCart.value.length} de ${total} no carrinho`
})

// ---------------------------------------------------------------------------
// Carregar e acompanhar o que muda no outro celular
// ---------------------------------------------------------------------------

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [found, rows] = await Promise.all([
      getShoppingList(props.listId),
      listShoppingItems(props.listId),
    ])
    if (!found) {
      loadError.value = 'not_found'
      return
    }
    list.value = found
    items.value = rows
  } catch {
    loadError.value = 'error'
  } finally {
    loading.value = false
  }
  const householdId = household.current?.id
  if (householdId) {
    listKnownItems(householdId)
      .then((rows) => (known.value = buildKnownItems(rows)))
      .catch(() => {})
  }
}

/** Atualiza só os itens, sem "Carregando…" (vem do Realtime ou de voltar pro app). */
let refreshTimer: ReturnType<typeof setTimeout> | undefined
function scheduleRefresh() {
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(async () => {
    try {
      items.value = await listShoppingItems(props.listId)
    } catch {
      // Sem conexão agora: na próxima mudança tenta de novo.
    }
  }, 300)
}

function onVisibility() {
  if (document.visibilityState === 'visible' && list.value) scheduleRefresh()
}

let stopWatching: (() => void) | null = null

onMounted(async () => {
  await load()
  if (loadError.value === 'not_found') return
  stopWatching = watchShoppingItems(props.listId, (deletedId) => {
    if (deletedId && !items.value.some((item) => item.id === deletedId)) return
    scheduleRefresh()
  })
  document.addEventListener('visibilitychange', onVisibility)
})

onBeforeUnmount(() => {
  stopWatching?.()
  clearTimeout(refreshTimer)
  document.removeEventListener('visibilitychange', onVisibility)
})

// ---------------------------------------------------------------------------
// Adicionar item
// ---------------------------------------------------------------------------

const fields = ref<InstanceType<typeof ItemFields> | null>(null)
const draft = reactive<ItemDraft>({
  name: '',
  quantity: '1',
  unit: 'un',
  category: DEFAULT_CATEGORY,
  store: DEFAULT_STORE,
})
const draftErrors = reactive({ name: '', quantity: '' })
const adding = ref(false)
const addStatus = ref('')

watch(
  () => draft.quantity,
  () => (draftErrors.quantity = ''),
)

/** Ao digitar um item já comprado antes, sugere a mesma categoria e unidade. */
function onNameInput() {
  draftErrors.name = ''
  const match = known.value.get(itemKey(draft.name))
  if (match) {
    draft.category = match.category
    draft.unit = match.unit
    draft.store = match.store
  }
}

/** Escolheu um item da lista de sugestões: completa tudo como da última vez. */
function onPick(item: KnownItem) {
  draftErrors.name = ''
  draft.category = item.category
  draft.unit = item.unit
  draft.store = item.store
  draft.quantity = formatQuantityInput(item.quantity)
  document.getElementById('add-item-quantity')?.focus()
}

async function add() {
  const householdId = household.current?.id
  if (!householdId || adding.value) return
  const result = validateItemDraft(draft)
  Object.assign(draftErrors, result.errors)
  if (!result.value) return
  const value = result.value
  const duplicate = pending.value.find((item) => itemKey(item.name) === itemKey(value.name))
  if (duplicate) {
    draftErrors.name = `${duplicate.name} já está na lista. Pra mudar a quantidade, edite o item.`
    return
  }
  actionError.value = ''
  adding.value = true
  try {
    const item = await addShoppingItem(householdId, props.listId, value)
    if (!items.value.some((existing) => existing.id === item.id)) items.value.push(item)
    known.value = buildKnownItems([
      {
        name: item.name,
        category: item.category,
        unit: item.unit,
        quantity: item.quantity,
        store: item.store,
      },
      ...known.value.values(),
    ])
    addStatus.value = `${item.name} entrou na lista.`
    draft.name = ''
    draft.quantity = '1'
    draft.unit = 'un'
    await nextTick()
    fields.value?.focusName()
  } catch {
    actionError.value = 'Não foi possível adicionar o item. Tente de novo.'
  } finally {
    adding.value = false
  }
}

// ---------------------------------------------------------------------------
// Pôr no carrinho / tirar
// ---------------------------------------------------------------------------

const toggling = reactive(new Set<string>())

async function toggle(item: ShoppingItem, checked: boolean) {
  if (toggling.has(item.id)) return
  const before = { checked: item.checked, checkedAt: item.checkedAt }
  item.checked = checked
  item.checkedAt = checked ? new Date().toISOString() : null
  actionError.value = ''
  toggling.add(item.id)
  try {
    const saved = await setItemChecked(item.id, checked)
    item.checkedAt = saved.checkedAt
  } catch (err) {
    Object.assign(item, before)
    actionError.value =
      err instanceof Error && err.message === 'not_found'
        ? `${item.name} não está mais na lista.`
        : `Não foi possível marcar ${item.name}. Confira a conexão e tente de novo.`
    if (err instanceof Error && err.message === 'not_found') scheduleRefresh()
  } finally {
    toggling.delete(item.id)
  }
}

// ---------------------------------------------------------------------------
// Editar item
// ---------------------------------------------------------------------------

const editing = ref<ShoppingItem | null>(null)
const editOpen = ref(false)

function edit(item: ShoppingItem) {
  editing.value = item
  editOpen.value = true
}

function onSaved(saved: ShoppingItem) {
  const index = items.value.findIndex((item) => item.id === saved.id)
  if (index !== -1) items.value[index] = saved
}

function onDeleted(id: string) {
  items.value = items.value.filter((item) => item.id !== id)
}

// ---------------------------------------------------------------------------
// Renomear e excluir a lista
// ---------------------------------------------------------------------------

const renaming = ref(false)
const newName = ref('')
const renameError = ref('')
const savingName = ref(false)
const confirmingDelete = ref(false)
const deletingList = ref(false)

async function startRename() {
  newName.value = list.value?.name ?? ''
  renameError.value = ''
  renaming.value = true
  await nextTick()
  document.getElementById('list-name')?.focus()
}

async function saveName() {
  if (!list.value || savingName.value) return
  const name = newName.value.trim()
  if (!name) {
    renameError.value = 'Dê um nome pra lista.'
    return
  }
  savingName.value = true
  try {
    await renameShoppingList(list.value.id, name)
    list.value = { ...list.value, name }
    renaming.value = false
  } catch {
    renameError.value = 'Não foi possível renomear. Tente de novo.'
  } finally {
    savingName.value = false
  }
}

async function removeList() {
  if (!list.value || deletingList.value) return
  deletingList.value = true
  actionError.value = ''
  try {
    await deleteShoppingList(list.value.id)
    await router.push({ name: 'feira' })
  } catch {
    actionError.value = 'Não foi possível excluir a lista. Tente de novo.'
    deletingList.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <RouterLink
      :to="{ name: 'feira' }"
      class="inline-flex w-fit items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="size-4" aria-hidden="true" />
      Todas as listas
    </RouterLink>

    <div v-if="loadError === 'not_found'" role="alert" class="text-sm">
      <p>Essa lista não existe mais. Ela pode ter sido excluída no outro celular.</p>
    </div>
    <div v-else-if="loadError" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar a lista.</p>
      <Button variant="outline" @click="load">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && !list" class="text-sm text-muted-foreground">Carregando…</p>

    <template v-else-if="list">
      <!-- Nome e progresso -->
      <div class="flex flex-col gap-3">
        <form
          v-if="renaming"
          class="flex flex-col gap-2"
          novalidate
          @submit.prevent="saveName"
        >
          <Label for="list-name">Nome da lista</Label>
          <div class="flex flex-col gap-2 sm:flex-row">
            <Input
              id="list-name"
              v-model="newName"
              maxlength="80"
              autocomplete="off"
              class="sm:max-w-sm"
              :aria-invalid="renameError ? true : undefined"
              :aria-describedby="renameError ? 'list-name-error' : undefined"
              @keydown.esc="renaming = false"
            />
            <div class="flex gap-2">
              <Button type="submit" :disabled="savingName">
                {{ savingName ? 'Salvando…' : 'Salvar' }}
              </Button>
              <Button variant="outline" :disabled="savingName" @click="renaming = false">
                Cancelar
              </Button>
            </div>
          </div>
          <p v-if="renameError" id="list-name-error" class="text-sm text-destructive">
            {{ renameError }}
          </p>
        </form>
        <div v-else class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="truncate text-xl font-semibold">{{ list.name }}</h2>
            <p class="text-sm text-muted-foreground" data-testid="list-progress">
              {{ progressText }}
            </p>
          </div>
          <div class="flex shrink-0 gap-1">
            <Button variant="ghost" size="sm" @click="startRename">Renomear</Button>
            <Button
              variant="ghost"
              size="sm"
              class="text-destructive hover:text-destructive"
              @click="confirmingDelete = true"
            >
              Excluir
            </Button>
          </div>
        </div>
        <div
          v-if="items.length > 0"
          class="h-2 overflow-hidden rounded-full bg-muted"
          aria-hidden="true"
        >
          <div
            class="h-full rounded-full bg-primary transition-[width]"
            :style="{ width: `${(inCart.length / items.length) * 100}%` }"
          />
        </div>
        <div
          v-if="confirmingDelete"
          role="alert"
          class="flex flex-col gap-3 rounded-lg bg-muted p-3 text-sm sm:flex-row sm:items-center"
        >
          <p class="flex-1">
            Excluir a lista “{{ list.name }}” com {{ items.length }}
            {{ items.length === 1 ? 'item' : 'itens' }}? Não dá pra desfazer.
          </p>
          <div class="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="deletingList"
              @click="confirmingDelete = false"
            >
              Voltar
            </Button>
            <Button variant="destructive" size="sm" :disabled="deletingList" @click="removeList">
              {{ deletingList ? 'Excluindo…' : 'Excluir lista' }}
            </Button>
          </div>
        </div>
      </div>

      <!-- Adicionar item -->
      <form
        class="flex flex-col gap-3 rounded-[1rem] border border-border bg-card p-4"
        aria-labelledby="add-item-title"
        novalidate
        @submit.prevent="add"
      >
        <h3 id="add-item-title" class="text-sm font-medium">Adicionar item</h3>
        <ItemFields
          ref="fields"
          v-model:name="draft.name"
          v-model:quantity="draft.quantity"
          v-model:unit="draft.unit"
          v-model:category="draft.category"
          v-model:store="draft.store"
          prefix="add-item"
          :errors="draftErrors"
          :suggestions="suggestions"
          :exclude="pendingNames"
          @name-input="onNameInput"
          @pick="onPick"
        />
        <Button type="submit" class="w-full sm:w-fit" :disabled="adding">
          <Plus class="size-4" aria-hidden="true" />
          {{ adding ? 'Adicionando…' : 'Adicionar' }}
        </Button>
        <p class="sr-only" aria-live="polite">{{ addStatus }}</p>
      </form>

      <p v-if="actionError" role="alert" class="text-sm text-destructive">{{ actionError }}</p>

      <!-- Falta pegar -->
      <section aria-labelledby="pending-title" class="flex flex-col gap-3">
        <h3 id="pending-title" class="text-sm font-medium text-muted-foreground">
          Falta pegar ({{ pending.length }})
        </h3>
        <div
          v-if="showStoreFilter"
          role="group"
          aria-label="Mostrar itens de"
          class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          <button
            v-for="option in [{ store: 'all' as const, count: pending.length }, ...storeCounts]"
            :key="option.store"
            type="button"
            class="min-h-9 shrink-0 rounded-full border px-3 text-sm font-medium transition-colors"
            :class="
              storeFilter === option.store
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:bg-muted'
            "
            :aria-pressed="storeFilter === option.store"
            @click="storeFilter = option.store"
          >
            {{ option.store === 'all' ? 'Todos' : STORE_LABELS[option.store] }} ({{ option.count }})
          </button>
        </div>
        <p
          v-if="pending.length === 0"
          class="rounded-[1rem] border border-dashed border-input bg-card px-4 py-6 text-center text-sm text-muted-foreground"
        >
          {{
            items.length === 0
              ? 'Adicione o primeiro item acima.'
              : 'Tudo no carrinho. Boas compras!'
          }}
        </p>
        <div v-for="group in groups" :key="group.category" class="flex flex-col gap-1">
          <h4 class="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {{ group.category }}
          </h4>
          <ul class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card">
            <li v-for="item in group.items" :key="item.id" class="flex items-center gap-1 pr-2">
              <label class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2">
                <input
                  type="checkbox"
                  class="size-5 shrink-0 accent-primary"
                  :checked="false"
                  :disabled="toggling.has(item.id)"
                  @change="toggle(item, true)"
                />
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-sm font-medium">{{ item.name }}</span>
                  <span
                    v-if="mixedStores && storeFilter === 'all'"
                    class="truncate text-xs text-muted-foreground"
                  >
                    {{ STORE_LABELS[item.store] }}
                  </span>
                </span>
                <span class="shrink-0 text-sm tabular-nums text-muted-foreground">
                  {{ formatQuantity(item.quantity, item.unit) }}
                </span>
              </label>
              <Button
                variant="ghost"
                size="icon"
                class="shrink-0 text-muted-foreground"
                :aria-label="`Editar ${item.name}`"
                @click="edit(item)"
              >
                <Pencil class="size-4" aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </div>
      </section>

      <!-- No carrinho -->
      <section v-if="inCart.length > 0" aria-labelledby="cart-title" class="flex flex-col gap-3">
        <h3 id="cart-title" class="text-sm font-medium text-muted-foreground">
          No carrinho ({{ inCart.length }})
        </h3>
        <ul class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card">
          <li v-for="item in inCart" :key="item.id" class="flex items-center gap-1 pr-2">
            <label class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                :checked="true"
                :disabled="toggling.has(item.id)"
                @change="toggle(item, false)"
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm text-muted-foreground line-through">
                  {{ item.name }}
                </span>
                <span v-if="mixedStores" class="truncate text-xs text-muted-foreground">
                  {{ STORE_LABELS[item.store] }}
                </span>
              </span>
              <span class="shrink-0 text-sm tabular-nums text-muted-foreground">
                {{ formatQuantity(item.quantity, item.unit) }}
              </span>
            </label>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0 text-muted-foreground"
              :aria-label="`Editar ${item.name}`"
              @click="edit(item)"
            >
              <Pencil class="size-4" aria-hidden="true" />
            </Button>
          </li>
        </ul>
        <p class="text-sm text-muted-foreground">
          Desmarque um item pra ele voltar pra “Falta pegar”.
        </p>
      </section>
    </template>

    <EditItemDialog
      v-model:open="editOpen"
      :item="editing"
      @saved="onSaved"
      @deleted="onDeleted"
    />
  </div>
</template>
