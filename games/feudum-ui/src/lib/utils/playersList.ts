import { assertExists } from '@tabletop/common'
import { AnimationContext } from '@tabletop/frontend-components'

/** The platform's, which holds the players list left of the table on a phone held upright. */
const TableScroller = '.table-scroller'

/** An open seat lies over the scroller, not in it. */
function scrollerOf(pressed: Element): HTMLElement {
    const scroller = pressed.closest('.feudum-table')?.querySelector<HTMLElement>(TableScroller)
    assertExists(scroller, 'The platform lays the players list out in its scroller')
    return scroller
}

export function isListAway(ribbon: Element): boolean {
    const pressed = ribbon.getBoundingClientRect()
    const view = scrollerOf(ribbon).getBoundingClientRect()
    const shown = Math.min(pressed.right, view.right) - Math.max(pressed.left, view.left)
    return shown < pressed.width / 2
}

export function isTableAway(boardView: Element): boolean {
    const scroller = boardView.closest(TableScroller)
    return (
        scroller !== null &&
        boardView.getBoundingClientRect().right > scroller.getBoundingClientRect().right + 1
    )
}

export function slideListIn(ribbon: Element, reducedMotion: boolean): void {
    scrollerOf(ribbon).scrollTo({ left: 0, behavior: reducedMotion ? 'instant' : 'smooth' })
}

const SlideAwaySeconds = 0.25

export function watchListAway(panel: Element, tell: (away: boolean) => void): () => void {
    const observer = new IntersectionObserver(() => tell(isListAway(panel)), { threshold: 0.5 })
    observer.observe(panel)
    return () => observer.disconnect()
}

export async function slideListAway(pressed: Element, reducedMotion: boolean): Promise<void> {
    const scroller = scrollerOf(pressed)
    const away = scroller.scrollWidth - scroller.clientWidth
    if (scroller.scrollLeft >= away - 1) {
        return
    }
    if (reducedMotion) {
        scroller.scrollTo({ left: away, behavior: 'instant' })
        return
    }
    // Its snap would take each frame of the way to one end or the other.
    scroller.style.scrollSnapType = 'none'
    await new Promise<void>((resolve) => {
        const snapAgain = () => {
            scroller.style.removeProperty('scroll-snap-type')
            resolve()
        }
        new AnimationContext().actionTimeline.to(scroller, {
            scrollLeft: away,
            duration: SlideAwaySeconds,
            ease: 'power1.inOut',
            onComplete: snapAgain,
            onInterrupt: snapAgain
        })
    })
}
