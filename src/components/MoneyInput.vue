<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

import { formatAmountInput, maskAmountInput, parseAmount } from '@/lib/money'
import { cn } from '@/lib/utils'

/**
 * Campo de valor em reais: a pessoa digita só os números e a vírgula se ajusta sozinha
 * ("4590" → "45,90"). O texto continua no padrão de `parseAmount`, que lê o valor ao salvar.
 */
defineOptions({ inheritAttrs: false })

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
const model = defineModel<string>({ required: true })

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  const masked = maskAmountInput(input.value)
  // Quando o caractere digitado não é número, o valor não muda e o Vue não redesenha o campo.
  if (input.value !== masked) input.value = masked
  model.value = masked
}

// Colar "45", "45,9" ou "R$ 1.234,56" mantém o valor colado, sem passar pela máscara de centavos.
function onPaste(event: ClipboardEvent) {
  const value = parseAmount(event.clipboardData?.getData('text') ?? '')
  if (value === null) return
  event.preventDefault()
  model.value = formatAmountInput(value)
}
</script>

<template>
  <div class="relative">
    <span
      class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
      >R$</span
    >
    <input
      v-bind="$attrs"
      :value="model"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      placeholder="0,00"
      data-slot="input"
      :class="
        cn(
          'h-11 w-full min-w-0 rounded-lg border border-input bg-card py-1 pr-3 pl-10 text-base tabular-nums transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
          props.class,
        )
      "
      @input="onInput"
      @paste="onPaste"
    />
  </div>
</template>
