<script setup lang="ts">
import rawGameData from '~/assets/data/gameData.json'
import { useFactoryStore } from '~/stores/useFactoryStore'
import type { GameData, ItemDef, MachineDef, RecipeDef } from '~/types/factory'

const factory = useFactoryStore()
const gameData = rawGameData as GameData

const ITEMS_MAP = new Map<string, ItemDef>(gameData.items.map(i => [i.id, i]))
const MACHINES_MAP = new Map<string, MachineDef>(gameData.machines.map(m => [m.id, m]))

function formatId(id: string): string {
  return id
    .replace(/^(power|extract|smelt|make)_/, '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatRate(val: number): string {
  return val % 1 === 0 ? val.toString() : val.toFixed(2)
}

// Toutes les recettes associées à un générateur électrique (power_mw < 0)
const powerRecipes = computed(() => {
  return factory.unlockedRecipes.filter((r) => {
    const machine = MACHINES_MAP.get(r.machines[0])
    return machine && machine.power_mw < 0
  })
})

// Calcul de la charge du réseau (en %)
const gridLoadPercent = computed(() => {
  if (factory.powerStats.produced <= 0) return 100
  return Math.min(100, Math.round((factory.powerStats.consumed / factory.powerStats.produced) * 100))
})

// Diagnostic de fonctionnement d'une centrale
function getGeneratorStatus(recipe: RecipeDef): { label: string; color: 'success' | 'warning' | 'error' | 'neutral' } {
  const count = factory.activeRecipes[recipe.id] || 0
  if (count === 0) return { label: 'À l’arrêt', color: 'neutral' }

  for (const [inId, qty] of Object.entries(recipe.inputs)) {
    if ((factory.inventory[inId] || 0) < qty * 0.05) {
      return { label: `Sans combustible (${formatId(inId)})`, color: 'error' }
    }
  }

  const caps = factory.maxStorage
  for (const outId of Object.keys(recipe.outputs)) {
    const item = ITEMS_MAP.get(outId)
    if (!item) continue
    const cap = item.type === 'fluid' ? caps.fluid : caps.solid
    if ((factory.inventory[outId] || 0) >= cap - 0.1) {
      return { label: `Rejet saturé : ${formatId(outId)}`, color: 'warning' }
    }
  }

  return { label: 'En ligne', color: 'success' }
}
</script>

<template>
  <div class="space-y-4 pb-4">
    <!-- SECTION 1 : BILAN DU RÉSEAU ÉLECTRIQUE -->
    <section class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-zap" class="w-4 h-4 text-amber-400" />
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-300">
            Réseau Électrique Global
          </h2>
        </div>
        <UBadge
          :color="factory.powerStats.efficiency < 1 ? 'error' : 'success'"
          variant="subtle"
          size="xs"
        >
          Rendement : {{ Math.round(factory.powerStats.efficiency * 100) }}%
        </UBadge>
      </div>

      <div class="grid grid-cols-3 gap-2 text-center bg-slate-950 border border-slate-800/80 rounded-lg p-2.5 tabular-nums">
        <div>
          <span class="block text-[10px] uppercase text-slate-500">Production</span>
          <span class="text-sm font-bold text-emerald-400">
            {{ factory.powerStats.produced }} MW
          </span>
        </div>
        <div class="border-x border-slate-800">
          <span class="block text-[10px] uppercase text-slate-500">Demande</span>
          <span class="text-sm font-bold text-amber-400">
            {{ factory.powerStats.consumed }} MW
          </span>
        </div>
        <div>
          <span class="block text-[10px] uppercase text-slate-500">Solde Net</span>
          <span
            class="text-sm font-bold"
            :class="factory.powerStats.produced - factory.powerStats.consumed >= 0 ? 'text-sky-400' : 'text-red-400'"
          >
            {{ factory.powerStats.produced - factory.powerStats.consumed >= 0 ? '+' : '' }}{{ factory.powerStats.produced - factory.powerStats.consumed }} MW
          </span>
        </div>
      </div>

      <div>
        <div class="flex justify-between text-[11px] text-slate-400 mb-1 tabular-nums">
          <span>Charge du réseau (inclut 10 MW auxiliaire)</span>
          <span>{{ gridLoadPercent }}%</span>
        </div>
        <UProgress
          :model-value="gridLoadPercent"
          :color="factory.powerStats.efficiency < 1 ? 'error' : 'warning'"
          size="sm"
        />
      </div>
    </section>

    <!-- SECTION 2 : CENTRALES ÉLECTRIQUES -->
    <div v-if="powerRecipes.length === 0" class="bg-slate-900/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
      Aucune centrale électrique débloquée. Recherchez l'<strong>Industrialisation</strong> dans le Campus pour construire votre première centrale à charbon.
    </div>

    <div v-else class="space-y-3">
      <div
        v-for="recipe in powerRecipes"
        :key="recipe.id"
        class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3"
      >
        <!-- En-tête : Nom de la centrale + Puissance unitaire + Bouton Construire -->
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h3 class="text-sm font-bold text-slate-100">
                {{ formatId(recipe.machines[0]) }}
              </h3>
              <UBadge
                :color="getGeneratorStatus(recipe).color"
                variant="subtle"
                size="xs"
              >
                {{ getGeneratorStatus(recipe).label }}
              </UBadge>
            </div>
            <p class="text-xs text-emerald-400 font-mono mt-0.5 tabular-nums">
              +{{ Math.abs(MACHINES_MAP.get(recipe.machines[0])?.power_mw || 0) }} MW / unité
              <span class="text-slate-500 font-sans">
                • Actives : {{ factory.activeRecipes[recipe.id] || 0 }} / {{ factory.builtMachines[recipe.machines[0]] || 0 }}
              </span>
            </p>
          </div>

          <UButton
            size="xs"
            color="warning"
            variant="soft"
            icon="i-lucide-plus"
            :disabled="!factory.canAfford(MACHINES_MAP.get(recipe.machines[0])?.cost || {})"
            @click="factory.buildMachine(recipe.machines[0])"
          >
            Construire
          </UButton>
        </div>

        <!-- Coût de construction de la centrale -->
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-[10px] text-slate-500 uppercase">Coût :</span>
          <span
            v-for="(qty, itemId) in MACHINES_MAP.get(recipe.machines[0])?.cost"
            :key="itemId"
            class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950 tabular-nums"
            :class="(factory.inventory[itemId] || 0) >= qty ? 'text-slate-300' : 'text-red-400'"
          >
            {{ qty }} {{ formatId(String(itemId)) }}
          </span>
        </div>

        <!-- Contrôle des unités allumées + Flux combustible/rejets -->
        <div class="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-3">
          <!-- Combustible & Rejets -->
          <div class="flex-1 space-y-1 text-xs">
            <div
              v-for="(qty, itemId) in recipe.inputs"
              :key="itemId"
              class="flex items-center justify-between bg-slate-950/60 px-2 py-1 rounded tabular-nums"
            >
              <span class="text-slate-300 truncate">{{ formatId(String(itemId)) }}</span>
              <span class="text-red-400 font-mono">
                -{{ formatRate((qty / recipe.seconds) * Math.max(1, factory.activeRecipes[recipe.id] || 0)) }}/s
              </span>
            </div>

            <div
              v-for="(qty, itemId) in recipe.outputs"
              :key="itemId"
              class="flex items-center justify-between bg-slate-950/60 px-2 py-1 rounded tabular-nums"
            >
              <span class="text-slate-400 truncate">{{ formatId(String(itemId)) }}</span>
              <span class="text-purple-400 font-mono">
                +{{ formatRate((qty / recipe.seconds) * Math.max(1, factory.activeRecipes[recipe.id] || 0)) }}/s
              </span>
            </div>
          </div>

          <!-- Sélecteur - / + -->
          <div class="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg p-1 shrink-0">
            <UButton
              icon="i-lucide-minus"
              size="xs"
              color="neutral"
              variant="ghost"
              :disabled="(factory.activeRecipes[recipe.id] || 0) <= 0"
              @click="factory.assignRecipe(recipe.id, -1)"
            />
            <span class="w-6 text-center text-sm font-bold tabular-nums text-emerald-400">
              {{ factory.activeRecipes[recipe.id] || 0 }}
            </span>
            <UButton
              icon="i-lucide-plus"
              size="xs"
              color="success"
              variant="soft"
              :disabled="(factory.idleMachines[recipe.machines[0]] || 0) <= 0"
              @click="factory.assignRecipe(recipe.id, 1)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
