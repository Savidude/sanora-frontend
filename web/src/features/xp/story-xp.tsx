import { useQuery } from '@tanstack/react-query'
import { xpQuery } from './api'
import { levelPercent, xpToNextLevel } from './level'
import { LevelRing } from './level-ring'
import { useLevelUp } from './level-up'

/**
 * What a finished story earned, for its closing card. The level is shown only
 * when the story was `justPlayed`: beside an old story's XP it would suggest the
 * two belong together.
 */
export function StoryXp({ earned, justPlayed }: { earned: number; justPlayed: boolean }) {
  const { data } = useQuery({ ...xpQuery(), enabled: justPlayed })
  const level = justPlayed ? data?.level : undefined
  const { leveledUp } = useLevelUp(level?.number)

  if (earned === 0 && !level) return null
  const percent = level ? levelPercent(level) : 0
  // The part of the bar this story added. After a level-up it starts afresh, so none is marked.
  const added = level && !leveledUp ? (Math.min(earned, level.xp_into_level) / level.xp_for_next_level) * 100 : 0

  return (
    <div className="my-space-sm flex w-full flex-col gap-2.5 border-t border-border-subtle pt-space-md text-left">
      {leveledUp && level ? (
        <div className="flex items-center gap-space-md rounded-md border border-container-blue-soft bg-container-blue-subtle p-3.5">
          <LevelRing percent={100} size={60} thickness={5} animated>
            <span className="block text-[28px] leading-none font-extrabold tracking-tight text-primary">{level.number}</span>
          </LevelRing>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-body-lg font-bold text-text-headline">You reached level {level.number}</p>
            {earned > 0 && <p className="text-bilingual-subtext text-text-muted">+{earned} XP in this story</p>}
          </div>
        </div>
      ) : (
        earned > 0 && (
          <p className="flex items-baseline justify-between gap-space-sm">
            <span className="text-body-md font-semibold text-text-body">Earned in this story</span>
            <span className="text-headline-lg font-extrabold text-primary">+{earned} XP</span>
          </p>
        )
      )}
      {level && (
        <>
          <div
            role="progressbar"
            aria-label={`Progress to level ${level.number + 1}`}
            aria-valuemin={0}
            aria-valuemax={level.xp_for_next_level}
            aria-valuenow={level.xp_into_level}
            aria-valuetext={`${level.xp_into_level} of ${level.xp_for_next_level} XP`}
            className="flex h-2.5 overflow-hidden rounded-full bg-container-blue-soft"
          >
            <span className="bg-primary" style={{ width: `${percent - added}%` }} />
            <span className="bg-accent-electric" style={{ width: `${added}%` }} />
          </div>
          <p className="flex justify-between text-label-md text-text-muted">
            <span>Level {level.number}</span>
            <span>
              {xpToNextLevel(level)} XP to level {level.number + 1}
            </span>
          </p>
        </>
      )}
    </div>
  )
}
