<script setup lang="ts">
import { Upload } from '@lucide/vue'
import { ref } from 'vue'

import { ACCEPTED_EXTENSIONS } from '@/lib/import'

defineProps<{ busy?: boolean }>()
const emit = defineEmits<{ file: [file: File] }>()

const input = ref<HTMLInputElement | null>(null)
const dragging = ref(false)

function pick(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) emit('file', file)
  ;(event.target as HTMLInputElement).value = ''
}

function drop(event: DragEvent) {
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) emit('file', file)
}
</script>

<template>
  <label
    class="flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-[1rem] border-2 border-dashed bg-card px-6 py-10 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50"
    :class="dragging ? 'border-primary bg-accent' : 'border-input hover:border-primary'"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="drop"
  >
    <span
      class="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground"
      aria-hidden="true"
    >
      <Upload class="size-6" />
    </span>
    <span class="mt-4 text-base font-semibold">
      {{ busy ? 'Lendo o arquivo…' : 'Escolha o arquivo do banco' }}
    </span>
    <span class="mt-1 text-sm text-muted-foreground">
      Clique aqui ou arraste o arquivo. CSV, OFX ou XLSX (Excel), até 5 MB.
    </span>
    <input
      ref="input"
      type="file"
      class="sr-only"
      :accept="ACCEPTED_EXTENSIONS"
      :disabled="busy"
      @change="pick"
    />
  </label>
</template>
