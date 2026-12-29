import { defineStore } from 'pinia'
import rawGameData from '~/assets/data/gameData.json'
import type { GameData, ItemDef, LogisticsDef, MachineDef, RecipeDef, TechnologyDef } from '~/types/factory'

const gameData = rawGameData as GameData

// Indexation O(1) des données statiques
const ITEMS_MAP = new Map<string, ItemDef>(gameData.items.map(i => [i.id, i]))
const MACHINES_MAP = new Map<string, MachineDef>(gameData.machines.map(m => [m.id, m]))
const LOGISTICS_MAP = new Map<string, LogisticsDef>(gameData.logistics.map(l => [l.id, l]))
const RECIPES_MAP = new Map<string, RecipeDef>(gameData.recipes.map(r => [r.id, r]))
const TECHS_MAP = new Map<string, TechnologyDef>(gameData.technologies.map(t => [t.id, t]))

export const useFactoryStore = defineStore('factory', {
  state: () => ({
    // Ressources en stock (avec kit de démarrage pour poser les premières machines)
    inventory: {
      iron_ingot: 40,
      copper_ingot: 20,
      stone: 40,
    } as Record<string, number>,

    // Bâtiments construits (Total possédé)
    builtMachines: {
      miner: 1,
      smelter: 1,
      assembler_t1: 1,
      campus_lab: 1,
    } as Record<string, number>,

    // Infrastructure logistique construite
    builtLogistics: {
      storage_crate: 1,
      conveyor_belt_t1: 1,
      pipe_t1: 1,
    } as Record<string, number>,

    // Affectation : nombre de machines assignées à chaque recette
    activeRecipes: {
      extract_iron: 1,
      smelt_iron: 1,
    } as Record<string, number>,

    // Progression technologique
    unlockedTechs: ['tech_mining'] as string[],
    activeTechId: 'tech_engineering' as string | null,
    techProgress: {} as Record<string, Record<string, number>>, // techId -> { science_pack_red: 12 }

    // Métriques temps réel pour l'UI (calculées à chaque tick)
    netRates: {} as Record<string, number>, // itemId -> delta/sec
    powerStats: { produced: 0, consumed: 0, efficiency: 1 },
    logisticsStats: {
      solidThroughput: 0,
      solidMaxThroughput: 15,
      solidEfficiency: 1,
      fluidThroughput: 0,
      fluidMaxThroughput: 300,
      fluidEfficiency: 1,
    },

    lastTickTimestamp: Date.now(),
    isVictoryAchieved: false,
  }),

  getters: {
    // Capacité maximale de stockage (Solides / Fluides)
    maxStorage(): { solid: number; fluid: number } {
      let solid = 500 // Stockage de base du quartier général
      let fluid = 1000
      for (const [id, count] of Object.entries(this.builtLogistics)) {
        const def = LOGISTICS_MAP.get(id)
        if (def?.category === 'storage' && def.capacity) {
          if (def.storage_type === 'solid') solid += def.capacity * count
          if (def.storage_type === 'fluid') fluid += def.capacity * count
        }
      }
      return { solid, fluid }
    },

    // Débit maximal des convoyeurs et tuyaux (items/s et L/s)
    maxLogisticsThroughput(): { solid: number; fluid: number } {
      let solid = 0
      let fluid = 0
      for (const [id, count] of Object.entries(this.builtLogistics)) {
        const def = LOGISTICS_MAP.get(id)
        if (def?.category === 'belt' && def.throughput_per_second) {
          solid += def.throughput_per_second * count
        }
        if (def?.category === 'pipe' && def.throughput_per_second) {
          fluid += def.throughput_per_second * count
        }
      }
      return { solid, fluid }
    },

    // Machines disponibles (non encore assignées à une recette)
    idleMachines(): Record<string, number> {
      const idle: Record<string, number> = { ...this.builtMachines }
      for (const [recipeId, count] of Object.entries(this.activeRecipes)) {
        const recipe = RECIPES_MAP.get(recipeId)
        if (recipe && recipe.machines.length > 0) {
          const machineId = recipe.machines[0]
          idle[machineId] = (idle[machineId] || 0) - count
        }
      }
      return idle
    },

    // Listes des éléments débloqués par les technologies
    unlockedRecipes(): RecipeDef[] {
      const ids = new Set<string>()
      this.unlockedTechs.forEach(tId => TECHS_MAP.get(tId)?.unlocks.recipes.forEach(r => ids.add(r)))
      return Array.from(ids).map(id => RECIPES_MAP.get(id)!).filter(Boolean)
    },

    unlockedMachines(): MachineDef[] {
      const ids = new Set<string>()
      this.unlockedTechs.forEach(tId => TECHS_MAP.get(tId)?.unlocks.machines.forEach(m => ids.add(m)))
      return Array.from(ids).map(id => MACHINES_MAP.get(id)!).filter(Boolean)
    },

    unlockedLogistics(): LogisticsDef[] {
      const ids = new Set<string>()
      this.unlockedTechs.forEach(tId => TECHS_MAP.get(tId)?.unlocks.logistics.forEach(l => ids.add(l)))
      return Array.from(ids).map(id => LOGISTICS_MAP.get(id)!).filter(Boolean)
    },
  },

  actions: {
    // --- CONSTRUCTION & AFFECTATION ---

    canAfford(cost: Record<string, number>): boolean {
      return Object.entries(cost).every(([itemId, qty]) => (this.inventory[itemId] || 0) >= qty)
    },

    payCost(cost: Record<string, number>) {
      for (const [itemId, qty] of Object.entries(cost)) {
        this.inventory[itemId] = Math.max(0, (this.inventory[itemId] || 0) - qty)
      }
    },

    buildMachine(machineId: string): boolean {
      const def = MACHINES_MAP.get(machineId)
      if (!def || !this.canAfford(def.cost)) return false
      this.payCost(def.cost)
      this.builtMachines[machineId] = (this.builtMachines[machineId] || 0) + 1
      return true
    },

    buildLogistics(logisticsId: string): boolean {
      const def = LOGISTICS_MAP.get(logisticsId)
      if (!def || !this.canAfford(def.cost)) return false
      this.payCost(def.cost)
      this.builtLogistics[logisticsId] = (this.builtLogistics[logisticsId] || 0) + 1
      return true
    },

    assignRecipe(recipeId: string, delta: number) {
      const recipe = RECIPES_MAP.get(recipeId)
      if (!recipe) return
      const machineId = recipe.machines[0]
      const current = this.activeRecipes[recipeId] || 0

      if (delta > 0) {
        const available = this.idleMachines[machineId] || 0
        const toAdd = Math.min(delta, available)
        if (toAdd > 0) this.activeRecipes[recipeId] = current + toAdd
      } else if (delta < 0) {
        this.activeRecipes[recipeId] = Math.max(0, current + delta)
      }
    },

    selectTechnology(techId: string) {
      const tech = TECHS_MAP.get(techId)
      if (!tech || this.unlockedTechs.includes(techId)) return
      const prereqsMet = tech.prerequisites.every(p => this.unlockedTechs.includes(p))
      if (prereqsMet) {
        this.activeTechId = techId
      }
    },

    // --- MOTEUR DE SIMULATION (TICK) ---

    tick(deltaSeconds: number) {
      if (deltaSeconds <= 0) return

      // 1. Calcul du bilan électrique (MW)
      let producedMW = 10 // Petit générateur auxiliaire de base (10 MW) pour amorcer la partie
      let consumedMW = 0

      // Consommation des recettes actives
      for (const [recipeId, count] of Object.entries(this.activeRecipes)) {
        if (count <= 0) continue
        const recipe = RECIPES_MAP.get(recipeId)
        const machine = recipe ? MACHINES_MAP.get(recipe.machines[0]) : null
        if (!machine) continue

        if (machine.power_mw < 0) producedMW += Math.abs(machine.power_mw) * count
        else consumedMW += machine.power_mw * count
      }

      // Consommation des laboratoires (Campus)
      const activeLabs = this.activeTechId ? (this.builtMachines.campus_lab || 0) : 0
      const labDef = MACHINES_MAP.get('campus_lab')
      if (activeLabs > 0 && labDef) {
        consumedMW += labDef.power_mw * activeLabs
      }

      const powerEfficiency = consumedMW > 0 ? Math.min(1, producedMW / consumedMW) : 1
      this.powerStats = { produced: producedMW, consumed: consumedMW, efficiency: powerEfficiency }

      // 2. Calcul de la charge logistique théorique (items/s et L/s déplacés)
      let solidMovedPerSec = 0
      let fluidMovedPerSec = 0

      for (const [recipeId, count] of Object.entries(this.activeRecipes)) {
        if (count <= 0) continue
        const recipe = RECIPES_MAP.get(recipeId)
        if (!recipe) continue

        const cyclesPerSec = (count / recipe.seconds) * powerEfficiency
        for (const [itemId, qty] of Object.entries(recipe.outputs)) {
          const item = ITEMS_MAP.get(itemId)
          if (item?.type === 'solid') solidMovedPerSec += qty * cyclesPerSec
          if (item?.type === 'fluid') fluidMovedPerSec += qty * cyclesPerSec
        }
      }

      const maxThroughput = this.maxLogisticsThroughput
      const solidEfficiency = solidMovedPerSec > 0 ? Math.min(1, maxThroughput.solid / solidMovedPerSec) : 1
      const fluidEfficiency = fluidMovedPerSec > 0 ? Math.min(1, maxThroughput.fluid / fluidMovedPerSec) : 1

      this.logisticsStats = {
        solidThroughput: solidMovedPerSec,
        solidMaxThroughput: maxThroughput.solid,
        solidEfficiency,
        fluidThroughput: fluidMovedPerSec,
        fluidMaxThroughput: maxThroughput.fluid,
        fluidEfficiency,
      }

      // 3. Exécution de la production pour chaque recette
      const rates: Record<string, number> = {}
      const storageCaps = this.maxStorage

      for (const [recipeId, count] of Object.entries(this.activeRecipes)) {
        if (count <= 0) continue
        const recipe = RECIPES_MAP.get(recipeId)
        if (!recipe) continue

        const machine = MACHINES_MAP.get(recipe.machines[0])
        const isGenerator = (machine?.power_mw || 0) < 0

        // Un générateur n'est pas bridé par le manque d'électricité (sinon dead-lock énergétique)
        const basePowerFactor = isGenerator ? 1 : powerEfficiency

        // Déterminer si la recette produit des solides ou des fluides pour appliquer le bridage logistique
        let logisticsFactor = 1
        for (const outId of Object.keys(recipe.outputs)) {
          const type = ITEMS_MAP.get(outId)?.type
if (type === 'solid') logisticsFactor = Math.min(logisticsFactor, solidEfficiency)
if (type === 'fluid') logisticsFactor = Math.min(logisticsFactor, fluidEfficiency)
}
let desiredCycles = (count / recipe.seconds) * deltaSeconds * basePowerFactor * logisticsFactor
// Limiter par les intrants disponibles en stock
for (const [inId, qty] of Object.entries(recipe.inputs)) {
const available = this.inventory[inId] || 0
desiredCycles = Math.min(desiredCycles, available / qty)
}
// Limiter par l'espace de stockage disponible en sortie
for (const [outId, qty] of Object.entries(recipe.outputs)) {
const item = ITEMS_MAP.get(outId)
if (!item || item.type === 'special') continue
const cap = item.type === 'fluid' ? storageCaps.fluid : storageCaps.solid
const currentStock = this.inventory[outId] || 0
const freeSpace = Math.max(0, cap - currentStock)
desiredCycles = Math.min(desiredCycles, freeSpace / qty)
}
if (desiredCycles <= 0) continue
// Consommer les intrants
for (const [inId, qty] of Object.entries(recipe.inputs)) {
const consumed = qty * desiredCycles
this.inventory[inId] = (this.inventory[inId] || 0) - consumed
rates[inId] = (rates[inId] || 0) - consumed / deltaSeconds
}
// Produire les extrants
for (const [outId, qty] of Object.entries(recipe.outputs)) {
const produced = qty * desiredCycles
this.inventory[outId] = (this.inventory[outId] || 0) + produced
rates[outId] = (rates[outId] || 0) + produced / deltaSeconds
// Vérification condition de victoire
if (outId === 'martian_colony_victory' && this.inventory[outId] >= 1) {
this.isVictoryAchieved = true
}
}
}
// 4. Avancement de la recherche scientifique (Campus)
if (this.activeTechId && activeLabs > 0) {
const tech = TECHS_MAP.get(this.activeTechId)
if (tech) {
if (!this.techProgress[tech.id]) this.techProgress[tech.id] = {}
const progress = this.techProgress[tech.id]
const researchRate = activeLabs * deltaSeconds * powerEfficiency // 1 fiole/s par labo
let allCompleted = true
for (const [packId, requiredQty] of Object.entries(tech.cost)) {
const currentInvested = progress[packId] || 0
if (currentInvested < requiredQty) {
allCompleted = false
const remaining = requiredQty - currentInvested
const availablePacks = this.inventory[packId] || 0
const toConsume = Math.min(researchRate, remaining, availablePacks)
if (toConsume > 0) {
this.inventory[packId] = availablePacks - toConsume
progress[packId] = currentInvested + toConsume
rates[packId] = (rates[packId] || 0) - toConsume / deltaSeconds
}
if ((progress[packId] || 0) < requiredQty) {
allCompleted = false
}
}
}
if (allCompleted) {
this.unlockedTechs.push(tech.id)
this.activeTechId = null
}
}
}
this.netRates = rates
this.lastTickTimestamp = Date.now()
},
// Rattrapage hors-ligne plafonné à 4 heures (14 400 s) par pas de 10 s pour garder les ratios justes
processOfflineProgress() {
const now = Date.now()
const elapsedSeconds = Math.min(14400, (now - this.lastTickTimestamp) / 1000)
if (elapsedSeconds < 5) return
const step = 10
let remaining = elapsedSeconds
while (remaining > 0) {
const dt = Math.min(step, remaining)
this.tick(dt)
remaining -= dt
}
},
},
})