<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SaveOptimizationModal from '@/components/optimizations/SaveOptimizationModal.vue'
import DeleteDialogs from '@/components/common/DeleteDialogs.vue'

defineProps<{
  resourceName?: string | null
  isSaving: boolean
  saveError: string
  isRenaming: boolean
  renameError: string
  confirmDeleteOpen: boolean
  successDeleteOpen: boolean
  isDeleting: boolean
  deleteError: string
}>()

const saveOpen = defineModel<boolean>('saveOpen', { required: true })
const editOpen = defineModel<boolean>('editOpen', { required: true })

const emit = defineEmits<{
  save: [name: string]
  rename: [name: string]
  confirmDelete: []
  cancelDelete: []
  closeDeleteSuccess: []
}>()

const { t } = useI18n()
</script>

<template>
  <SaveOptimizationModal
    v-model:open="saveOpen"
    :loading="isSaving"
    :error="saveError"
    @save="emit('save', $event)"
  />
  <SaveOptimizationModal
    v-model:open="editOpen"
    :initial-name="resourceName ?? ''"
    :loading="isRenaming"
    :error="renameError"
    :title="t('optimizations.editTitle')"
    :description="t('optimizations.editDescription')"
    :confirm-label="t('common.actions.save')"
    @save="emit('rename', $event)"
  />
  <DeleteDialogs
    :confirm-open="confirmDeleteOpen"
    :success-open="successDeleteOpen"
    :is-deleting="isDeleting"
    :error="deleteError"
    :title="
      t('optimizations.list.deleteTitle', {
        name: resourceName ?? t('optimizations.list.thisOptimization'),
      })
    "
    :description="t('optimizations.list.deleteDescription')"
    :success-title="t('optimizations.list.deleted')"
    :success-description="t('optimizations.list.deletedDescription')"
    @confirm="emit('confirmDelete')"
    @cancel="emit('cancelDelete')"
    @close-success="emit('closeDeleteSuccess')"
  />
</template>
