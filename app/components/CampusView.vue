<script setup lang="ts">
import rawGameData from '~/assets/data/gameData.json'
import { useFactoryStore } from '~/stores/useFactoryStore'
import type { GameData, MachineDef, TechnologyDef } from '~/types/factory'

const factory = useFactoryStore()
const gameData = rawGameData as GameData

const MACHINES_MAP = new Map<string, MachineDef>(gameData.machines.map(m => [m.id, m]))
const TECHS_MAP = new Map<string, TechnologyDef>(gameData.technologies.map(t => [t.id, t]))

const labDef = MACHINES_MAP.get('campus_lab')!

// Onglets des ères (fidèles à Civ VI)
const selectedEra = ref<string>('all')

const eraTabs = [
  { label: 'Toutes', value: 'all' },
  { label: 'Antique', value: 'Ancient/Classical' },
  { label: 'Classique', value: 'Classical' },
  { label: 'Industrielle', value: 'Industrial' },
  { label: 'Moderne', value: 'Modern' },
  { label: 'Atomique', value: 'Atomic' },
  { label: 'Information', value: 'Information' },
]

function formatId(id: string): string {
  return id
    .replace(/^(tech|extract|smelt|make|pump|power|milestone|launch|recycle|condense|reprocess|encapsulate)_/, '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

// Code couleur visuel pour chaque fiole de science
function getScienceColorClass(packId: string): string {
  switch (packId) {
    case 'science_pack_red': return 'text-red-400 border-red-500/30 bg-red-500/10'
    case 'science_pack_green': return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
    case 'science_pack_blue': return 'text-sky-400 border-sky-500/30 bg-sky-500/10'
    case 'science_pack_purple': return 'text-purple-400 border-purple-500/30 bg-purple-500/10'
    case 'science_pack_yellow': return 'text-amber-400 border-amber-500/30 bg-amber-500/10'
    case 'science_pack_white': return 'text-slate-100 border-slate-400/40 bg-slate-100/10'
    default: return 'text-slate-300 border-slate-700 bg-slate-800'
  }
}

function formatPackShort(packId: string): string {
  return packId.replace('science_pack_', '').toUpperCase()
}

// Technologie actuellement en cours de recherche
const activeTech = computed(() => {
  return factory.activeTechId ? TECHS_MAP.get(factory.activeTechId) || null : null
})

// Liste filtrée des technologies
const filteredTechs = computed(() => {
  if (selectedEra.value === 'all') return gameData.technologies
  return gameData.technologies.filter(t => t.era === selectedEra.value)
})

// État d'une technologie : 'unlocked' | 'active' | 'available' | 'locked'
function getTechState(tech: TechnologyDef): 'unlocked' | 'active' | 'available' | 'locked' {
  if (factory.unlockedTechs.includes(tech.id)) return 'unlocked'
  if (factory.activeTechId === tech.id) return 'active'
  const prereqsMet = tech.prerequisites.every(p => factory.unlockedTechs.includes(p))
  return prereqsMet ? 'available' : 'locked'
}

// Calcul du pourcentage global de complétion d'une technologie
function getTechProgressPercent(tech: TechnologyDef): number {
  if (factory.unlockedTechs.includes(tech.id)) return 100
  const prog = factory.techProgress[tech.id] || {}
  let totalRequired = 0
  let totalInvested = 0

  for (const [packId, req] of Object.entries(tech.cost)) {
    totalRequired += req
    totalInvested += Math.min(req, prog[packId] || 0)
  }
  return totalRequired > 0 ? Math.round((totalInvested / totalRequired) * 100) : 0
}
</script>

<template>
  <div class="space-y-4 pb-4">
    <!-- SECTION 1 : QUARTIER CAMPUS (LABORATOIRES) -->
    <section class="bg-slate-900 border border-slate-800 rounded-xl p-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-graduation-cap" class="w-4 h-4 text-sky-400" />
            <h2 class="text-sm font-bold text-slate-100">
              Quartier Campus
            </h2>
          </div>
          <p class="text-xs text-slate-400 mt-1 tabular-nums">
            Laboratoires : <span class="text-sky-400 font-bold">{{ factory.builtMachines.campus_lab || 0 }}</span>
            • Vitesse : <span class="text-emerald-400 font-mono">{{ ((factory.builtMachines.campus_lab || 0) * factory.powerStats.efficiency).toFixed(1) }} fiole/s</span>
          </p>
          <p class="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Consommation : {{ (factory.builtMachines.campus_lab || 0) * labDef.power_mw }} MW ({{ labDef.power_mw }} MW / labo)
          </p>
        </div>

        <UButton
          size="xs"
          color="info"
          variant="soft"
          icon="i-lucide-plus"
          :disabled="!factory.canAfford(labDef.cost)"
          @click="factory.buildMachine('campus_lab')"
        >
          Labo
        </UButton>
      </div>

      <!-- Coût du prochain laboratoire -->
      <div class="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center gap-1.5 flex-wrap">
        <span class="text-[10px] text-slate-500 uppercase">Coût +1 Labo :</span>
        <span
          v-for="(qty, itemId) in labDef.cost"
          :key="itemId"
          class="text-[10px] px-1.5 py-0.5 rounded bg-slate-950 tabular-nums"
          :class="(factory.inventory[itemId] || 0) >= qty ? 'text-slate-300' : 'text-red-400'"
        >
          {{ qty }} {{ formatId(String(itemId)) }}
        </span>
      </div>
    </section>

    <!-- SECTION 2 : RECHERCHE EN COURS -->
    <section
      v-if="activeTech"
      class="bg-sky-950/30 border border-sky-500/40 rounded-xl p-3 space-y-2.5"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="relative flex h-2 w-2">
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
            <span class="relative inline-flex rounded-full h-2 w-2 bg-sky-500" />
          </span>
          <h3 class="text-xs font-bold uppercase tracking-wider text-sky-300">
            Recherche active : {{ formatId(activeTech.id) }}
          </h3>
        </div>
        <span class="text-xs font-bold tabular-nums text-sky-400">
          {{ getTechProgressPercent(activeTech) }}%
        </span>
      </div>

      <UProgress
        :model-value="getTechProgressPercent(activeTech)"
        color="info"
        size="sm"
      />

      <!-- Détail des fioles requises pour la recherche active -->
      <div class="grid grid-cols-2 gap-1.5 pt-1">
        <div
          v-for="(reqQty, packId) in activeTech.cost"
          :key="packId"
          class="flex items-center justify-between px-2 py-1 rounded border text-[11px] tabular-nums"
          :class="getScienceColorClass(String(packId))"
        >
          <span class="font-semibold">{{ formatPackShort(String(packId)) }}</span>
          <span>
            {{ Math.floor(factory.techProgress[activeTech.id]?.[packId] || 0) }} / {{ reqQty }}
          </span>
        </div>
      </div>
    </section>

    <!-- SECTION 3 : FILTRE PAR ÈRE -->
    <div class="overflow-x-auto">
      <UTabs
        v-model="selectedEra"
        :items="eraTabs"
        orientation="horizontal"
        :content="false"
        size="xs"
        color="info"
      />
    </div>

    <!-- SECTION 4 : LISTE DES TECHNOLOGIES -->
    <div class="space-y-2.5">
      <div
        v-for="tech in filteredTechs"
        :key="tech.id"
        class="border rounded-xl p-3 transition-all"
        :class="{
          'bg-emerald-950/15 border-emerald-800/50': getTechState(tech) === 'unlocked',
          'bg-sky-950/25 border-sky-500/60': getTechState(tech) === 'active',
          'bg-slate-900 border-amber-500/40': getTechState(tech) === 'available',
          'bg-slate-900/40 border-slate-800/60 opacity-60': getTechState(tech) === 'locked',
        }"
      >
        <!-- En-tête de la technologie -->
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-sm font-bold text-slate-100">
                {{ formatId(tech.id) }}
              </h4>
              <UBadge
                v-if="getTechState(tech) === 'unlocked'"
                color="success"
                variant="subtle"
                size="xs"
              >
                Recherchée
              </UBadge>
              <UBadge
                v-else-if="getTechState(tech) === 'active'"
                color="info"
                variant="subtle"
                size="xs"
              >
                En cours
              </UBadge>
              <UBadge
                v-else-if="getTechState(tech) === 'locked'"
                color="neutral"
                variant="subtle"
                size="xs"
              >
                Verrouillée
              </UBadge>
            </div>
            <p class="text-[11px] text-slate-400 mt-0.5">
              Ère : {{ tech.era }}
            </p>
          </div>

          <!-- Bouton d'action -->
          <UButton
            v-if="getTechState(tech) === 'available'"
            size="xs"
            color="warning"
            variant="solid"
            icon="i-lucide-flask-conical"
            @click="factory.selectTechnology(tech.id)"
          >
            Rechercher
          </UButton>
        </div>

        <!-- Prérequis (si verrouillée) -->
        <div v-if="tech.prerequisites.length > 0 && getTechState(tech) === 'locked'" class="mt-2 text-[11px] text-slate-400">
          Requiert :
          <span
            v-for="(preId, idx) in tech.prerequisites"
            :key="preId"
            :class="factory.unlockedTechs.includes(preId) ? 'text-emerald-400' : 'text-red-400'"
          >
            {{ formatId(preId) }}{{ idx < tech.prerequisites.length - 1 ? ', ' : '' }}
          </span>
        </div>

        <!-- Coût en fioles de science -->
        <div class="mt-2.5 flex flex-wrap gap-1.5">
          <span
            v-for="(qty, packId) in tech.cost"
            :key="packId"
            class="text-[10px] font-semibold px-2 py-0.5 rounded border tabular-nums"
            :class="getScienceColorClass(String(packId))"
          >
            {{ qty }} {{ formatPackShort(String(packId)) }}
          </span>
        </div>

        <!-- Déblocages (Machines, Logistique, Recettes) -->
        <div class="mt-2.5 pt-2 border-t border-slate-800/70 flex flex-wrap gap-1">
          <span
            v-for="mId in tech.unlocks.machines"
            :key="mId"
            class="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20"
          >
            + {{ formatId(mId) }}
          </span>
          <span
            v-for="lId in tech.unlocks.logistics"
            :key="lId"
            class="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
          >
            + {{ formatId(lId) }}
          </span>
          <span
            v-for="rId in tech.unlocks.recipes"
            :key="rId"
            class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300"
          >
            {{ formatId(rId) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
