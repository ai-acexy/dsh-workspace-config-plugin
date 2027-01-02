export const clamp = (value, max = 1) => Math.min(max, Math.max(0, value))
export const rand = (min, max) => min + Math.random() * (max - min)
export const pick = items => items[Math.floor(Math.random() * items.length)]
