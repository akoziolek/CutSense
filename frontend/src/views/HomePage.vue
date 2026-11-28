<script setup lang="ts">
import { type Component, computed, onMounted, ref } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowRight, Layers, Puzzle, Shirt, Sparkles } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import PageHeader from '@/components/common/PageHeader.vue'
import GridLayout from '@/components/layouts/GridLayout.vue'
import QuickAction from '@/components/home/QuickAction.vue'
import RecentSection from '@/components/home/RecentSection.vue'
import StatCard from '@/components/common/StatCard.vue'
import { useAuth } from '@/stores/authStore'
import { formatCardDate } from '@/utils/formatCardDate'
import type {
  OptimizationListResponse,
} from '@/types/optimization'
import type { PatternListItem } from '@/types/pattern'
import type { FabricListItem } from '@/types/fabric'
import { useDashboardStatistics } from '@/composables/home/useDashboardStatistics'
import { usePagedList } from '@/composables/lists/usePagedList'
import { getOptimizationAlgorithmIcon } from '@/utils/optimizationAlgorithmIcon'
import { optimizationRoute } from '@/utils/optimizationRoute'

interface QuickActionItem {
  label: string
  subtext: string
  icon: Component
  to: RouteLocationRaw
}

interface StatCardItem {
  label: string
  value: number
  delta: number
  deltaLabel: string
  emptyText: string
  icon: Component
  loading: boolean
}

const { t } = useI18n()
const { state: auth } = useAuth()
const { statistics, isLoadingStats, statsLoadFailed, loadStatistics } = useDashboardStatistics()

onMounted(loadStatistics)

const recentPage = ref(1)
const RECENT_OPTIMIZATIONS_LIMIT = 3

const {
  data: recentOptimizations,
  showSkeleton: showOptimizationsSkeleton,
  error: optimizationsError,
} = usePagedList<OptimizationListResponse>({
  path: '/optimizations',
  noun: t('optimizations.plural'),
  page: recentPage,
  params: () => ({
    page: '1',
    limit: String(RECENT_OPTIMIZATIONS_LIMIT),
    sort: 'date_desc',
  }),
  sources: [],
})

const totalOptimizations = computed(() => recentOptimizations.value?.total ?? 0)

const quickActions = computed<QuickActionItem[]>(() => [
  {
    label: t('home.actions.newOptimization'),
    subtext: t('home.actions.newOptimizationDescription'),
    icon: Puzzle,
    to: '/optimizations/new',
  },
  {
    label: t('home.actions.newPattern'),
    subtext: t('home.actions.newPatternDescription'),
    icon: Shirt,
    to: '/patterns/new',
  },
  {
    label: t('home.actions.newFabric'),
    subtext: t('home.actions.newFabricDescription'),
    icon: Layers,
    to: '/fabrics/new',
  },
])

const statCards = computed<StatCardItem[]>(() => {
  const opt = statistics.value?.optimizations
  const fab = statistics.value?.fabrics
  const pat = statistics.value?.patterns

  return [
    {
      label: t('home.stats.optimizations'),
      value: opt?.total ?? 0,
      delta: opt?.thisWeek ?? 0,
      deltaLabel:
        (opt?.thisWeek ?? 0) > 0 ? t('home.stats.addedThisWeek') : t('home.stats.noneThisWeek'),
      emptyText: t('home.stats.emptyOptimizations'),
      icon: Sparkles,
      loading: isLoadingStats.value,
    },
    {
      label: t('home.stats.patterns'),
      value: pat?.total ?? 0,
      delta: pat?.thisWeek ?? 0,
      deltaLabel:
        (pat?.thisWeek ?? 0) > 0 ? t('home.stats.addedThisWeek') : t('home.stats.noneThisWeek'),
      emptyText: t('home.stats.emptyPatterns'),
      icon: Shirt,
      loading: isLoadingStats.value,
    },
    {
      label: t('home.stats.fabrics'),
      value: fab?.total ?? 0,
      delta: fab?.thisWeek ?? 0,
      deltaLabel:
        (fab?.thisWeek ?? 0) > 0 ? t('home.stats.addedThisWeek') : t('home.stats.noneThisWeek'),
      emptyText: t('home.stats.emptyFabrics'),
      icon: Layers,
      loading: isLoadingStats.value,
    },
  ]
})
</script>

