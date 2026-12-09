<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ACCOUNT_TYPE_LABELS, type AccountType } from '@/lib/accounts'
import { useAccountsStore } from '@/stores/accounts'

const props = defineProps<{ suggestedName: string; suggestedType: AccountType }>()
const accountId = defineModel<string>({ required: true })

const accounts = useAccountsStore()
/** Escolher uma conta, criar uma nova ou editar a escolhida. */
const mode = ref<'select' | 'create' | 'edit'>('select')
const name = ref('')
const type = ref<AccountType>('checking')
const saving = ref(false)
const error = ref('')

const typeOptions = Object.entries(ACCOUNT_TYPE_LABELS) as [AccountType, string][]
const hasAccounts = computed(() => accounts.items.length > 0)
const selected = computed(() => accounts.items.find((item) => item.id === accountId.value) ?? null)
const nameInputId = computed(() =>
  mode.value === 'create' ? 'new-account-name' : mode.value === 'edit' ? 'edit-account-name' : '',
)

async function openForm(next: 'create' | 'edit', initialName: string, initialType: AccountType) {
  name.value = initialName
  type.value = initialType
  error.value = ''
  mode.value = next
  await nextTick()
  document.getElementById(nameInputId.value)?.focus()
}

function startCreate() {
  void openForm('create', props.suggestedName, props.suggestedType)
}

function startEdit() {
  if (selected.value) void openForm('edit', selected.value.name, selected.value.type)
}

async function backToSelect() {
  mode.value = 'select'
  error.value = ''
  await nextTick()
  document.getElementById('import-account')?.focus()
}

// Sem nenhuma conta ainda: já abre o cadastro com a sugestão.
watch(
  hasAccounts,
  (has) => {
    if (!has && mode.value === 'select') {
      name.value = props.suggestedName
      type.value = props.suggestedType
      mode.value = 'create'
    }
  },
  { immediate: true },
)

async function save() {
  error.value = ''
  if (!name.value.trim()) {
    error.value = 'Dê um nome pra conta, por exemplo "Nubank".'
    return
  }
  saving.value = true
  try {
    if (mode.value === 'create') {
      const account = await accounts.create(name.value, type.value)
      accountId.value = account.id
    } else if (selected.value) {
      await accounts.update(selected.value.id, name.value, type.value)
    }
    await backToSelect()
  } catch {
    error.value =
      mode.value === 'create'
        ? 'Não foi possível criar a conta. Tente de novo.'
        : 'Não foi possível salvar a conta. Tente de novo.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <Label :for="mode === 'select' ? 'import-account' : nameInputId">
      {{ mode === 'edit' ? 'Editar conta' : 'Conta' }}
    </Label>
    <div v-if="mode === 'select'" class="flex flex-col gap-2 sm:flex-row">
      <NativeSelect id="import-account" v-model="accountId" class="w-full sm:flex-1">
        <NativeSelectOption value="">Escolha a conta</NativeSelectOption>
        <NativeSelectOption v-for="account in accounts.items" :key="account.id" :value="account.id">
          {{ account.name }} · {{ ACCOUNT_TYPE_LABELS[account.type] }}
        </NativeSelectOption>
      </NativeSelect>
      <div class="flex gap-2">
        <Button
          v-if="selected"
          variant="outline"
          class="flex-1 sm:flex-none"
          :aria-label="`Editar a conta ${selected.name}`"
          @click="startEdit"
        >
          Editar
        </Button>
        <Button variant="outline" class="flex-1 sm:flex-none" @click="startCreate">Nova conta</Button>
      </div>
    </div>
    <form
      v-else
      class="grid gap-2 sm:grid-cols-[1fr_12rem_auto_auto]"
      novalidate
      @submit.prevent="save"
    >
      <Input
        :id="nameInputId"
        v-model="name"
        maxlength="60"
        autocomplete="off"
        placeholder="Ex: Nubank"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? 'account-error' : 'account-hint'"
      />
      <NativeSelect v-model="type" class="w-full" aria-label="Tipo da conta">
        <NativeSelectOption v-for="[value, label] in typeOptions" :key="value" :value="value">
          {{ label }}
        </NativeSelectOption>
      </NativeSelect>
      <Button type="submit" :disabled="saving">
        <template v-if="mode === 'create'">{{ saving ? 'Criando…' : 'Criar conta' }}</template>
        <template v-else>{{ saving ? 'Salvando…' : 'Salvar' }}</template>
      </Button>
      <Button v-if="hasAccounts" variant="ghost" :disabled="saving" @click="backToSelect">
        Cancelar
      </Button>
    </form>
    <p v-if="error" id="account-error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <p v-else id="account-hint" class="text-sm text-muted-foreground">
      <template v-if="mode === 'edit'">
        O novo nome vale pro app inteiro, inclusive pras movimentações que já vieram dessa conta.
      </template>
      <template v-else>
        Cada conta ou cartão tem a sua. É assim que o app sabe o que já foi importado.
      </template>
    </p>
  </div>
</template>
