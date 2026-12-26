import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Session } from '../domain/planning/session'
import type { Tempo } from '../domain/planning/schedule'
import type { Recipe } from '../domain/recipe/schema'
import type { ShoppingEntry } from '../domain/shopping/shopping'

/** Biblioteksposten: den personliga versionen plus det som bara är ditt. */
export interface LibraryRecipe {
  id: string
  recipe: Recipe
  notes: string
  favorite: boolean
  /** true när receptets innehåll skiljer sig från originalet genom egen redigering. */
  edited: boolean
  addedAt: string
  fingerprint: string
  /** Nytt värde varje gång receptets innehåll skrivs. Nyckel för sökindexets cache. */
  rev: string
}
export interface OriginalSnapshot {
  id: string
  recipe: Recipe
}
/** Bilddata som ArrayBuffer, vilket är mer tillförlitligt än Blob i äldre Safari. */
export interface StoredImage {
  recipeId: string
  imageId: string
  mime: string
  data: ArrayBuffer
  thumb: ArrayBuffer | null
  thumbMime: string | null
}
export interface Collection {
  id: string
  name: string
  recipeIds: string[]
  order: number
  createdAt: string
}
export interface Settings {
  id: 'settings'
  servings: number
  tempo: Tempo
  staples: string[]
  sound: boolean
  vibrate: boolean
  sort: 'title' | 'added' | 'time' | 'price' | 'protein'
  lastBackupAt: string | null
  /** Återkommande varor som visas i "Har du det här?" före varje handling. */
  shoppingReminders: string[]
  /** true medan inköpslistan används som checklista i butiken. */
  shoppingActive: boolean
}
export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  servings: 0,
  tempo: 'normal',
  staples: [],
  sound: true,
  vibrate: true,
  sort: 'title',
  lastBackupAt: null,
  shoppingReminders: ['Toalettpapper', 'Hushållspapper', 'Diskmedel', 'Tvättmedel', 'Tandkräm', 'Soppåsar', 'Mjölk', 'Bröd', 'Kaffe'],
  shoppingActive: false,
}

export class ReceptDb extends Dexie {
  recipes!: EntityTable<LibraryRecipe, 'id'>
  originals!: EntityTable<OriginalSnapshot, 'id'>
  images!: Table<StoredImage, [string, string]>
  collections!: EntityTable<Collection, 'id'>
  shopping!: EntityTable<ShoppingEntry, 'id'>
  sessions!: EntityTable<Session, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'receptapp') {
    super(name)
    /*
     * Migreringar: lägg till this.version(2).stores(...).upgrade(...) under den här raden.
     * Ändra aldrig en version som redan har släppts, och rensa aldrig användardata.
     */
    this.version(1).stores({
      recipes: 'id, addedAt, fingerprint',
      originals: 'id',
      images: '[recipeId+imageId], recipeId',
      collections: 'id, order',
      shopping: 'id, batchId',
      sessions: 'id',
      settings: 'id',
    })
  }
}

export const db = new ReceptDb()

/** Begripligt svenskt fel i stället för databasens egna meddelanden. */
export function storageMessage(e: unknown): string {
  const err = e as { name?: string; message?: string; inner?: { name?: string } }
  if (err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError')
    return 'Lagringsutrymmet på enheten räcker inte. Inget har ändrats. Ta bort bilder eller frigör utrymme och försök igen.'
  if (err?.name === 'UserError') return err.message ?? 'Något gick fel.'
  return `Det gick inte att spara. Inget har ändrats. (${err?.name ?? 'okänt fel'})`
}

export class UserError extends Error {
  name = 'UserError'
}
