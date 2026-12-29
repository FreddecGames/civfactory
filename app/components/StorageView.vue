<script setup lang="ts">
import rawGameData from '~/assets/data/gameData.json'
import { useFactoryStore } from '~/stores/useFactoryStore'
import type { GameData, ItemDef, LogisticsDef } from '~/types/factory'

const factory = useFactoryStore()
const gameData = rawGameData as GameData

const ITEMS_MAP = new Map<string, ItemDef>(gameData.items.map(i => [i.id, i]))

// Onglet principal : Inventaire ou Construction Logistique
const mainTab = ref<'inventory' | 'logistics'>('inventory')
const mainTabs = [
  { label: 'Inventaire', value: 'inventory', icon: 'i-lucide-boxes' },
  { label: 'Logistique & Stockage', value: 'logistics', icon: 'i-lucide-waypoints' },
]

// Sous-filtre pour l'inventaire
const itemCategory = ref<string>('all')
const categoryTabs = [
  { label: 'Tout', value: 'all' },
  { label: 'Brut', value: 'raw' },
  { label: 'Intermédiaire', value: 'intermediate' },
  { label: 'Avancé', value: 'advanced' },
  { label: 'Science', value: 'science' },
  { label: 'Déchets', value: 'byproduct' },
]

function formatId(id: string): string {
  return id
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatNumber(val: number): string {
  if (val >= 100000) return `${(val / 1000).toFixed(1)}k`
  return Math.floor(val).toLocaleString('fr-FR')
}

function formatRate(val: number): string {
  if (Math.abs(val) < 0.01) return '0/s'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(1)}/s`
}

// Calcul de la bande passante utilisée (en %)
const solidBeltPercent = computed(() => {
  const max = factory.logisticsStats.solidMaxThroughput
  if (max <= 0) return 100
  return Math.min(100, Math.round((factory.logisticsStats.solidThroughput / max) * 100))
})

const fluidPipePercent = computed(() => {
  const max = factory.logisticsStats.fluidMaxThroughput
  if (max <= 0) return 100
  return Math.min(100, Math.round((factory.logisticsStats.fluidThroughput / max) * 100))
})

// Liste des items filtrés (exclut les éléments spéciaux comme la victoire)
const displayedItems = computed(() => {
  return gameData.items.filter((item) => {
    if (item.type === 'special') return false
    if (itemCategory.value === 'all') return true
    return item.category === itemCategory.value
  })
})

function getItemCap(item: ItemDef): number {
  return item.type === 'fluid' ? factory.maxStorage.fluid : factory.maxStorage.solid
}

function getItemFillPercent(item: ItemDef): number {
  const cap = getItemCap(item)
  if (cap <= 0) return 0
  return Math.min(100, Math.round(((factory.inventory[item.id] || 0) / cap) * 100))
}

function getLogisticsBonusText(def: LogisticsDef): string {
  if (def.category === 'belt') return `+${def.throughput_per_second} items/s`
  if (def.category === 'pipe') return `+${def.throughput_per_second} L/s`
  if (def.category === 'storage') {
    const unit = def.storage_type === 'fluid' ? 'L' : 'unités'
    return `+${formatNumber(def.capacity || 0)} ${unit}`
  }
  return ''
}
</script>

<template>
  <div class="space-y-4 pb-4">
    <!-- SECTION 1 : SYNTHÈSE RÉSEAU LOGISTIQUE & CAPACITÉS -->
    <section class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3">
      <h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">
        Bande Passante & Capacités Globales
      </h2>

      <div class="grid grid-cols-2 gap-3 text-xs">
        <!-- Débit Convoyeurs (Solides) -->
        <div class="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-slate-400 flex items-center gap-1">
              <UIcon name="i-lucide-arrow-right-left" class="w-3.5 h-3.5 text-amber-400" />
              Convoyeurs
            </span>
            <span
              class="font-mono font-bold tabular-nums"
              :class="factory.logisticsStats.solidEfficiency < 1 ? 'text-red-400' : 'text-amber-400'"
            >
              {{ factory.logisticsStats.solidThroughput.toFixed(1) }} / {{ factory.logisticsStats.solidMaxThroughput }}/s
            </span>
          </div>
          <UProgress
            :model-value="solidBeltPercent"
            :color="factory.logisticsStats.solidEfficiency < 1 ? 'error' : 'warning'"
            size="xs"
          />
        </div>

        <!-- Débit Tuyaux (Fluides) -->
        <div class="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-slate-400 flex items-center gap-1">
              <UIcon name="i-lucide-droplets" class="w-3.5 h-3.5 text-cyan-400" />
              Tuyaux
            </span>
            <span
              class="font-mono font-bold tabular-nums"
              :class="factory.logisticsStats.fluidEfficiency < 1 ? 'text-red-400' : 'text-cyan-400'"
            >
              {{ Math.round(factory.logisticsStats.fluidThroughput) }} / {{ factory.logisticsStats.fluidMaxThroughput }} L/s
            </span>
          </div>
          <UProgress
            :model-value="fluidPipePercent"
            :color="factory.logisticsStats.fluidEfficiency < 1 ? 'error' : 'info'"
            size="xs"
          />
        </div>
      </div>

      <!-- Capacités Max de stockage -->
      <div class="flex items-center justify-between pt-1 text-[11px] text-slate-400 tabular-nums border-t border-slate-800/80">
        <span>Plafond Solides : <strong class="text-slate-200">{{ formatNumber(factory.maxStorage.solid) }}</strong> / item</span>
        <span>Plafond Fluides : <strong class="text-cyan-300">{{ formatNumber(factory.maxStorage.fluid) }} L</strong> / fluide</span>
      </div>
    </section>

    <!-- SECTION 2 : NAVIGATION INVENTAIRE / LOGISTIQUE -->
    <UTabs
      v-model="mainTab"
      :items="mainTabs"
      orientation="horizontal"
      :content="false"
      size="sm"
      color="warning"
    />

    <!-- ONGLET A : INVENTAIRE DES RESSOURCES -->
    <div v-if="mainTab === 'inventory'" class="space-y-3">
      <div class="overflow-x-auto">
        <UTabs
          v-model="itemCategory"
          :items="categoryTabs"
          orientation="horizontal"
          :content="false"
          size="xs"
          color="neutral"
        />
      </div>

      <div class="space-y-2">
        <div
          v-for="item in displayedItems"
          :key="item.id"
          class="bg-slate-900 border border-slate-800/90 rounded-lg p-2.5"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :class="item.type === 'fluid' ? 'bg-cyan-400' : 'bg-amber-400'"
              />
              <span class="font-semibold text-slate-200 truncate">
                {{ formatId(item.id) }}
              </span>
              <UBadge
                v-if="item.category === 'byproduct'"
                color="secondary"
                variant="subtle"
                size="xs"
              >
                Rejet
              </UBadge>
            </div>

            <!-- Stock actuel + Delta/seconde -->
            <div class="flex items-center gap-2.5 shrink-0 tabular-nums font-mono">
              <span
                class="text-[11px]"
                :class="{
                  'text-emerald-400': (factory.netRates[item.id] || 0) > 0.01,
                  'text-red-400': (factory.netRates[item.id] || 0) < -0.01,
                  'text-slate-500': Math.abs(factory.netRates[item.id] || 0) <= 0.01,
                }"
              >
                {{ formatRate(factory.netRates[item.id] || 0) }}
              </span>

              <span class="text-slate-100 font-bold">
                {{ formatNumber(factory.inventory[item.id] || 0) }}
                <span class="text-slate-500 font-normal">
                  / {{ formatNumber(getItemCap(item)) }}{{ item.type === 'fluid' ? 'L' : '' }}
                </span>
              </span>
            </div>
          </div>

          <UProgress
            class="mt-1.5"
            :model-value="getItemFillPercent(item)"
            :color="getItemFillPercent(item) >= 95 ? 'warning' : (item.type === 'fluid' ? 'info' : 'neutral')"
            size="2xs"
          />
        </div>
      </div>
    </div>

    <!-- ONGLET B : CONSTRUCTION LOGISTIQUE & STOCKAGE -->
    <div v-else class="space-y-2.5">
      <div
        v-for="logDef in factory.unlockedLogistics"
        :key="logDef.id"
        class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col gap-2.5"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-slate-100">
                {{ formatId(logDef.id) }}
              </h3>
              <UBadge
                :color="logDef.category === 'pipe' || logDef.storage_type === 'fluid' ? 'info' : 'warning'"
                variant="subtle"
                size="xs"
              >
                {{ getLogisticsBonusText(logDef) }}
              </UBadge>
            </div>
            <p class="text-xs text-slate-400 mt-0.5 tabular-nums">
              Construits : <strong class="text-slate-200">{{ factory.builtLogistics[logDef.id] || 0 }}</strong>
            </p>
          </div>

          <UButton
            size="xs"
            color="warning"
            variant="soft"
            icon="i-lucide-plus"
            :disabled="!factory.canAfford(logDef.cost)"
            @click="factory.buildLogistics(logDef.id)"
          >
            Construire
          </UButton>
        </div>

        <!-- Coût de construction -->
        <div class="pt-2 border-t border-slate-800/80 flex items-center gap-1.5 flex-wrap">
          <span class="text-[10px] text-slate-500 uppercase">Coût :</span>
          <span
            v-for="(qty, itemId) in logDef.cost"
            :key="itemId"
            class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950 tabular-nums"
            :class="(factory.inventory[itemId] || 0) >= qty ? 'text-slate-300' : 'text-red-400'"
          >
            {{ qty }} {{ formatId(String(itemId)) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
