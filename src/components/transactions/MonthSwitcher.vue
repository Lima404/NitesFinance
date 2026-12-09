<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import { currentMonth, formatMonth, shiftMonth } from '@/lib/dates'

const month = defineModel<string>({ required: true })
const thisMonth = computed(() => currentMonth())
</script>

<template>
  <div class="flex items-center gap-1">
    <Button
      variant="ghost"
      size="icon"
      aria-label="Mês anterior"
      @click="month = shiftMonth(month, -1)"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
    </Button>
    <p class="min-w-40 text-center text-base font-semibold" aria-live="polite">
      {{ formatMonth(month) }}
    </p>
    <Button
      variant="ghost"
      size="icon"
      aria-label="Próximo mês"
      @click="month = shiftMonth(month, 1)"
    >
      <ChevronRight class="size-5" aria-hidden="true" />
    </Button>
    <Button v-if="month !== thisMonth" variant="ghost" @click="month = thisMonth">Mês atual</Button>
  </div>
</template>
