<script setup lang="ts">
import rawGameData from '~/assets/data/gameData.json'
import { useFactoryStore } from '~/stores/useFactoryStore'
import type { GameData, MachineDef, RecipeDef } from '~/types/factory'

const factory = useFactoryStore()
const gameData = rawGameData as GameData

const MACHINES_MAP = new Map<string, MachineDef>(gameData.machines.map(m => [m.id, m]))
const RECIPES_MAP = new Map<string, RecipeDef>(gameData.recipes.map(r => [r.id, r]))

const spaceportDef = MACHINES_MAP.get('spaceport')!

function formatId(id: string): string {
  return id
    .replace(/^(launch|milestone|mars)_/, '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function formatNumber(val: number): string {
  return Math.floor(val).toLocaleString('fr-FR')
}

// Vérifications des déblocages technologiques
const isSpaceportUnlocked = computed(() => factory.unlockedTechs.includes('tech_rocketry'))
const isColonizationUnlocked = computed(() => factory.unlockedTechs.includes('tech_martian_colonization'))

const spaceportCount = computed(() => factory.builtMachines.spaceport || 0)

// Jalons spatiaux (générateurs de fioles blanches)
const milestoneLaunches = computed(() => {
  return ['launch_earth_satellite', 'launch_moon_landing']
    .map(id => RECIPES_MAP.get(id)!)
    .filter(r => factory.unlockedRecipes.some(ur => ur.id === r.id))
})

// Les 3 modules de la Colonie Martienne (Civ VI)
const marsModules = [
  { id: 'mars_reactor', label: 'Réacteur Martien', tech: 'tech_nuclear_fusion', icon: 'i-lucide-atom' },
  { id: 'mars_hydroponics', label: 'Culture Hydroponique', tech: 'tech_nanotechnology', icon: 'i-lucide-sprout' },
  { id: 'mars_habitation', label: 'Module d’Habitation', tech: 'tech_robotics', icon: 'i-lucide-home' },
]

// Progression globale de l'objectif final (3 modules + 2500 L Rocket Fuel)
const launchRecipe = RECIPES_MAP.get('launch_martian_colony')!

const colonyReadinessPercent = computed(() => {
  let score = 0
  if ((factory.inventory.mars_reactor || 0) >= 1) score += 25
  if ((factory.inventory.mars_hydroponics || 0) >= 1) score += 25
  if ((factory.inventory.mars_habitation || 0) >= 1) score += 25
  const fuelRatio = Math.min(1, (factory.inventory.rocket_fuel || 0) / 2500)
  score += Math.round(fuelRatio * 25)
  return score
})

// Pourcentage d'assemblage en cours de la fusée finale
const victoryProgressPercent = computed(() => {
  return Math.min(100, Math.round((factory.inventory.martian_colony_victory || 0) * 100))
})

// Basculer le Spatioport sur une mission donnée (exclusif si 1 seul spatioport)
function toggleSpaceportMission(recipeId: string) {
  const current = factory.activeRecipes[recipeId] || 0
  if (current > 0) {
    factory.assignRecipe(recipeId, -1)
  } else {
    // Si aucun spatioport libre, on libère les autres missions du spatioport
    if ((factory.idleMachines.spaceport || 0) <= 0) {
      for (const r of gameData.recipes) {
        if (r.machines[0] === 'spaceport' && (factory.activeRecipes[r.id] || 0) > 0) {
          factory.assignRecipe(r.id, -(factory.activeRecipes[r.id] || 0))
        }
      }
    }
    factory.assignRecipe(recipeId, 1)
  }
}

function resetGame() {
  localStorage.removeItem('civ_factory_save')
  factory.$reset()
}
</script>

<template>
  <div class="space-y-4 pb-6">
    <!-- BANNIÈRE DE VICTOIRE FINALE -->
    <section
      v-if="factory.isVictoryAchieved"
      class="bg-gradient-to-br from-amber-500/20 via-amber-600/10 to-slate-900 border-2 border-amber-400 rounded-xl p-4 text-center space-y-3"
    >
      <div class="inline-flex p-3 rounded-full bg-amber-500/20 text-amber-400">
        <UIcon name="i-lucide-trophy" class="w-8 h-8" />
      </div>
      <div>
        <h2 class="text-lg font-extrabold text-amber-300 tracking-wide uppercase">
          Victoire Scientifique !
        </h2>
        <p class="text-xs text-slate-300 mt-1 leading-relaxed">
          Votre expédition a quitté l'orbite terrestre avec succès. La première colonie humaine autonome est établie sur Mars.
        </p>
      </div>
      <UButton
        size="sm"
        color="warning"
        variant="solid"
        icon="i-lucide-rotate-ccw"
        @click="resetGame"
      >
        Nouvelle Partie
      </UButton>
    </section>

    <!-- ÉTAPE 1 : INFRASTRUCTURE SPATIOPORT -->
    <section class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
      <div class="flex items-start justify-between gap-2">
        <div>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-rocket" class="w-4 h-4 text-amber-400" />
            <h2 class="text-sm font-bold text-slate-100">
              Quartier Spatioport
            </h2>
          </div>
          <p class="text-xs text-slate-400 mt-0.5 tabular-nums">
            Construits : <strong class="text-amber-400">{{ spaceportCount }}</strong>
            • Consommation : {{ spaceportDef.power_mw }} MW / actif
          </p>
        </div>

        <UBadge v-if="!isSpaceportUnlocked" color="neutral" variant="subtle" size="xs">
          Requiert : Fusées
        </UBadge>
        <UButton
          v-else
          size="xs"
          color="warning"
          variant="solid"
          icon="i-lucide-plus"
          :disabled="!factory.canAfford(spaceportDef.cost)"
          @click="factory.buildMachine('spaceport')"
        >
          Construire
        </UButton>
      </div>

      <!-- Coût détaillé du Spatioport avec barres de progression -->
      <div v-if="isSpaceportUnlocked" class="space-y-1.5 pt-2 border-t border-slate-800/80">
        <span class="text-[10px] uppercase tracking-wider text-slate-500 block">
          Matériaux requis pour +1 Spatioport :
        </span>
        <div class="grid grid-cols-2 gap-1.5">
          <div
            v-for="(reqQty, itemId) in spaceportDef.cost"
            :key="itemId"
            class="bg-slate-950 px-2 py-1.5 rounded border border-slate-800/80 text-[11px] tabular-nums"
          >
            <div class="flex justify-between mb-1">
              <span class="text-slate-300 truncate">{{ formatId(String(itemId)) }}</span>
              <span :class="(factory.inventory[itemId] || 0) >= reqQty ? 'text-emerald-400 font-bold' : 'text-slate-400'">
                {{ formatNumber(factory.inventory[itemId] || 0) }}/{{ reqQty }}
              </span>
            </div>
            <UProgress
              :model-value="Math.min(100, Math.round(((factory.inventory[itemId] || 0) / reqQty) * 100))"
              :color="(factory.inventory[itemId] || 0) >= reqQty ? 'success' : 'warning'"
              size="2xs"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- ÉTAPE 2 : JALONS SPATIAUX (GÉNÉRATION SCIENCE BLANCHE) -->
    <section v-if="spaceportCount > 0" class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
      <div>
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-300">
          Missions Orbitales & Lunaires (Science Blanche)
        </h3>
        <p class="text-[11px] text-slate-400 mt-0.5">
          Lancez des satellites et modules lunaires pour produire des fioles spatiales.
        </p>
      </div>

      <div class="space-y-2">
        <div
          v-for="mission in milestoneLaunches"
          :key="mission.id"
          class="bg-slate-950 border rounded-lg p-2.5 flex items-center justify-between gap-2"
          :class="(factory.activeRecipes[mission.id] || 0) > 0 ? 'border-sky-500/60' : 'border-slate-800'"
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-slate-100 truncate">
                {{ formatId(mission.id) }}
              </span>
              <UBadge color="neutral" variant="subtle" size="xs">
                +{{ mission.outputs.science_pack_white }} White
              </UBadge>
            </div>
            <div class="text-[11px] text-slate-400 mt-1 flex flex-wrap gap-2 tabular-nums">
              <span
                v-for="(qty, inId) in mission.inputs"
                :key="inId"
                :class="(factory.inventory[inId] || 0) >= qty ? 'text-emerald-400' : 'text-red-400'"
              >
                {{ formatId(String(inId)) }} : {{ formatNumber(factory.inventory[inId] || 0) }}/{{ qty }}
              </span>
            </div>
          </div>

          <UButton
            size="xs"
            :color="(factory.activeRecipes[mission.id] || 0) > 0 ? 'info' : 'neutral'"
            :variant="(factory.activeRecipes[mission.id] || 0) > 0 ? 'solid' : 'soft'"
            @click="toggleSpaceportMission(mission.id)"
          >
            {{ (factory.activeRecipes[mission.id] || 0) > 0 ? 'Actif' : 'Assigner' }}
          </UButton>
        </div>
      </div>
    </section>

    <!-- ÉTAPE 3 : ASSEMBLAGE DE LA COLONIE MARTIENNE -->
    <section class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-bold uppercase tracking-wider text-amber-400">
          Projet : Colonie Martienne
        </h3>
        <span class="text-xs font-bold tabular-nums text-amber-400">
          {{ colonyReadinessPercent }}% Prêt
        </span>
      </div>

      <UProgress :model-value="colonyReadinessPercent" color="warning" size="sm" />

      <!-- Les 3 Modules Martiens -->
      <div class="grid grid-cols-1 gap-2 pt-1">
        <div
          v-for="mod in marsModules"
          :key="mod.id"
          class="bg-slate-950 border rounded-lg p-2.5 flex items-center justify-between"
          :class="(factory.inventory[mod.id] || 0) >= 1 ? 'border-emerald-500/50' : 'border-slate-800'"
        >
          <div class="flex items-center gap-2.5">
            <div
              class="p-2 rounded-lg"
              :class="(factory.inventory[mod.id] || 0) >= 1 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-900 text-slate-400'"
            >
              <UIcon :name="mod.icon" class="w-4 h-4" />
            </div>
            <div>
              <span class="text-xs font-bold text-slate-100 block">
                {{ mod.label }}
              </span>
              <span class="text-[11px] text-slate-400">
                {{ factory.unlockedTechs.includes(mod.tech) ? 'Technologie débloquée' : 'Technologie verrouillée' }}
              </span>
            </div>
          </div>

          <UBadge
            :color="(factory.inventory[mod.id] || 0) >= 1 ? 'success' : 'neutral'"
            variant="subtle"
            size="sm"
            class="tabular-nums font-mono"
          >
            {{ Math.floor(factory.inventory[mod.id] || 0) }} / 1
          </UBadge>
        </div>

        <!-- Carburant de fusée requis (2 500 L) -->
        <div
          class="bg-slate-950 border rounded-lg p-2.5 flex items-center justify-between"
          :class="(factory.inventory.rocket_fuel || 0) >= 2500 ? 'border-emerald-500/50' : 'border-slate-800'"
        >
          <div class="flex items-center gap-2.5">
            <div
              class="p-2 rounded-lg"
              :class="(factory.inventory.rocket_fuel || 0) >= 2500 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-900 text-slate-400'"
            >
              <UIcon name="i-lucide-flame" class="w-4 h-4" />
            </div>
            <div>
              <span class="text-xs font-bold text-slate-100 block">
                Carburant de Fusée
              </span>
              <span class="text-[11px] text-slate-400">
                Requis pour la poussée interplanétaire
              </span>
            </div>
          </div>

          <span
            class="text-xs font-mono font-bold tabular-nums"
            :class="(factory.inventory.rocket_fuel || 0) >= 2500 ? 'text-emerald-400' : 'text-cyan-400'"
          >
            {{ formatNumber(factory.inventory.rocket_fuel || 0) }} / 2 500 L
          </span>
        </div>
      </div>

      <!-- Barre d'avancement du lancement final -->
      <div
        v-if="(factory.activeRecipes.launch_martian_colony || 0) > 0 && !factory.isVictoryAchieved"
        class="space-y-1.5 pt-2 border-t border-slate-800"
      >
        <div class="flex justify-between text-xs tabular-nums">
          <span class="text-amber-300 font-semibold">Compte à rebours & intégration finale...</span>
          <span class="text-amber-400 font-bold">{{ victoryProgressPercent }}%</span>
        </div>
        <UProgress :model-value="victoryProgressPercent" color="warning" size="md" />
      </div>

      <!-- Bouton d'ignition final -->
      <div class="pt-1">
        <UButton
          block
          size="md"
          color="warning"
          variant="solid"
          icon="i-lucide-rocket"
          :disabled="!isColonizationUnlocked || spaceportCount === 0 || colonyReadinessPercent < 100"
          @click="toggleSpaceportMission('launch_martian_colony')"
        >
          {{
            (factory.activeRecipes.launch_martian_colony || 0) > 0
              ? 'Lancement en cours...'
              : 'Lancer la Colonie Martienne'
          }}
        </UButton>
      </div>
    </section>
  </div>
</template>
