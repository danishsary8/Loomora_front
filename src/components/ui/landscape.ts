import { useSyncExternalStore } from 'react'

export const scenes = ['auto', 'dawn', 'day', 'dusk', 'night'] as const
export type Scene = (typeof scenes)[number]

export function resolveScene(choice: Scene, hour: number) {
  if (choice !== 'auto') return choice
  if (hour < 5 || hour >= 20) return 'night'
  if (hour < 10) return 'dawn'
  return hour < 17 ? 'day' : 'dusk'
}

const key = 'loomora.landscape'
let temporary: Scene | undefined
function read(): Scene {
  if (temporary) return temporary
  try {
    const stored = localStorage.getItem(key)
    return scenes.find((value) => value === stored) ?? 'auto'
  } catch {
    return 'auto'
  }
}
function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  window.addEventListener(key, update)
  return () => {
    window.removeEventListener('storage', update)
    window.removeEventListener(key, update)
  }
}
export function useScene() {
  return useSyncExternalStore(subscribe, read)
}
export function chooseScene(value: Scene) {
  try {
    localStorage.setItem(key, value)
    temporary = undefined
  } catch {
    temporary = value
  }
  window.dispatchEvent(new Event(key))
}
