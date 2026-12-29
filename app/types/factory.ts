export type ItemType = 'solid' | 'fluid' | 'special'

export interface MachineDef {
  id: string
  power_mw: number // Négatif = production, Positif = consommation
  cost: Record<string, number>
}

export interface LogisticsDef {
  id: string
  category: 'belt' | 'pipe' | 'storage'
  throughput_per_second?: number
  storage_type?: 'solid' | 'fluid'
  capacity?: number
  cost: Record<string, number>
}

export interface ItemDef {
  id: string
  type: ItemType
  category: string
}

export interface TechnologyDef {
  id: string
  era: string
  prerequisites: string[]
  cost: Record<string, number>
  unlocks: {
    machines: string[]
    logistics: string[]
    recipes: string[]
  }
}

export interface RecipeDef {
  id: string
  era: string
  machines: string[]
  seconds: number
  inputs: Record<string, number>
  outputs: Record<string, number>
}

export interface GameData {
  data_version: string
  victory_condition: Record<string, number>
  machines: MachineDef[]
  logistics: LogisticsDef[]
  items: ItemDef[]
  technologies: TechnologyDef[]
  recipes: RecipeDef[]
}
