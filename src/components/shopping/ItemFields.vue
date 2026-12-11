<script setup lang="ts">
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  SHOPPING_CATEGORIES,
  SHOPPING_UNITS,
  UNIT_LABELS,
  type KnownItem,
  type ShoppingUnit,
} from '@/lib/shopping'

/** Campos do item (nome, quantidade, unidade, seção). `prefix` deixa os ids únicos na página. */
const props = defineProps<{
  prefix: string
  errors: { name: string; quantity: string }
  /** Nomes já usados antes, pra sugerir enquanto digita. */
  suggestions?: KnownItem[]
  /** Seção que não está na lista padrão (item antigo), pra não sumir do select. */
  extraCategory?: string
}>()

const name = defineModel<string>('name', { required: true })
const quantity = defineModel<string>('quantity', { required: true })
const unit = defineModel<ShoppingUnit>('unit', { required: true })
const category = defineModel<string>('category', { required: true })

const emit = defineEmits<{ nameInput: [] }>()

defineExpose({ focusName })

function focusName() {
  document.getElementById(`${props.prefix}-name`)?.focus()
}
</script>

<template>
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_7.5rem_11rem]">
    <div class="col-span-2 flex flex-col gap-2 sm:col-span-1">
      <Label :for="`${prefix}-name`">Item</Label>
      <Input
        :id="`${prefix}-name`"
        v-model="name"
        :list="suggestions?.length ? `${prefix}-suggestions` : undefined"
        maxlength="80"
        autocomplete="off"
        placeholder="Ex: Arroz"
        :aria-invalid="errors.name ? true : undefined"
        :aria-describedby="errors.name ? `${prefix}-name-error` : undefined"
        @input="emit('nameInput')"
      />
      <datalist v-if="suggestions?.length" :id="`${prefix}-suggestions`">
        <option v-for="item in suggestions" :key="item.name" :value="item.name" />
      </datalist>
      <p v-if="errors.name" :id="`${prefix}-name-error`" class="text-sm text-destructive">
        {{ errors.name }}
      </p>
    </div>
    <div class="flex flex-col gap-2">
      <Label :for="`${prefix}-quantity`">Quantidade</Label>
      <Input
        :id="`${prefix}-quantity`"
        v-model="quantity"
        inputmode="decimal"
        autocomplete="off"
        maxlength="11"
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
    <div class="col-span-2 flex flex-col gap-2 sm:col-span-1">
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
  </div>
</template>
