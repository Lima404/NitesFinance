<script setup lang="ts">
import { computed, ref } from 'vue'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  SHOPPING_CATEGORIES,
  SHOPPING_STORES,
  SHOPPING_UNITS,
  STORE_LABELS,
  formatQuantity,
  suggestItems,
  UNIT_LABELS,
  type KnownItem,
  toItemName,
  type ShoppingStore,
  type ShoppingUnit,
} from '@/lib/shopping'

/** Campos do item (nome, quantidade, unidade, categoria, onde comprar). `prefix` deixa os ids únicos na página. */
const props = defineProps<{
  prefix: string
  errors: { name: string; quantity: string }
  /** Itens já usados antes, pra completar enquanto digita. */
  suggestions?: KnownItem[]
  /** Nomes que não entram nas sugestões (ex: os que já estão na lista pra pegar). */
  exclude?: string[]
  /** Seção que não está na lista padrão (item antigo), pra não sumir do select. */
  extraCategory?: string
}>()

const name = defineModel<string>('name', { required: true })
const quantity = defineModel<string>('quantity', { required: true })
const unit = defineModel<ShoppingUnit>('unit', { required: true })
const category = defineModel<string>('category', { required: true })
const store = defineModel<ShoppingStore>('store', { required: true })

const emit = defineEmits<{ nameInput: []; pick: [item: KnownItem] }>()

defineExpose({ focusName })

// ---------------------------------------------------------------------------
// Completar o nome com itens já cadastrados em outras listas
// ---------------------------------------------------------------------------

const listOpen = ref(false)
const activeIndex = ref(-1)
const listboxId = computed(() => `${props.prefix}-suggestions`)
const matches = computed(() => {
  if (!props.suggestions?.length) return []
  const found = suggestItems(props.suggestions, name.value, props.exclude)
  // Já digitou o nome inteiro de um item: não precisa mais da lista.
  return found.length === 1 && found[0]!.name === name.value.trim() ? [] : found
})
const showList = computed(() => listOpen.value && matches.value.length > 0)

function optionId(index: number) {
  return `${props.prefix}-suggestion-${index}`
}

function pick(item: KnownItem) {
  name.value = toItemName(item.name)
  listOpen.value = false
  activeIndex.value = -1
  emit('pick', item)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (matches.value.length === 0) return
    event.preventDefault()
    if (!listOpen.value) {
      listOpen.value = true
      activeIndex.value = event.key === 'ArrowDown' ? 0 : matches.value.length - 1
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = (activeIndex.value + step + matches.value.length) % matches.value.length
  } else if (event.key === 'Enter' && showList.value && activeIndex.value >= 0) {
    event.preventDefault()
    pick(matches.value[activeIndex.value]!)
  } else if (event.key === 'Escape' && showList.value) {
    event.preventDefault()
    listOpen.value = false
    activeIndex.value = -1
  }
}

function details(item: KnownItem): string {
  return `${item.category} · ${formatQuantity(item.quantity, item.unit)} · ${STORE_LABELS[item.store]}`
}

/** Nome do item sempre em maiúsculas enquanto digita, sem o cursor pular pro fim. */
function onNameInput(event: Event) {
  const input = event.target as HTMLInputElement
  const upper = toItemName(input.value)
  if (upper !== input.value) {
    const start = input.selectionStart
    const end = input.selectionEnd
    input.value = upper
    if (start !== null && end !== null) input.setSelectionRange(start, end)
  }
  name.value = upper
  listOpen.value = true
  activeIndex.value = -1
  emit('nameInput')
}

function focusName() {
  document.getElementById(`${props.prefix}-name`)?.focus()
}
</script>

<template>
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <div class="col-span-2 flex flex-col gap-2">
      <Label :for="`${prefix}-name`">Item</Label>
      <div class="relative">
        <Input
          :id="`${prefix}-name`"
          :model-value="name"
          maxlength="80"
          autocomplete="off"
          placeholder="Ex: ARROZ"
          :role="suggestions?.length ? 'combobox' : undefined"
          :aria-autocomplete="suggestions?.length ? 'list' : undefined"
          :aria-expanded="suggestions?.length ? showList : undefined"
          :aria-controls="showList ? listboxId : undefined"
          :aria-activedescendant="showList && activeIndex >= 0 ? optionId(activeIndex) : undefined"
          :aria-invalid="errors.name ? true : undefined"
          :aria-describedby="errors.name ? `${prefix}-name-error` : undefined"
          @input="onNameInput"
          @keydown="onKeydown"
          @blur="listOpen = false"
        />
        <ul
          v-if="showList"
          :id="listboxId"
          role="listbox"
          aria-label="Itens já cadastrados"
          class="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-popover py-1 text-popover-foreground shadow-md"
        >
          <li
            v-for="(item, index) in matches"
            :id="optionId(index)"
            :key="item.name"
            role="option"
            :aria-selected="index === activeIndex"
            class="flex min-h-11 cursor-pointer flex-col justify-center px-3 py-1.5"
            :class="index === activeIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'"
            @mousedown.prevent
            @click="pick(item)"
          >
            <span class="truncate text-sm font-medium">{{ toItemName(item.name) }}</span>
            <span class="truncate text-xs text-muted-foreground">{{ details(item) }}</span>
          </li>
        </ul>
      </div>
      <p v-if="errors.name" :id="`${prefix}-name-error`" class="text-sm text-destructive">
        {{ errors.name }}
      </p>
    </div>
    <div class="flex flex-col gap-2">
      <Label :for="`${prefix}-quantity`">Quantidade</Label>
      <Input
        :id="`${prefix}-quantity`"
        v-model="quantity"
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint="done"
        maxlength="11"
        placeholder="1, 1/2, 25%"
        :aria-invalid="errors.quantity ? true : undefined"
        :aria-describedby="errors.quantity ? `${prefix}-quantity-error` : undefined"
      />
    </div>
    <div class="flex flex-col gap-2">
      <Label :for="`${prefix}-unit`">Unidade</Label>
      <NativeSelect :id="`${prefix}-unit`" v-model="unit" class="w-full">
        <NativeSelectOption v-for="option in SHOPPING_UNITS" :key="option" :value="option">
          {{ UNIT_LABELS[option] }}
        </NativeSelectOption>
      </NativeSelect>
    </div>
    <p
      v-if="errors.quantity"
      :id="`${prefix}-quantity-error`"
      class="col-span-2 -mt-1 text-sm text-destructive sm:order-last sm:col-span-4"
    >
      {{ errors.quantity }}
    </p>
    <div class="col-span-2 flex flex-col gap-2">
      <Label :for="`${prefix}-category`">Categoria</Label>
      <NativeSelect :id="`${prefix}-category`" v-model="category" class="w-full">
        <NativeSelectOption v-if="extraCategory" :value="extraCategory">
          {{ extraCategory }}
        </NativeSelectOption>
        <NativeSelectOption v-for="option in SHOPPING_CATEGORIES" :key="option" :value="option">
          {{ option }}
        </NativeSelectOption>
      </NativeSelect>
    </div>
    <div class="col-span-2 flex flex-col gap-2">
      <Label :for="`${prefix}-store`">Onde comprar</Label>
      <NativeSelect :id="`${prefix}-store`" v-model="store" class="w-full">
        <NativeSelectOption v-for="option in SHOPPING_STORES" :key="option" :value="option">
          {{ STORE_LABELS[option] }}
        </NativeSelectOption>
      </NativeSelect>
    </div>
  </div>
</template>
