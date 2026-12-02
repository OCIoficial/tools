/**
 * The only entry point to Google from Diplomator. Only files inside a `google/` folder call
 * Google's APIs or scripts; the linter (.oxlintrc.json) enforces it.
 */
import { useMemo } from 'react'
import { AuthError, missingConfig, useGoogleSession } from '../../shared/google/index.ts'
import type { PlannedSlide } from '../lib/slides.ts'
import { addSlides, choosePresentation, type Presentation, type SlidesResult } from './slides.ts'

export { AuthError, type Presentation, type SlidesResult }

export interface GoogleSlides {
  /** The Google configuration is complete (see .env.example). */
  available: boolean
  signedIn: boolean
  connecting: boolean
  signIn: () => Promise<void>
  /** Opens the Picker; null if cancelled. */
  choose: () => Promise<Presentation | null>
  add: (presentation: Presentation, slides: PlannedSlide[]) => Promise<SlidesResult>
}

export function useGoogleSlides(): GoogleSlides {
  const { signedIn, connecting, signIn, run } = useGoogleSession()
  return useMemo(
    (): GoogleSlides => ({
      available: missingConfig.length === 0,
      signedIn,
      connecting,
      signIn,
      choose: () => run(choosePresentation),
      add: (presentation, slides) => run((token) => addSlides(token, presentation.id, slides)),
    }),
    [signedIn, connecting, signIn, run],
  )
}

export const presentationUrl = (p: Presentation) => `https://docs.google.com/presentation/d/${p.id}/edit`
