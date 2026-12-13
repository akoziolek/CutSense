<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus, Ruler, Shirt, Trash2, Unlink } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { fabricLabel, useOptimizationAddingStore } from '@/stores/addingOptimizationStore'

defineProps<{
  canAddFabric: boolean
  canUnassignSelected: boolean
  activeFabricKey: string | null
}>()
const emit = defineEmits<{
  (e: 'select-fabric', fabricKey: string): void
  (e: 'add-fabric'): void
  (e: 'unassign-selected'): void
  (e: 'unassign-fabric', fabricKey: string): void
}>()
const store = useOptimizationAddingStore()
const { t } = useI18n()
</script>

<template>
  <div
    data-fabric-groups-panel
    class="w-full shrink-0 space-y-3 rounded-md border border-muted bg-card p-4 shadow-xs lg:w-[17.5rem]"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-xs font-bold font-inter uppercase tracking-wider text-foreground">
        {{ t('optimizations.fabricsInRunCount', { count: store.fabricPool.length }) }}
      </h3>
      <div class="flex items-center gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          class="size-8 shrink-0"
          :disabled="!canUnassignSelected"
          :aria-label="t('optimizations.unassign')"
          :title="t('optimizations.unassign')"
          @click="emit('unassign-selected')"
        >
          <Unlink class="size-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          class="size-8 shrink-0"
          :disabled="!canAddFabric"
          :aria-label="t('optimizations.addFabric')"
          :title="t('optimizations.addFabric')"
          @click="emit('add-fabric')"
        >
          <Plus class="size-4" />
        </Button>
      </div>
    </div>

    <p v-if="!store.fabricPool.length" class="text-xs text-muted-foreground">
      {{ t('optimizations.fabricGroupEmptyDescription') }}
    </p>

    <ul v-else class="space-y-2">
      <li
        v-for="f in store.fabricPool"
        :key="f.key"
        role="button"
        tabindex="0"
        :aria-pressed="activeFabricKey === f.key"
        :class="
          activeFabricKey === f.key
            ? 'border-primary ring-1 ring-primary bg-accent/40'
            : 'border-border/50 bg-background/80'
        "
        class="cursor-pointer space-y-1.5 rounded-md border p-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        @click="emit('select-fabric', f.key)"
        @keydown.enter.prevent="emit('select-fabric', f.key)"
        @keydown.space.prevent="emit('select-fabric', f.key)"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <Shirt
                v-if="f.source === 'library'"
                class="size-3.5 shrink-0 text-muted-foreground"
                :aria-label="t('optimizations.libraryFabric')"
                :title="t('optimizations.libraryFabric')"
              />
              <Ruler
                v-else
                class="size-3.5 shrink-0 text-muted-foreground"
                :aria-label="t('optimizations.customFabric')"
                :title="t('optimizations.customFabric')"
              />
              <p class="truncate font-semibold">{{ fabricLabel(f) }}</p>
            </div>
            <p class="mt-0.5 text-muted-foreground">
              {{
                t('optimizations.fabricPieceCount', {
                  count: store.piecesPerFabric.get(f.key)?.length ?? 0,
                })
              }}
            </p>
          </div>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            class="h-7 w-7 shrink-0 rounded-lg transition-colors cursor-pointer text-destructive! bg-destructive/15! hover:bg-destructive/20! hover:text-destructive!"
            :title="t('optimizations.unassignFabricPieces')"
            @click.stop="emit('unassign-fabric', f.key)"
          >
            <Trash2 class="h-4 w-4" />
            <span class="sr-only">{{ t('optimizations.unassign') }}</span>
          </Button>
        </div>
      </li>
    </ul>
  </div>
</template>