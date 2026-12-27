import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Button } from '@/components/ui/button'
import { xpToNextLevel } from './level'
import { LevelRing } from './level-ring'
import type { XpLevel } from './types'

/** Congratulates the learner on a new level, back on the calendar. */
export function LevelUpPopup({ level, onClose }: { level: XpLevel; onClose: () => void }) {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-text-headline/45 motion-safe:animate-fade-in" />
        <DialogPrimitive.Content className="fixed inset-0 z-50 m-auto flex h-fit w-75 max-w-[calc(100%-2rem)] flex-col items-center rounded-xl bg-surface-pure px-space-lg pt-space-xl pb-space-lg text-center shadow-layer-3 outline-none motion-safe:animate-sheet-in">
          <LevelRing percent={100} size={128} thickness={10} animated>
            <span className="block text-[64px] leading-none font-extrabold tracking-tight text-primary">{level.number}</span>
          </LevelRing>
          <DialogPrimitive.Title className="mt-5 text-headline-lg text-text-headline">You reached level {level.number}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-space-xs text-body-md text-text-muted">
            {xpToNextLevel(level)} XP to level {level.number + 1}
          </DialogPrimitive.Description>
          <Button className="mt-5.5 w-full" onClick={onClose}>
            Continue
          </Button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
