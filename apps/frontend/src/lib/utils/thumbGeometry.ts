const MIN_THUMB_LENGTH = 28

export type ScrollExtent = {
    viewport: number
    range: number
    /** Distance from the start of the content, whichever end the browser counts from. */
    offset: number
}

export function thumbSpan(track: number, { viewport, range, offset }: ScrollExtent) {
    const proportional = (track * viewport) / (viewport + range)
    const length = Math.min(track, Math.max(MIN_THUMB_LENGTH, proportional))
    const progress = Math.min(1, Math.max(0, offset / range))
    return { start: (track - length) * progress, length }
}

export function scrollForThumbTravel(track: number, extent: ScrollExtent, travel: number) {
    const slack = track - thumbSpan(track, extent).length
    return slack <= 0 ? 0 : (travel * extent.range) / slack
}
