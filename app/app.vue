<script setup lang="ts">
import { useFactoryStore } from '~/stores/useFactoryStore'

const factory = useFactoryStore()
const activeTab = ref<'factory' | 'storage' | 'power' | 'campus' | 'spaceport'>('factory')

let tickInterval: ReturnType<typeof setInterval> | null = null
let saveInterval: ReturnType<typeof setInterval> | null = null

// Calcul de l'ère actuelle selon la dernière technologie débloquée
const currentEra = computed(() => {
  const lastTechId = factory.unlockedTechs[factory.unlockedTechs.length - 1]
  return lastTechId ? lastTechId.replace('tech_', '').replace(/_/g, ' ') : 'Ancient'
})

// Pourcentage de charge électrique pour la jauge du header
const powerUsagePercent = computed(() => {
  if (factory.powerStats.produced <= 0) return 100
  return Math.min(100, Math.round((factory.powerStats.consumed / factory.powerStats.produced) * 100))
})

const navItems = [
  { id: 'factory', label: 'Usine', icon: 'i-heroicons-cog-6-tooth' },
  { id: 'storage', label: 'Stocks', icon: 'i-heroicons-archive-box' },
  { id: 'power', label: 'Énergie', icon: 'i-heroicons-bolt' },
  { id: 'campus', label: 'Campus', icon: 'i-heroicons-academic-cap' },
  { id: 'spaceport', label: 'Spatioport', icon: 'i-heroicons-rocket-launch' },
] as const

onMounted(() => {
  // 1. Charger la sauvegarde locale si présente
  const saved = localStorage.getItem('civ_factory_save')
  if (saved) {
    try {
      factory.$patch(JSON.parse(saved))
      factory.processOfflineProgress()
    } catch (e) {
      console.error('Erreur lors du chargement de la sauvegarde:', e)
    }
  }

  // 2. Boucle de simulation toutes les 500 ms (2 ticks/sec)
  tickInterval = setInterval(() => {
    factory.tick(0.5)
  }, 500)

  // 3. Sauvegarde automatique toutes les 10 secondes
  saveInterval = setInterval(() => {
    localStorage.setItem('civ_factory_save', JSON.stringify(factory.$state))
  }, 10000)
})

onUnmounted(() => {
  if (tickInterval) clearInterval(tickInterval)
  if (saveInterval) clearInterval(saveInterval)
})
</script>

<template>
  <UApp>
    <div class="h-dvh flex flex-col bg-slate-950 text-slate-100 select-none overflow-hidden">
      
      <!-- HEADER COLLANT (HUD VITAL) -->
      <header class="shrink-0 bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
        <div class="flex flex-col">
          <span class="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">
            CivFactory
          </span>
          <span class="text-sm font-bold capitalize truncate">
            {{ currentEra }}
          </span>
        </div>

        <!-- Jauge Énergie (MW) -->
        <div class="flex-1 max-w-[180px]">
          <div class="flex justify-between text-xs tabular-nums mb-1">
            <span class="text-slate-400">Réseau</span>
            <span :class="factory.powerStats.efficiency < 1 ? 'text-red-400 font-bold' : 'text-emerald-400'">
              {{ factory.powerStats.consumed }} / {{ factory.powerStats.produced }} MW
            </span>
          </div>
          <UProgress
            :model-value="powerUsagePercent"
            :color="factory.powerStats.efficiency < 1 ? 'error' : 'warning'"
            size="xs"
          />
        </div>

        <!-- Alerte Logistique / Goulot -->
        <UBadge
          v-if="factory.logisticsStats.solidEfficiency < 1 || factory.logisticsStats.fluidEfficiency < 1"
          color="error"
          variant="subtle"
          size="xs"
        >
          Flux bridé
        </UBadge>
      </header>

      <!-- BANNIÈRE VICTOIRE SCIENTIFIQUE -->
      <div
        v-if="factory.isVictoryAchieved"
        class="bg-amber-500/20 border-b border-amber-500/50 px-4 py-2 text-center text-xs text-amber-300 font-semibold"
      >
        Victoire Scientifique atteinte ! La colonie martienne est établie.
      </div>

      <!-- ZONE CENTRALE DÉFILANTE -->
      <main class="flex-1 overflow-y-auto p-3 space-y-3">
        <div v-if="activeTab === 'factory'">
          <FactoryView />
        </div>

        <div v-else-if="activeTab === 'storage'">
          <StorageView />
        </div>

        <div v-else-if="activeTab === 'power'">
          <PowerView />
        </div>

        <div v-else-if="activeTab === 'campus'">
          <CampusView />
        </div>

        <div v-else-if="activeTab === 'spaceport'">
          <SpaceportView />
        </div>
      </main>

      <!-- BARRE DE NAVIGATION INFÉRIEURE (MOBILE-FIRST) -->
      <nav class="shrink-0 bg-slate-900 border-t border-slate-800 grid grid-cols-5 py-1.5">
        <button
          v-for="item in navItems"
          :key="item.id"
          type="button"
          class="flex flex-col items-center justify-center py-1 gap-0.5 transition-colors"
          :class="activeTab === item.id ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'"
          @click="activeTab = item.id"
        >
          <UIcon :name="item.icon" class="w-5 h-5" />
          <span class="text-[10px] font-medium">{{ item.label }}</span>
        </button>
      </nav>

    </div>
  </UApp>
</template>
