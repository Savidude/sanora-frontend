import { CircleQuestionMark, X } from 'lucide-react'
import { useId, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { levelPercent, xpToNextLevel } from './level'
import { LevelRing } from './level-ring'
import type { XpTotal } from './types'

const iconButton =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-primary-container/30'

/** The learner's level in the page header. Opens its details. */
export function LevelIndicator({ xp }: { xp: XpTotal }) {
  const [open, setOpen] = useState(false)
  const { level } = xp

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Level ${level.number}, ${level.xp_into_level} of ${level.xp_for_next_level} XP. Show details`}
        onClick={() => setOpen(true)}
        className={iconButton}
      >
        <LevelRing percent={levelPercent(level)} size={36} thickness={3.5}>
          <span className="text-body-md font-extrabold text-primary">{level.number}</span>
        </LevelRing>
      </button>
      <LevelSheet xp={xp} open={open} onOpenChange={setOpen} />
    </>
  )
}

function LevelSheet({ xp: { total, level }, open, onOpenChange }: { xp: XpTotal; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <div className="flex flex-col gap-space-md px-5 pt-space-sm pb-space-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <SheetTitle className="text-headline-md text-text-headline">Your level</SheetTitle>
              <HowToEarn />
            </div>
            <SheetClose aria-label="Close" className={`${iconButton} -mr-2.5 text-text-muted hover:text-text-headline`}>
              <X className="size-5.5" aria-hidden />
            </SheetClose>
          </div>
          <div className="flex items-center gap-5.5">
            <LevelRing percent={levelPercent(level)} size={124} thickness={10}>
              <span className="flex flex-col items-center">
                <span className="text-label-md text-text-muted">Level</span>
                <span className="text-[44px] leading-[46px] font-extrabold tracking-tight text-text-headline">{level.number}</span>
              </span>
            </LevelRing>
            <div className="flex min-w-0 flex-col gap-space-xs">
              <p className="text-headline-lg text-text-headline">{xpToNextLevel(level)} XP to go</p>
              <SheetDescription className="text-body-md text-balance text-text-muted">
                {level.xp_into_level} of {level.xp_for_next_level} XP to level {level.number + 1}
              </SheetDescription>
              <p className="text-body-md text-text-muted">{total} XP in total</p>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

// The rules themselves are the backend's (`v1/service/xp/rules.py`); keep these in step with them.
const WAYS_TO_EARN = [
  { title: 'Longer replies', detail: 'Up to 12 different words in a message count.' },
  { title: 'Fewer mistakes', detail: 'A correct message earns 2 XP a word. Mistakes lower it.' },
  { title: 'Reading aloud', detail: 'Read a scene to the end for 1 XP per 4 words, up to 10.' },
  { title: 'Replays', detail: 'A story earns XP again when you answer it differently.' },
]

function HowToEarn() {
  const titleId = useId()
  return (
    <Popover>
      <PopoverTrigger aria-label="How you earn XP" className={`${iconButton} text-primary`}>
        <CircleQuestionMark className="size-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="top" aria-labelledby={titleId}>
        <h3 id={titleId} className="text-body-lg font-bold text-text-headline">
          How you earn XP
        </h3>
        <dl className="mt-2.5 flex flex-col gap-3">
          {WAYS_TO_EARN.map(({ title, detail }) => (
            <div key={title}>
              <dt className="text-body-md font-bold text-text-headline">{title}</dt>
              <dd className="text-bilingual-subtext font-normal text-text-muted">{detail}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  )
}
