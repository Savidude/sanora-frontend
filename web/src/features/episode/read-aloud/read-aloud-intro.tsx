import { Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { markSeen } from './first-use'

type ReadAloudIntroProps = {
  open: boolean
  /** Starts reading. Called from the tap on "Allow microphone", so the browser lets it ask for the microphone. */
  onAllow: () => void
  onClose: () => void
}

/**
 * Shown before the browser's own microphone question, the first time: what
 * listening is for, and what happens to the voice.
 */
export function ReadAloudIntro({ open, onAllow, onClose }: ReadAloudIntroProps) {
  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent className="items-center px-6 pt-6 pb-6 text-center">
        <span className="flex size-14 items-center justify-center rounded-full border border-container-blue-soft bg-container-blue-subtle text-primary-container">
          <Mic className="size-6.5" aria-hidden />
        </span>
        <SheetTitle className="mt-4 text-headline-md text-text-headline">Read this scene aloud</SheetTitle>
        <SheetDescription className="mt-2 text-body-md text-text-muted">
          Sanora listens while you read and lights up each word as you say it. Speech is handled by your browser’s speech service. Sanora never records or stores your voice.
        </SheetDescription>
        <Button
          className="mt-6 w-full"
          onClick={() => {
            markSeen('intro')
            onAllow()
          }}
        >
          Allow microphone
        </Button>
        <Button variant="ghost" className="mt-1 w-full" onClick={onClose}>
          Not now
        </Button>
        <p className="mt-1 text-label-md font-normal text-text-muted">Your browser will ask for permission next.</p>
      </SheetContent>
    </Sheet>
  )
}
