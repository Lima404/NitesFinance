<script setup lang="ts">
import { watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

// Sessão encerrada (saiu, ou expirou em outra aba): volta pro login.
watch(
  () => auth.user?.id,
  (userId, previousId) => {
    if (!userId && previousId && !route.meta.public) void router.replace({ name: 'login' })
  },
)
</script>

<template>
  <RouterView />
</template>