<template>
  <GridLayout>
    <div class="mx-auto w-full max-w-screen-2xl space-y-8 px-8 py-8 sm:px-12 sm:py-10 lg:px-14">
      <PageHeader>
        {{ t('home.hello') }} <span class="italic">{{ auth.user?.nickname }}</span> !
      </PageHeader>

      <div class="mx-4 space-y-14">
        <section class="space-y-4">
          <h2 class="font-inter text-xl font-bold">{{ t('home.actions.quickActions') }}</h2>
          <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <QuickAction v-for="action in quickActions" :key="action.label" v-bind="action" />
          </div>
        </section>

        <section class="space-y-4">
          <div class="flex min-h-7 items-center justify-between">
            <h2 class="font-inter text-xl font-bold">{{ t('home.lastOptimizations') }}</h2>
            <RouterLink
              v-if="totalOptimizations > 0"
              to="/optimizations"
              class="inline-flex items-center gap-1 font-inter text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>{{ t('common.navigation.viewAll') }}</span>
              <ArrowRight class="h-3.5 w-3.5" />
            </RouterLink>
          </div>

          <div
            v-if="showOptimizationsSkeleton"
            class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            <Skeleton v-for="n in 3" :key="n" class="h-28 w-full rounded-xl" />
          </div>

          <p v-else-if="optimizationsError" class="text-sm text-destructive" role="alert">
            {{ optimizationsError }}
          </p>

          <div
            v-else-if="!(recentOptimizations?.items.length ?? 0)"
            class="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-muted p-8 text-center"
          >
            <Sparkles class="size-10 text-muted-foreground" />
            <h3 class="font-inter text-base font-bold">
              {{ t('optimizations.list.noSaved') }}
            </h3>
            <p class="max-w-xs text-xs text-muted-foreground">
              {{ t('optimizations.list.noSavedDescription') }}
            </p>
            <Button as-child size="sm" class="mt-2 rounded-lg">
              <RouterLink :to="{ name: 'OptimizationNew' }">
                {{ t('home.actions.newOptimization') }}
              </RouterLink>
            </Button>
          </div>

          <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <RouterLink
              v-for="item in recentOptimizations?.items ?? []"
              :key="item.id"
              :to="optimizationRoute(item)"
              class="group flex flex-col justify-between gap-3 rounded-xl border border-muted bg-card p-4 shadow-md transition-all duration-200 hover:bg-muted/30 hover:shadow-lg"
            >
              <div class="flex items-start gap-3.5">
                <div
                  class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-green text-foreground"
                >
                  <component
                    :is="getOptimizationAlgorithmIcon(item.algorithmName)"
                    class="size-5"
                  />
                </div>

                <div class="min-w-0 flex-1">
                  <p class="truncate font-inter text-sm font-semibold group-hover:underline">
                    {{ item.name }}
                  </p>
                  <p class="mt-0.5 text-xs text-muted-foreground">
                    {{ formatCardDate(item.createdAt) }}
                  </p>
                </div>
              </div>

              <div
                class="flex items-center justify-between gap-2 border-t border-border/50 pt-2.5 text-xs text-muted-foreground"
              >
                <span class="truncate">
                  {{
                    [item.patternName, item.fabricName ?? t('optimizations.customDimensions')]
                      .filter(Boolean)
                      .join(' · ')
                  }}
                </span>
                <ArrowRight
                  class="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                />
              </div>
            </RouterLink>
          </div>
        </section>

        <section class="space-y-4">
          <h2 class="font-inter text-xl font-bold">{{ t('home.statistics') }}</h2>
          <p v-if="statsLoadFailed" class="text-sm text-destructive" role="alert">
            {{ t('home.stats.loadFailed') }}
          </p>
          <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard v-for="stat in statCards" :key="stat.label" v-bind="stat" />
          </div>
        </section>

        <RecentSection
          :title="t('home.newPatterns')"
          endpoint="/patterns"
          noun="patterns"
          :query-params="{ community: 'false' }"
          view-all-to="/patterns"
          :icon="Shirt"
          empty-title="No patterns saved yet"
          empty-description="Upload or scan a sewing pattern to reuse it across fabrics."
          :empty-cta-label="t('home.actions.newPattern')"
          empty-cta-to="/patterns/new"
          :get-item-to="
            (item: PatternListItem) => ({ name: 'PatternDetails', params: { id: item.id } })
          "
          :get-meta="
            (item: PatternListItem) =>
              [formatCardDate(item.createdAt), item?.size].filter(Boolean).join(' • ')
          "
        />

        <RecentSection
          :title="t('home.newFabrics')"
          endpoint="/fabrics"
          noun="fabrics"
          view-all-to="/fabrics"
          :icon="Layers"
          empty-title="No fabrics added yet"
          empty-description="Add your first fabric to start running layout optimizations."
          :empty-cta-label="t('home.actions.newFabric')"
          empty-cta-to="/fabrics/new"
          :get-item-to="
            (item: FabricListItem) => ({ name: 'FabricDetails', params: { id: item.id } })
          "
          :get-image-url="(item: FabricListItem) => item.pictureUrl"
          :get-meta="
            (item: FabricListItem) =>
              `${formatCardDate(item.createdAt)} • ${(item.areaMm2 / 1_000_000).toFixed(1)} m²`
          "
        />
      </div>
    </div>
  </GridLayout>
</template>