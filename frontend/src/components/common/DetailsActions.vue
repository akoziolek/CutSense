<script setup lang="ts">
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EllipsisVertical, Pencil, Trash2 } from 'lucide-vue-next'
import Button from '../ui/button/Button.vue'
import { ref } from 'vue'
import { type RouteLocationRaw } from 'vue-router'

interface Props {
  editTo?: RouteLocationRaw
  editLabel?: string
}

defineProps<Props>()

const isMenuOpen = ref(false)
const emit = defineEmits<{
  (e: 'edit'): void
  (e: 'delete'): void
}>()
</script>

<template>
  <DropdownMenu :modal="false" v-model:open="isMenuOpen">
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="h-9 w-9 border-[1.5px] hover:bg-brand-grey! hover:text-foreground"
        :aria-label="$t('common.actions.actionsMenu')"
      >
        <EllipsisVertical class="w-5 h-5" />
      </Button>
    </DropdownMenuTrigger>

    <DropdownMenuContent
      :align="'end'"
      :side-offset="12"
      class="w-38 border-1.5 p-0 overflow-hidden border "
    >
      <DropdownMenuItem
        v-if="editTo"
        as-child
        class="cursor-pointer rounded-none px-4 py-2.5 focus:bg-brand-green focus:text-brand-green-foreground"
      >
        <RouterLink :to="editTo">
          <Pencil class="w-4 h-4 mr-2" />
          {{ editLabel ?? $t('common.actions.edit') }}
        </RouterLink>
      </DropdownMenuItem>

      <DropdownMenuItem
        v-else
        class="cursor-pointer rounded-none px-4 py-2.5 flex items-center focus:bg-brand-green focus:text-brand-green-foreground"
        @select="emit('edit')"
      >
        <Pencil class="w-4 h-4 mr-2" />
        {{ editLabel ?? $t('common.actions.edit') }}
      </DropdownMenuItem>

      <DropdownMenuItem
        class="cursor-pointer rounded-none px-4 py-2.5 flex items-center text-destructive focus:text-destructive hover:bg-destructive/10!"
        @select="emit('delete')"
      >
        <Trash2 class="w-4 h-4 mr-2 flex items-center text-destructive" />
        {{ $t('common.actions.delete') }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>