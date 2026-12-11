<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { currentMonth } from '@/lib/dates'
import { defaultListName, type ShoppingList } from '@/lib/shopping'
import { createShoppingList } from '@/services/shopping'
import { useHouseholdStore } from '@/stores/household'

const props = defineProps<{ lists: ShoppingList[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [id: string] }>()

const household = useHouseholdStore()

const name = ref('')
const copyFrom = ref('')
const nameError = ref('')
const formError = ref('')
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = defaultListName(currentMonth())
  copyFrom.value = ''
  nameError.value = ''
  formError.value = ''
})

async function submit() {
  const householdId = household.current?.id
  if (!householdId || saving.value) return
  nameError.value = name.value.trim() ? '' : 'Dê um nome pra lista.'
  if (nameError.value) return
  formError.value = ''
  saving.value = true
  try {
    const id = await createShoppingList(householdId, name.value, copyFrom.value || null)
    open.value = false
    emit('created', id)
  } catch {
    formError.value = 'Não foi possível criar a lista. Tente de novo.'
  } finally {
    saving.value = false
  }
}

function optionLabel(list: ShoppingList): string {
  return `${list.name} (${list.total} ${list.total === 1 ? 'item' : 'itens'})`
}

// Só listas com itens fazem sentido como ponto de partida.
const sources = computed(() => props.lists.filter((list) => list.total > 0))
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Nova lista</DialogTitle>
        <DialogDescription>
          Uma lista pra cada ida ao mercado ou pra cada mês.
        </DialogDescription>
      </DialogHeader>

      <form id="new-list-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <div class="flex flex-col gap-2">
          <Label for="new-list-name">Nome da lista</Label>
          <Input
            id="new-list-name"
            v-model="name"
            maxlength="80"
            autocomplete="off"
            :aria-invalid="nameError ? true : undefined"
            :aria-describedby="nameError ? 'new-list-name-error' : undefined"
          />
          <p v-if="nameError" id="new-list-name-error" class="text-sm text-destructive">
            {{ nameError }}
          </p>
        </div>
        <div v-if="sources.length > 0" class="flex flex-col gap-2">
          <Label for="new-list-copy">Começar com</Label>
          <NativeSelect
            id="new-list-copy"
            v-model="copyFrom"
            class="w-full"
            aria-describedby="new-list-copy-hint"
          >
            <NativeSelectOption value="">Lista vazia</NativeSelectOption>
            <NativeSelectOption v-for="list in sources" :key="list.id" :value="list.id">
              Os itens de {{ optionLabel(list) }}
            </NativeSelectOption>
          </NativeSelect>
          <p id="new-list-copy-hint" class="text-sm text-muted-foreground">
            Os itens copiados entram desmarcados. A outra lista fica como está.
          </p>
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <DialogFooter>
        <Button variant="outline" :disabled="saving" @click="open = false">Cancelar</Button>
        <Button type="submit" form="new-list-form" :disabled="saving">
          {{ saving ? 'Criando…' : 'Criar lista' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
