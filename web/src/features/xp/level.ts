import type { XpLevel } from './types'

/** How far through the level the learner is, 0–100. */
export function levelPercent({ xp_into_level, xp_for_next_level }: XpLevel) {
  return xp_for_next_level > 0 ? Math.min(100, (xp_into_level / xp_for_next_level) * 100) : 0
}

export const xpToNextLevel = ({ xp_into_level, xp_for_next_level }: XpLevel) => Math.max(0, xp_for_next_level - xp_into_level)
