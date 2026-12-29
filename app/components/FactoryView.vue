<script setup lang="ts">
import rawGameData from '~/assets/data/gameData.json'
import { useFactoryStore } from '~/stores/useFactoryStore'
import type { GameData, ItemDef, MachineDef, RecipeDef } from '~/types/factory'

const factory = useFactoryStore()
const gameData = rawGameData as GameData

const ITEMS_MAP = new Map<string, ItemDef>(gameData.items.map(i => [i.id, i]))
const MACHINES_MAP = new Map<string, MachineDef>(gameData.machines.map(m => [m.id, m]))

const selectedCategory = ref<string>('all')

const categoryTabs = [
  { label: 'Tout', value: 'all' },
  { label: 'Extraction', value: 'extraction' },
  { label: 'Industrie', value: 'industry' },
  { label: 'Science', value: 'science' },
  { label: 'Recyclage', value: 'recycling' },
  { label: 'Spatial', value: 'space' },
]

function formatId(id: string): string {
  return id
    .replace(/^(extract|smelt|make|pump|power|milestone|launch|recycle|condense|reprocess|encapsulate)_/, '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatRate(val: number): string {
  return val % 1 === 0 ? val.toString() : val.toFixed(1)
}

const productionRecipes = computed(() => {
  return factory.unlockedRecipes.filter((r) => {
    const machine = MACHINES_MAP.get(r.machines[0])
    if (machine && machine.power_mw < 0) return false
    if (r.id === 'launch_martian_colony') return false
    return true
  })
})

const filteredRecipes = computed(() => {
  if (selectedCategory.value === 'all') return productionRecipes.value

  return productionRecipes.value.filter((r) => {
    const outIds = Object.keys(r.outputs)
    const firstOutItem = ITEMS_MAP.get(outIds[0] || '')

    if (selectedCategory.value === 'extraction') return Object.keys(r.inputs).length === 0
    if (selectedCategory.value === 'science') return firstOutItem?.category === 'science'
    if (selectedCategory.value === 'recycling') {
      return ['recycle_depleted_uranium', 'condense_superheated_steam', 'reprocess_nuclear_waste', 'encapsulate_radiation_shielding'].includes(r.id)
    }
    if (selectedCategory.value === 'space') {
      return ['milestone', 'endgame_module'].includes(firstOutItem?.category || '') || r.machines[0] === 'spaceport'
    }
    return Object.keys(r.inputs).length > 0 && firstOutItem?.category !== 'science'
  })
})

const factoryMachines = computed(() => {
  return factory.unlockedMachines.filter(
    m => m.power_mw > 0 && !['campus_lab', 'spaceport'].includes(m.id)
  )
})

function getRecipeStatus(recipe: RecipeDef): { label: string; color: 'success' | 'warning' | 'error' | 'neutral' } {
  const count = factory.activeRecipes[recipe.id] || 0
  if (count === 0) return { label: 'En veille', color: 'neutral' }

  for (const [inId, qty] of Object.entries(recipe.inputs)) {
    if ((factory.inventory[inId] || 0) < qty * 0.1) {
      return { label: `Manque : ${formatId(inId)}`, color: 'error' }
    }
  }

  const caps = factory.maxStorage
  for (const outId of Object.keys(recipe.outputs)) {
    const item = ITEMS_MAP.get(outId)
    if (!item || item.type === 'special') continue
    const cap = item.type === 'fluid' ? caps.fluid : caps.solid
    if ((factory.inventory[outId] || 0) >= cap - 0.1) {
      return { label: `Stock plein : ${formatId(outId)}`, color: 'warning' }
    }
  }

  if (factory.powerStats.efficiency < 0.99) {
    return { label: `Énergie ${Math.round(factory.powerStats.efficiency * 100)}%`, color: 'warning' }
  }

  const producesSolid = Object.keys(recipe.outputs).some(id => ITEMS_MAP.get(id)?.type === 'solid')
  const producesFluid = Object.keys(recipe.outputs).some(id => ITEMS_MAP.get(id)?.type === 'fluid')

  if (producesSolid && factory.logisticsStats.solidEfficiency < 0.99) {
    return { label: `Convoyeurs ${Math.round(factory.logisticsStats.solidEfficiency * 100)}%`, color: 'warning' }
  }
  if (producesFluid && factory.logisticsStats.fluidEfficiency < 0.99) {
    return { label: `Tuyaux ${Math.round(factory.logisticsStats.fluidEfficiency * 100)}%`, color: 'warning' }
  }

  return { label: 'Actif 100%', color: 'success' }
}
</script>

<template>
  <div class="space-y-4 pb-4">
    <!-- SECTION 1 : PARC DE MACHINES & CONSTRUCTION RAPIDE -->
    <section class="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
      <div class="flex items-center justify-between mb-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-slate-400">
          Parc de Machines (Libres / Total)
        </h2>
      </div>

      <div class="flex gap-2.5 overflow-x-auto pb-1">
        <div
          v-for="machine in factoryMachines"
          :key="machine.id"
          class="shrink-0 w-40 bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex flex-col justify-between gap-2"
        >
          <div>
            <div class="flex items-center justify-between gap-1">
              <span class="text-xs font-semibold text-slate-200 truncate">
                {{ formatId(machine.id) }}
              </span>
              <span class="text-[10px] text-amber-400 font-mono">
                {{ machine.power_mw }}MW
              </span>
            </div>

            <div class="mt-1 text-sm font-bold tabular-nums text-emerald-400">
              {{ factory.idleMachines[machine.id] || 0 }}
              <span class="text-xs font-normal text-slate-500">
                / {{ factory.builtMachines[machine.id] || 0 }} libres
              </span>
            </div>

            <!-- Coût de construction -->
            <div class="mt-1.5 flex flex-wrap gap-1">
              <span
                v-for="(qty, itemId) in machine.cost"
                :key="itemId"
                class="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 tabular-nums"
                :class="(factory.inventory[itemId] || 0) >= qty ? 'text-slate-300' : 'text-red-400'"
              >
                {{ qty }} {{ formatId(String(itemId)) }}
              </span>
            </div>
          </div>

          <UButton
            size="xs"
            color="warning"
            variant="soft"
            icon="i-lucide-plus"
            block
            :disabled="!factory.canAfford(machine.cost)"
            @click="factory.buildMachine(machine.id)"
          >
            Construire
          </UButton>
        </div>
      </div>
    </section>

    <!-- SECTION 2 : FILTRES PAR CATÉGORIE (UTabs horizontal Nuxt UI v4) -->
    <div class="overflow-x-auto">
      <UTabs
        v-model="selectedCategory"
        :items="categoryTabs"
        orientation="horizontal"
        :content="false"
        size="xs"
        color="warning"
      />
    </div>

    <!-- SECTION 3 : LIGNES DE PRODUCTION (RECETTES) -->
    <div class="space-y-2.5">
      <div
        v-for="recipe in filteredRecipes"
        :key="recipe.id"
        class="bg-slate-900 border rounded-xl p-3 transition-colors"
        :class="(factory.activeRecipes[recipe.id] || 0) > 0 ? 'border-slate-700' : 'border-slate-800/70 opacity-85'"
      >
        <!-- En-tête : Nom + Statut + Contrôles -/+ -->
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="text-sm font-bold text-slate-100 truncate">
                {{ formatId(recipe.id) }}
              </h3>
              <UBadge
                :color="getRecipeStatus(recipe).color"
                variant="subtle"
                size="xs"
              >
                {{ getRecipeStatus(recipe).label }}
              </UBadge>
            </div>
            <p class="text-[11px] text-slate-400 mt-0.5">
              Machine : <span class="text-slate-300 font-medium">{{ formatId(recipe.machines[0]) }}</span>
              • Cycle : {{ recipe.seconds }}s
            </p>
          </div>

          <!-- Sélecteur de quantité assignée -->
          <div class="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg p-1 shrink-0">
            <UButton
              icon="i-lucide-minus"
              size="xs"
              color="neutral"
              variant="ghost"
              :disabled="(factory.activeRecipes[recipe.id] || 0) <= 0"
              @click="factory.assignRecipe(recipe.id, -1)"
            />
            <span class="w-6 text-center text-sm font-bold tabular-nums text-amber-400">
              {{ factory.activeRecipes[recipe.id] || 0 }}
            </span>
            <UButton
              icon="i-lucide-plus"
              size="xs"
              color="warning"
              variant="soft"
              :disabled="(factory.idleMachines[recipe.machines[0]] || 0) <= 0"
              @click="factory.assignRecipe(recipe.id, 1)"
            />
          </div>
        </div>

        <!-- Flux Entrées -> Sorties (unités/s) -->
        <div class="mt-3 pt-2.5 border-t border-slate-800/80 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
          <!-- Intrants -->
          <div class="space-y-1">
            <div v-if="Object.keys(recipe.inputs).length === 0" class="text-slate-500 italic text-[11px]">
              Gisement naturel
            </div>
            <div
              v-for="(qty, itemId) in recipe.inputs"
              :key="itemId"
              class="flex items-center justify-between gap-1 bg-slate-950/60 px-2 py-1 rounded tabular-nums"
            >
              <span class="text-slate-300 truncate">{{ formatId(String(itemId)) }}</span>
              <span class="text-red-400 font-mono shrink-0">
                -{{ formatRate((qty / recipe.seconds) * Math.max(1, factory.activeRecipes[recipe.id] || 0)) }}/s
              </span>
            </div>
          </div>

          <!-- Flèche centrale -->
          <UIcon
            name="i-lucide-arrow-right"
            class="w-4 h-4 shrink-0"
            :class="(factory.activeRecipes[recipe.id] || 0) > 0 ? 'text-amber-400' : 'text-slate-600'"
          />

          <!-- Extrants -->
          <div class="space-y-1">
            <div
              v-for="(qty, itemId) in recipe.outputs"
              :key="itemId"
              class="flex items-center justify-between gap-1 bg-slate-950/60 px-2 py-1 rounded tabular-nums"
            >
              <span class="text-slate-200 font-medium truncate">{{ formatId(String(itemId)) }}</span>
              <span
                class="font-mono shrink-0"
                :class="ITEMS_MAP.get(String(itemId))?.category === 'byproduct' ? 'text-purple-400' : 'text-emerald-400'"
              >
                +{{ formatRate((qty / recipe.seconds) * Math.max(1, factory.activeRecipes[recipe.id] || 0)) }}/s
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>