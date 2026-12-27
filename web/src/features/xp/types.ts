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

/** What one reply (`xp` on `advance`) or reading earned, with the total and level after it. */
export type XpAward = XpTotal & {
  earned: number
  leveled_up: boolean
}

/** Response of `POST /api/v1/daily/chat/read-aloud`: what a reading added, 0 unless it beat earlier ones. */
export type ReadingAward = XpAward & {
  /** All that reading this scene has earned in the session. */
  scene_xp: number
}
