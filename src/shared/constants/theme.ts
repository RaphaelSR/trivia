import type { ThemeMode } from '../types/game'

export const THEME_CATEGORIES = ['essential', 'country', 'event', 'party', 'dream', 'game', 'cinema'] as const

export type ThemeCategory = (typeof THEME_CATEGORIES)[number]

/**
 * Catálogo canônico da interface, na ordem do seletor. O id fica gravado no
 * navegador de quem escolheu o tema: nunca renomeie nem remova um deles.
 */
export const THEME_OPTIONS = [
  { id: 'light', translationKey: 'light', category: 'essential' },
  { id: 'dark', translationKey: 'dark', category: 'essential' },
  { id: 'cinema', translationKey: 'cinema', category: 'essential' },
  { id: 'retro', translationKey: 'retro', category: 'essential' },
  { id: 'matrix', translationKey: 'matrix', category: 'essential' },
  { id: 'brazil', translationKey: 'brazil', category: 'country' },
  { id: 'argentina', translationKey: 'argentina', category: 'country' },
  { id: 'portugal', translationKey: 'portugal', category: 'country' },
  { id: 'mexico', translationKey: 'mexico', category: 'country' },
  { id: 'japan', translationKey: 'japan', category: 'country' },
  { id: 'france', translationKey: 'france', category: 'country' },
  { id: 'italy', translationKey: 'italy', category: 'country' },
  { id: 'womens-cup-2027', translationKey: 'womensCup2027', category: 'event' },
  { id: 'world-cup-2026', translationKey: 'worldCup2026', category: 'event' },
  { id: 'eclipse-2027', translationKey: 'eclipse2027', category: 'event' },
  { id: 'song-festival-2027', translationKey: 'songFestival2027', category: 'event' },
  { id: 'flower-expo-2027', translationKey: 'flowerExpo2027', category: 'event' },
  { id: 'expo-belgrade-2027', translationKey: 'expoBelgrade2027', category: 'event' },
  { id: 'pan-american-2027', translationKey: 'panAmerican2027', category: 'event' },
  { id: 'athletics-2027', translationKey: 'athletics2027', category: 'event' },
  { id: 'basketball-2027', translationKey: 'basketball2027', category: 'event' },
  { id: 'rugby-2027', translationKey: 'rugby2027', category: 'event' },
  { id: 'cricket-2027', translationKey: 'cricket2027', category: 'event' },
  { id: 'carnival', translationKey: 'carnival', category: 'party' },
  { id: 'easter', translationKey: 'easter', category: 'party' },
  { id: 'sao-joao', translationKey: 'saoJoao', category: 'party' },
  { id: 'halloween', translationKey: 'halloween', category: 'party' },
  { id: 'christmas', translationKey: 'christmas', category: 'party' },
  { id: 'new-year', translationKey: 'newYear', category: 'party' },
  { id: 'kawaii', translationKey: 'kawaii', category: 'dream' },
  { id: 'storybook', translationKey: 'storybook', category: 'dream' },
  { id: 'enchanted-kingdom', translationKey: 'enchantedKingdom', category: 'dream' },
  { id: 'underwater', translationKey: 'underwater', category: 'dream' },
  { id: 'neon-city', translationKey: 'neonCity', category: 'dream' },
  { id: 'web-city', translationKey: 'webCity', category: 'game' },
  { id: 'neon-grand-prix', translationKey: 'neonGrandPrix', category: 'game' },
  { id: 'pixel-bomb-arena', translationKey: 'pixelBombArena', category: 'game' },
  { id: 'shadow-dojo', translationKey: 'shadowDojo', category: 'game' },
  { id: 'wasteland-rooftops', translationKey: 'wastelandRooftops', category: 'game' },
  { id: 'starfighter-battle', translationKey: 'starfighterBattle', category: 'game' },
  { id: 'deep-space', translationKey: 'deepSpace', category: 'cinema' },
  { id: 'midnight-cinema', translationKey: 'midnightCinema', category: 'cinema' },
  { id: 'moonlit-liner', translationKey: 'moonlitLiner', category: 'cinema' },
  { id: 'castaway-island', translationKey: 'castawayIsland', category: 'cinema' },
  { id: 'family-noir', translationKey: 'familyNoir', category: 'cinema' },
  { id: 'desert-worms', translationKey: 'desertWorms', category: 'cinema' },
  { id: 'dinosaur-island', translationKey: 'dinosaurIsland', category: 'cinema' },
  { id: 'living-moon', translationKey: 'livingMoon', category: 'cinema' },
  { id: 'giant-monsters', translationKey: 'giantMonsters', category: 'cinema' },
  { id: 'magic-school', translationKey: 'magicSchool', category: 'cinema' },
  { id: 'epic-quest', translationKey: 'epicQuest', category: 'cinema' },
  { id: 'pirate-sea', translationKey: 'pirateSea', category: 'cinema' },
  { id: 'folding-city', translationKey: 'foldingCity', category: 'cinema' },
  { id: 'black-hole', translationKey: 'blackHole', category: 'cinema' },
  { id: 'forest-spirits', translationKey: 'forestSpirits', category: 'cinema' },
  { id: 'toy-room', translationKey: 'toyRoom', category: 'cinema' },
  { id: 'ice-kingdom', translationKey: 'iceKingdom', category: 'cinema' },
  { id: 'greek-odyssey', translationKey: 'greekOdyssey', category: 'cinema' },
  { id: 'hero-league', translationKey: 'heroLeague', category: 'cinema' },
  { id: 'pink-world', translationKey: 'pinkWorld', category: 'cinema' },
] as const satisfies ReadonlyArray<{ id: ThemeMode; translationKey: string; category: ThemeCategory }>

export type ThemeOption = (typeof THEME_OPTIONS)[number]

export type ThemeTranslationKey = ThemeOption['translationKey']

export const THEME_MODES: ThemeMode[] = THEME_OPTIONS.map((option) => option.id)

export const DEFAULT_THEME_MODE: ThemeMode = 'light'

export function getDefaultThemeMode(): ThemeMode {
  return DEFAULT_THEME_MODE
}
