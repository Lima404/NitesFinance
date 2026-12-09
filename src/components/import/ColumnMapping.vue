<script setup lang="ts">
import { computed, ref } from 'vue'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { isMappingComplete, type ColumnMapping } from '@/lib/import'

const props = defineProps<{
  headers: string[]
  /** Primeira linha de dados, pra mostrar um exemplo de cada coluna. */
  sample: string[]
  /** Layout conhecido (ex: Nubank): começa recolhido. */
  recognized: boolean
}>()
const mapping = defineModel<ColumnMapping>({ required: true })
const invertSign = defineModel<boolean>('invertSign', { required: true })

const expanded = ref(!props.recognized || !isMappingComplete(mapping.value))
const complete = computed(() => isMappingComplete(mapping.value))

type Field = keyof ColumnMapping
const fields = computed<{ key: Field; label: string; optional: boolean }[]>(() => [
  { key: 'date', label: 'Data', optional: false },
  { key: 'description', label: 'Descrição', optional: true },
  ...(mapping.value.amount !== null ||
  (mapping.value.credit === null && mapping.value.debit === null)
    ? [{ key: 'amount' as const, label: 'Valor', optional: false }]
    : [
        { key: 'credit' as const, label: 'Crédito (entradas)', optional: true },
        { key: 'debit' as const, label: 'Débito (saídas)', optional: true },
      ]),
  { key: 'id', label: 'Identificador da linha', optional: true },
])

function valueOf(field: Field): string {
  const index = mapping.value[field]
  return index === null ? '' : String(index)
}

function setField(field: Field, value: string) {
  mapping.value = { ...mapping.value, [field]: value === '' ? null : Number(value) }
}

function optionLabel(index: number): string {
  const example = props.sample[index]?.trim()
  const header = props.headers[index] || `Coluna ${index + 1}`
  return example ? `${header} (ex: ${example.slice(0, 30)})` : header
}

const summary = computed(() =>
  fields.value
    .filter((field) => mapping.value[field.key] !== null)
    .map((field) => `${field.label}: ${props.headers[mapping.value[field.key]!] ?? ''}`)
    .join(' · '),
)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p class="text-sm font-medium">Colunas do arquivo</p>
        <p v-if="!expanded" class="text-sm text-muted-foreground">{{ summary }}</p>
        <p v-else-if="!complete" class="text-sm text-muted-foreground">
          Não deu pra reconhecer as colunas desse arquivo. Diga qual coluna é a data e qual é o
          valor.
        </p>
      </div>
      <Button v-if="!expanded" variant="ghost" class="-mx-3" @click="expanded = true">
        Ajustar colunas
      </Button>
    </div>

    <template v-if="expanded">
      <div class="grid gap-3 sm:grid-cols-2">
        <div v-for="field in fields" :key="field.key" class="flex flex-col gap-2">
          <Label :for="`map-${field.key}`">
            {{ field.label }}
            <span v-if="field.optional" class="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <NativeSelect
            :id="`map-${field.key}`"
            :model-value="valueOf(field.key)"
            class="w-full"
            @update:model-value="setField(field.key, String($event ?? ''))"
          >
            <NativeSelectOption value="">Não usar</NativeSelectOption>
            <NativeSelectOption v-for="(_, index) in headers" :key="index" :value="String(index)">
              {{ optionLabel(index) }}
            </NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <label class="flex min-h-11 items-center gap-3 text-sm">
        <input v-model="invertSign" type="checkbox" class="size-5 accent-primary" />
        Gastos aparecem como valor positivo (comum em fatura de cartão)
      </label>
    </template>
  </div>
</template>
