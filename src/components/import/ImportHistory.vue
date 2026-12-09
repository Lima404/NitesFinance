<script setup lang="ts">
import { onMounted, ref } from 'vue'

import { Button } from '@/components/ui/button'
import { formatTimestampDate } from '@/lib/format'
import { listImports, undoImport, type ImportRecord } from '@/services/imports'
import { useHouseholdStore } from '@/stores/household'

const emit = defineEmits<{ undone: [] }>()

const household = useHouseholdStore()
const records = ref<ImportRecord[]>([])
const confirmingId = ref<string | null>(null)
const undoingId = ref<string | null>(null)
const error = ref('')

async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  try {
    records.value = await listImports(householdId)
  } catch {
    // Histórico é complementar: se falhar, a tela segue sem ele.
  }
}

async function confirmUndo(record: ImportRecord) {
  error.value = ''
  undoingId.value = record.id
  try {
    await undoImport(record.id)
    records.value = records.value.filter((item) => item.id !== record.id)
    confirmingId.value = null
    emit('undone')
  } catch {
    error.value = 'Não foi possível desfazer a importação. Tente de novo.'
  } finally {
    undoingId.value = null
  }
}

onMounted(load)
defineExpose({ reload: load })
</script>

<template>
  <section v-if="records.length" aria-labelledby="history-title" class="flex flex-col gap-3">
    <h2 id="history-title" class="text-lg font-semibold">Importações anteriores</h2>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
    <ul class="divide-y divide-border rounded-[1rem] border border-border bg-card">
      <li v-for="record in records" :key="record.id" class="flex flex-col gap-3 px-4 py-3">
        <div class="flex items-center gap-3">
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium">{{ record.fileName }}</p>
            <p class="text-xs text-muted-foreground">
              {{ record.importedRows }}
              {{ record.importedRows === 1 ? 'movimentação' : 'movimentações' }}
              <template v-if="record.accountName"> · {{ record.accountName }}</template>
              · {{ formatTimestampDate(record.createdAt) }}
            </p>
          </div>
          <Button
            v-if="confirmingId !== record.id"
            variant="ghost"
            class="-mr-2 shrink-0"
            @click="confirmingId = record.id"
          >
            Desfazer
          </Button>
        </div>
        <div
          v-if="confirmingId === record.id"
          class="flex flex-col gap-3 rounded-lg bg-muted p-3 text-sm sm:flex-row sm:items-center"
        >
          <p class="flex-1">
            Apagar as {{ record.importedRows }} movimentações que vieram desse arquivo?
          </p>
          <div class="flex gap-2">
            <Button
              variant="outline"
              :disabled="undoingId === record.id"
              @click="confirmingId = null"
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              :disabled="undoingId === record.id"
              @click="confirmUndo(record)"
            >
              {{ undoingId === record.id ? 'Desfazendo…' : 'Desfazer importação' }}
            </Button>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
