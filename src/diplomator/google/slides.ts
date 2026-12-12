import { AuthError, loadPicker, pick } from '../../shared/google/index.ts'
import {
  FRAME_BOX,
  FRAME_COLOR,
  HEADER_BOX,
  HEADER_COLOR,
  slideTitle,
  TITLE_BOX,
  TITLE_FONT,
  TITLE_SIZE,
  winnerBoxes,
  type Box,
  type PlannedSlide,
} from '../lib/slides.ts'

export interface Presentation {
  id: string
  name: string
}

export interface SlidesResult {
  added: number
  /** Slides added by an earlier run, deleted before adding the new ones. */
  removed: number
}

/**
 * Every slide Diplomator creates has an id with this prefix, so the next run finds and replaces
 * them. Slides made by hand (or duplicated from a generated one) have other ids.
 */
export const GENERATED_PREFIX = 'diplomator_'

/** Rate limits and transient server errors, worth retrying. */
const RETRYABLE = new Set([429, 500, 502, 503, 504])
const MAX_ATTEMPTS = 4
const EMU_PER_PT = 12700

/**
 * Chooses a presentation. With the drive.file scope, choosing it in the Picker is what gives the
 * app access to edit it.
 */
export async function choosePresentation(token: string): Promise<Presentation | null> {
  await loadPicker()
  const view = new google.picker.DocsView(google.picker.ViewId.PRESENTATIONS).setMode(google.picker.DocsViewMode.LIST)
  const file = await pick(token, 'Choose the presentation of the ceremony', view)
  return file && { id: file.id, name: file.name }
}

