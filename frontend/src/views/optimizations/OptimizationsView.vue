<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Sparkles } from 'lucide-vue-next'
import GridLayout from '@/components/layouts/GridLayout.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import FloatingButton from '@/components/common/FloatingButton.vue'
import OptimizationList from '@/components/optimizations/OptimizationList.vue'
import { Button } from '@/components/ui/button'
import { login, useAuth } from '@/stores/authStore'
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'

const { state: auth } = useAuth()
const { t } = useI18n()

const selectionMode = ref(false)
const foundCount = ref<number | null>(null)
</script>

<template>
  <GridLayout>
    <div class="w-full max-w-screen-2xl mx-auto px-8 sm:px-12 lg:px-14 py-8 sm:py-10 space-y-4">
      <PageHeader>
        <span>{{ t('optimizations.title') }}</span>
        <span v-if="auth.user && foundCount !== null" class="ml-3 text-sm font-semibold">
          ({{ t('common.status.foundCount', { count: foundCount }) }})
        </span>
      </PageHeader>

      <OptimizationList
        v-if="auth.user"
        @loaded="foundCount = $event"
        @update:selection-mode="selectionMode = $event"
      />

      <div v-else class="flex flex-col items-center justify-center gap-2 py-30 text-center">
        <Sparkles class="size-12 text-muted-foreground" />
        <h2 class="text-lg font-bold font-inter">
          {{ t('optimizations.signInToSee') }}
        </h2>
        <p class="max-w-sm text-xs text-muted-foreground">
          {{ t('optimizations.guestDescription') }}
        </p>
        <div class="mt-2 flex gap-2">
          <Button as-child size="sm" class="rounded-lg">
            <RouterLink :to="{ name: 'OptimizationNew' }">
              {{ t('optimizations.prepareConfiguration') }}
            </RouterLink>
          </Button>
          <Button variant="outline" size="sm" class="rounded-lg" @click="login('/optimizations')">
            {{ t('auth.signIn') }}
          </Button>
        </div>
      </div>
    </div>

    <FloatingButton v-if="!selectionMode" :to="{ name: 'OptimizationNew' }" />
  </GridLayout>
</template>
