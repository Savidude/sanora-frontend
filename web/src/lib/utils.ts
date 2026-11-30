import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge the custom type scale, so `text-label-md` (a font size)
// is not mistaken for a text colour and dropped next to `text-text-muted`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'display-lg',
            'display-lg-mobile',
            'headline-lg',
            'headline-md',
            'story-narrative',
            'body-lg',
            'body-md',
            'bilingual-subtext',
            'label-md',
            'label-sm',
          ],
        },
      ],
      shadow: [{ shadow: ['layer-1', 'layer-2', 'layer-3'] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
