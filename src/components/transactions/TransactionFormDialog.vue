<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import MoneyInput from '@/components/MoneyInput.vue'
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
import { Textarea } from '@/components/ui/textarea'
import { isISODate } from '@/lib/dates'
import { formatAmountInput, parseAmount } from '@/lib/money'
import { KIND_LABELS, type Transaction, type TransactionKind } from '@/lib/transactions'
import { deleteTransaction, saveTransaction, type TransactionInput } from '@/services/transactions'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'
import { useRecurringStore } from '@/stores/recurring'

const props = defineProps<{
  /** null = nova movimentação. */
  transaction: Transaction | null
  /** Data sugerida pra uma movimentação nova. */
  defaultDate: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [date: string]; deleted: [] }>()

const household = useHouseholdStore()
const categories = useCategoriesStore()
const recurringStore = useRecurringStore()

const kind = ref<TransactionKind>('expense')
const amountText = ref('')
const occurredOn = ref('')
const description = ref('')
const categoryId = ref('')
const notes = ref('')
const recurring = ref(false)
const errors = reactive<{ amount: string; occurredOn: string; description: string }>({
  amount: '',
  occurredOn: '',
  description: '',
})
const formError = ref('')
const saving = ref(false)
const deleting = ref(false)
const confirmingDelete = ref(false)

const isEdit = computed(() => props.transaction !== null)
const kindOptions = computed<TransactionKind[]>(() =>
  props.transaction?.kind === 'transfer'
    ? ['expense', 'income', 'transfer']
    : ['expense', 'income'],
)
const categoryOptions = computed(() =>
  kind.value === 'transfer' ? [] : categories.forKind(kind.value, props.transaction?.category_id),
)

function resetForm() {
  const transaction = props.transaction
  kind.value = transaction?.kind ?? 'expense'
  amountText.value = transaction ? formatAmountInput(transaction.amount) : ''
  occurredOn.value = transaction?.occurred_on ?? props.defaultDate
  description.value = transaction?.description ?? ''
  categoryId.value = transaction?.category_id ?? ''
  notes.value = transaction?.notes ?? ''
  recurring.value = Boolean(transaction?.recurring_id)
  errors.amount = ''
  errors.occurredOn = ''
  errors.description = ''
  formError.value = ''
  confirmingDelete.value = false
  void categories.load()
  void recurringStore.load()
}

/** Estava em "Repete todo mês" e a pessoa desmarcou: ao salvar, sai da lista. */
const leavingRecurring = computed(
  () => Boolean(props.transaction?.recurring_id) && (!recurring.value || kind.value === 'transfer'),
)

watch(open, (isOpen) => {
  if (isOpen) resetForm()
})

// O aviso some assim que a pessoa mexe no campo.
watch(amountText, () => (errors.amount = ''))
watch(occurredOn, () => (errors.occurredOn = ''))
watch(description, () => (errors.description = ''))

function selectKind(value: TransactionKind) {
  kind.value = value
  // Categoria de despesa não vale pra receita (e vice-versa).
  if (!categoryOptions.value.some((category) => category.id === categoryId.value)) {
    categoryId.value = ''
  }
}

function focusAmount(event: Event) {
  event.preventDefault()
  document.getElementById('tx-amount')?.focus()
}

function validate(): TransactionInput | null {
  const amount = parseAmount(amountText.value)
  const text = description.value.trim()
  errors.amount = amount === null ? 'Informe um valor maior que zero.' : ''
  errors.occurredOn = isISODate(occurredOn.value) ? '' : 'Informe a data.'
  errors.description = text ? '' : 'Descreva a movimentação, por exemplo "Mercado do mês".'

  const firstInvalid = errors.amount
    ? 'tx-amount'
    : errors.occurredOn
      ? 'tx-date'
      : errors.description
        ? 'tx-description'
        : null
  if (firstInvalid || amount === null) {
    if (firstInvalid) document.getElementById(firstInvalid)?.focus()
    return null
  }
  return {
    kind: kind.value,
    amount,
    occurred_on: occurredOn.value,
    description: text,
    category_id: kind.value === 'transfer' ? null : categoryId.value || null,
    notes: notes.value.trim() || null,
    recurring: kind.value !== 'transfer' && recurring.value,
    // Mesma descrição de uma recorrente que já existe: entra nela, em vez de criar outra.
    recurring_id: recurringStore.find(kind.value, text),
  }
}

async function handleSubmit() {
  formError.value = ''
  const input = validate()
  const householdId = household.current?.id
  if (!input || !householdId) return

  saving.value = true
  try {
    await saveTransaction(householdId, props.transaction?.id ?? null, input)
    if (input.recurring || props.transaction?.recurring_id) void recurringStore.refresh()
    open.value = false
    emit('saved', input.occurred_on)
  } catch (error) {
    formError.value =
      error instanceof Error && error.message === 'not_found'
        ? 'Essa movimentação não existe mais. Ela pode ter sido excluída.'
        : 'Não foi possível salvar. Tente de novo.'
  } finally {
    saving.value = false
  }
}

