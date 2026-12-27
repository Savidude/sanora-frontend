/** Shapes for XP and levels, mirroring the messaging API (see `samples/openapi.json`). */

/** A level and the progress towards the next one. The backend works it out from the total. */
export type XpLevel = {
  number: number
  xp_into_level: number
  xp_for_next_level: number
}

/** Response of `GET /api/v1/xp`: everything the learner has earned. */
export type XpTotal = {
  total: number
  level: XpLevel
}

/** What one reply earned (`xp` on `advance`), with the total and level after it. */
export type XpAward = XpTotal & {
  earned: number
  leveled_up: boolean
}
