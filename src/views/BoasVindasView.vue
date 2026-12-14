<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import AppLogo from '@/components/AppLogo.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/stores/household'

const auth = useAuthStore()
const household = useHouseholdStore()
const router = useRouter()

const firstName = computed(() => auth.displayName.split(/[\s@]+/)[0] ?? '')
const name = ref('Nossa casa')
const saving = ref(false)
const retrying = ref(false)
const errorMessage = ref('')

async function handleCreate() {
  errorMessage.value = ''
  if (!name.value.trim()) {
    errorMessage.value = 'Dê um nome pra casa.'
    return
  }
  saving.value = true
  try {
    await household.create(name.value)
    // Próximo passo natural: convidar quem vai dividir a casa.
    await router.replace({ name: 'configuracoes' })
  } catch (err) {
    errorMessage.value =
      (err as { hint?: string } | null)?.hint === 'not_allowed'
        ? 'Esse e-mail ainda não foi liberado pra criar uma casa. Peça pra quem administra o NitesFinance liberar, ou entre com a conta Google que recebeu o convite.'
        : 'Não foi possível criar a casa. Tente de novo.'
  } finally {
    saving.value = false
  }
}

async function handleRetry() {
  retrying.value = true
  await household.reload()
  retrying.value = false
  if (household.current) await router.replace({ name: 'dashboard' })
}

async function handleSignOut() {
  await auth.signOut()
}
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center p-4">
    <div class="w-full max-w-md rounded-[1rem] border border-border bg-card p-8">
      <AppLogo />

      <template v-if="household.loadError">
        <h1 class="mt-8 text-2xl font-bold tracking-tight">Não foi possível carregar a casa</h1>
        <p class="mt-2 text-sm text-muted-foreground">
          Confira a conexão com a internet e tente de novo.
        </p>
        <Button class="mt-8 w-full" :disabled="retrying" @click="handleRetry">
          {{ retrying ? 'Carregando…' : 'Tentar de novo' }}
        </Button>
      </template>

      <template v-else>
        <h1 class="mt-8 text-2xl font-bold tracking-tight">
          Olá{{ firstName ? `, ${firstName}` : '' }}
        </h1>
        <p class="mt-2 text-sm text-muted-foreground">
          Pra começar, crie a casa de vocês. Depois é só convidar quem vai dividir as contas com
          você.
        </p>
        <form class="mt-8 flex flex-col gap-2" novalidate @submit.prevent="handleCreate">
          <Label for="household-name">Nome da casa</Label>
          <Input id="household-name" v-model="name" maxlength="80" autocomplete="off" />
          <Button type="submit" class="mt-4 w-full" :disabled="saving">
            {{ saving ? 'Criando…' : 'Criar casa' }}
          </Button>
        </form>
        <p class="mt-6 text-sm text-muted-foreground">
          Recebeu um convite? Saia e entre de novo com a conta Google do e-mail convidado.
        </p>
      </template>

      <p v-if="errorMessage" role="alert" class="mt-4 text-sm text-destructive">
        {{ errorMessage }}
      </p>
      <Button variant="ghost" class="mt-4 w-full" @click="handleSignOut">Sair</Button>
    </div>
  </main>
</template>