async function handleDelete() {
  if (!props.transaction) return
  formError.value = ''
  deleting.value = true
  try {
    await deleteTransaction(props.transaction.id)
    open.value = false
    emit('deleted')
  } catch {
    formError.value = 'Não foi possível excluir. Tente de novo.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg" @open-auto-focus="focusAmount">
      <DialogHeader>
        <DialogTitle>{{ isEdit ? 'Editar movimentação' : 'Nova movimentação' }}</DialogTitle>
        <DialogDescription>
          {{
            transaction?.source === 'import'
              ? 'Essa movimentação veio de um extrato importado.'
              : 'Lance uma despesa ou receita da casa.'
          }}
        </DialogDescription>
      </DialogHeader>

      <form id="tx-form" class="flex flex-col gap-5" novalidate @submit.prevent="handleSubmit">
        <div
          role="radiogroup"
          aria-label="Tipo"
          class="grid gap-2"
          :class="kindOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'"
        >
          <button
            v-for="option in kindOptions"
            :key="option"
            type="button"
            role="radio"
            :aria-checked="kind === option"
            class="h-11 rounded-lg border text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            :class="
              kind === option
                ? 'border-primary bg-accent text-accent-foreground'
                : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
            "
            @click="selectKind(option)"
          >
            {{ KIND_LABELS[option] }}
          </button>
        </div>

        <div class="flex flex-col gap-2">
          <Label for="tx-amount">Valor</Label>
          <MoneyInput
            id="tx-amount"
            v-model="amountText"
            class="text-lg font-semibold md:text-lg"
            :aria-invalid="errors.amount ? true : undefined"
            :aria-describedby="errors.amount ? 'tx-amount-error' : undefined"
          />
          <p v-if="errors.amount" id="tx-amount-error" class="text-sm text-destructive">
            {{ errors.amount }}
          </p>
        </div>

        <div class="grid gap-5 sm:grid-cols-2">
          <div class="flex flex-col gap-2">
            <Label for="tx-date">Data</Label>
            <Input
              id="tx-date"
              v-model="occurredOn"
              type="date"
              :aria-invalid="errors.occurredOn ? true : undefined"
              :aria-describedby="errors.occurredOn ? 'tx-date-error' : undefined"
            />
            <p v-if="errors.occurredOn" id="tx-date-error" class="text-sm text-destructive">
              {{ errors.occurredOn }}
            </p>
          </div>
          <div v-if="kind !== 'transfer'" class="flex flex-col gap-2">
            <Label for="tx-category">Categoria</Label>
            <NativeSelect id="tx-category" v-model="categoryId" class="w-full">
              <NativeSelectOption value="">Sem categoria</NativeSelectOption>
              <NativeSelectOption
                v-for="category in categoryOptions"
                :key="category.id"
                :value="category.id"
              >
                {{ category.name }}
              </NativeSelectOption>
            </NativeSelect>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <Label for="tx-description">Descrição</Label>
          <Input
            id="tx-description"
            v-model="description"
            maxlength="300"
            autocomplete="off"
            :placeholder="kind === 'income' ? 'Ex: Salário de dezembro' : 'Ex: Mercado do mês'"
            :aria-invalid="errors.description ? true : undefined"
            :aria-describedby="errors.description ? 'tx-description-error' : undefined"
          />
          <p v-if="errors.description" id="tx-description-error" class="text-sm text-destructive">
            {{ errors.description }}
          </p>
        </div>

        <label
          v-if="kind !== 'transfer'"
          class="flex cursor-pointer items-start gap-3 rounded-lg border border-input bg-card p-3 transition-colors hover:bg-muted/60"
        >
          <input
            id="tx-recurring"
            v-model="recurring"
            type="checkbox"
            class="mt-0.5 size-5 shrink-0 accent-primary"
            aria-describedby="tx-recurring-hint"
          />
          <span class="flex flex-col gap-0.5">
            <span class="font-medium">Repete todo mês</span>
            <span id="tx-recurring-hint" class="text-muted-foreground">
              <template v-if="leavingRecurring">Ao salvar, sai da lista de recorrentes.</template>
              <template v-else-if="kind === 'expense'">
                Entra na lista de despesas recorrentes, como aluguel e internet.
              </template>
              <template v-else>Entra na lista de recorrentes, como o salário.</template>
            </span>
          </span>
        </label>

        <div class="flex flex-col gap-2">
          <Label for="tx-notes">
            Observação <span class="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Textarea id="tx-notes" v-model="notes" rows="2" maxlength="500" />
        </div>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <div
        v-if="confirmingDelete"
        role="alert"
        class="flex flex-col gap-3 rounded-lg border border-border bg-muted p-4 text-sm"
      >
        <p>Excluir esta movimentação? Isso não pode ser desfeito.</p>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" :disabled="deleting" @click="confirmingDelete = false">
            Voltar
          </Button>
          <Button variant="destructive" :disabled="deleting" @click="handleDelete">
            {{ deleting ? 'Excluindo…' : 'Excluir' }}
          </Button>
        </div>
      </div>

      <DialogFooter v-else class="sm:items-center">
        <Button
          v-if="isEdit"
          variant="ghost"
          class="text-destructive hover:text-destructive sm:mr-auto"
          @click="confirmingDelete = true"
        >
          Excluir
        </Button>
        <Button variant="outline" @click="open = false">Cancelar</Button>
        <Button type="submit" form="tx-form" :disabled="saving">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
