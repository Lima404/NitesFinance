<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import ShoppingListDetail from '@/components/shopping/ShoppingListDetail.vue'
import ShoppingListsPanel from '@/components/shopping/ShoppingListsPanel.vue'

const route = useRoute()
const router = useRouter()

/** Lista aberta (?lista=<id>); sem ela, mostra todas as listas. */
const listId = computed(() =>
  typeof route.query.lista === 'string' && route.query.lista ? route.query.lista : null,
)

function openList(id: string) {
  void router.push({ name: 'feira', query: { lista: id } })
}
</script>

<template>
  <ShoppingListDetail v-if="listId" :key="listId" :list-id="listId" />
  <ShoppingListsPanel v-else @open="openList" />
</template>