async function call<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    })
    if (response.ok) return (await response.json()) as T
    if (response.status === 401) throw new AuthError('Your Google session expired. Sign in again.')
    if (!RETRYABLE.has(response.status) || attempt === MAX_ATTEMPTS) {
      const error = await response.json().catch(() => null)
      throw new Error(error?.error?.message ?? `Google Slides error ${response.status}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 500))
  }
}

interface Dimension {
  magnitude?: number
}

interface Layout {
  objectId: string
  layoutProperties?: { name?: string; displayName?: string; masterObjectId?: string }
  pageElements?: unknown[]
}

interface PresentationData {
  pageSize: { width: Dimension; height: Dimension }
  slides?: { objectId: string; slideProperties?: { masterObjectId?: string } }[]
  layouts?: Layout[]
}

/**
 * The blank layout of the theme the presentation uses (the master of its last slide), so the
 * new slides get its background. Falls back to the layout with the fewest boxes.
 */
export function blankLayout(data: PresentationData): string {
  const own = (data.slides ?? []).filter((s) => !s.objectId.startsWith(GENERATED_PREFIX))
  const master = own[own.length - 1]?.slideProperties?.masterObjectId
  const all = data.layouts ?? []
  const layouts = all.filter((l) => l.layoutProperties?.masterObjectId === master)
  const candidates = layouts.length > 0 ? layouts : all
  const blank =
    candidates.find((l) => l.layoutProperties?.name === 'BLANK') ??
    candidates.find((l) => /blank|en blanco/i.test(l.layoutProperties?.displayName ?? '')) ??
    [...candidates].sort((a, b) => (a.pageElements?.length ?? 0) - (b.pageElements?.length ?? 0))[0]
  if (!blank) throw new Error('The presentation has no layouts')
  return blank.objectId
}

/** The Slides API requests that add the slides at the end of a presentation of this size (EMU). */
export function slideRequests(
  slides: PlannedSlide[],
  page: { width: number; height: number },
  layoutId: string,
  run: string,
): object[] {
  const requests: object[] = []
  const pt = (fraction: number) => ({ magnitude: Math.round(((fraction * page.height) / EMU_PER_PT) * 10) / 10, unit: 'PT' })

  const shape = (slideId: string, objectId: string, shapeType: string, box: Box) => {
    requests.push({
      createShape: {
        objectId,
        shapeType,
        elementProperties: {
          pageObjectId: slideId,
          size: {
            width: { magnitude: Math.round(box.w * page.width), unit: 'EMU' },
            height: { magnitude: Math.round(box.h * page.height), unit: 'EMU' },
          },
          transform: {
            scaleX: 1,
            scaleY: 1,
            translateX: Math.round(box.x * page.width),
            translateY: Math.round(box.y * page.height),
            unit: 'EMU',
          },
        },
      },
    })
  }

  /**
   * A text box; each paragraph with its size, and the first one bold. Centered, or aligned to
   * the left with `left`.
   */
  const text = (
    slideId: string,
    objectId: string,
    box: Box,
    paragraphs: { text: string; size: number }[],
    options: { left?: boolean; font?: string } = {},
  ) => {
    const parts = paragraphs.filter((p) => p.text.trim())
    if (parts.length === 0) return
    shape(slideId, objectId, 'TEXT_BOX', box)
    requests.push({ insertText: { objectId, text: parts.map((p) => p.text).join('\n') } })
    let start = 0
    parts.forEach((p, i) => {
      requests.push({
        updateTextStyle: {
          objectId,
          textRange: { type: 'FIXED_RANGE', startIndex: start, endIndex: start + p.text.length },
          style: { fontSize: pt(p.size), bold: i === 0, ...(options.font && { fontFamily: options.font }) },
          fields: options.font ? 'fontSize,bold,fontFamily' : 'fontSize,bold',
        },
      })
      start += p.text.length + 1
    })
    requests.push(
      {
        updateParagraphStyle: {
          objectId,
          textRange: { type: 'ALL' },
          style: { alignment: options.left ? 'START' : 'CENTER' },
          fields: 'alignment',
        },
      },
      {
        updateShapeProperties: {
          objectId,
          shapeProperties: { contentAlignment: 'MIDDLE' },
          fields: 'contentAlignment',
        },
      },
    )
  }

  slides.forEach((slide, i) => {
    const slideId = `${GENERATED_PREFIX}${run}_${i}`
    requests.push({ createSlide: { objectId: slideId, slideLayoutReference: { layoutId } } })
    shape(slideId, `${slideId}_h`, 'RECTANGLE', HEADER_BOX)
    requests.push({
      updateShapeProperties: {
        objectId: `${slideId}_h`,
        shapeProperties: {
          shapeBackgroundFill: { solidFill: { color: { rgbColor: HEADER_COLOR } } },
          outline: { propertyState: 'NOT_RENDERED' },
        },
        fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState',
      },
    })
    text(slideId, `${slideId}_t`, TITLE_BOX, [{ text: slideTitle(slide.title), size: TITLE_SIZE }], {
      left: true,
      font: TITLE_FONT,
    })

    shape(slideId, `${slideId}_f`, 'RECTANGLE', FRAME_BOX)
    requests.push({
      updateShapeProperties: {
        objectId: `${slideId}_f`,
        shapeProperties: {
          shapeBackgroundFill: { propertyState: 'NOT_RENDERED' },
          outline: {
            outlineFill: { solidFill: { color: { rgbColor: FRAME_COLOR } } },
            weight: { magnitude: 1, unit: 'PT' },
          },
        },
        fields: 'shapeBackgroundFill.propertyState,outline.outlineFill.solidFill.color,outline.weight',
      },
    })

    const boxes = winnerBoxes(slide.winners.length)
    slide.winners.forEach((w, j) => {
      text(slideId, `${slideId}_w${j}`, boxes[j], [
        { text: w.name, size: boxes[j].nameSize },
        { text: w.detail, size: boxes[j].detailSize },
      ])
    })
  })
  return requests
}

/**
 * Adds the slides at the end of the presentation, after deleting the ones an earlier run added.
 * Everything happens in one batch: if any request fails, the presentation is left as it was.
 */
export async function addSlides(token: string, presentationId: string, slides: PlannedSlide[]): Promise<SlidesResult> {
  const base = `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(presentationId)}`
  const fields =
    'pageSize,slides(objectId,slideProperties(masterObjectId)),' +
    'layouts(objectId,layoutProperties(name,displayName,masterObjectId),pageElements(objectId))'
  const data = await call<PresentationData>(token, `${base}?fields=${encodeURIComponent(fields)}`)

  const old = (data.slides ?? []).filter((s) => s.objectId.startsWith(GENERATED_PREFIX))
  const page = { width: data.pageSize.width.magnitude ?? 9144000, height: data.pageSize.height.magnitude ?? 5143500 }
  const run = Math.random().toString(36).slice(2, 10)
  const requests = [
    ...old.map((s) => ({ deleteObject: { objectId: s.objectId } })),
    ...slideRequests(slides, page, blankLayout(data), run),
  ]
  if (requests.length > 0) {
    await call(token, `${base}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) })
  }
  return { added: slides.length, removed: old.length }
}
