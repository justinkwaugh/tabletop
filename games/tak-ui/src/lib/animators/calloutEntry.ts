import { gsap } from 'gsap'
import { fromToPose, setPose } from './svgPose.js'

// "Tak!" pops up over the piece. Its node is drawn with the bottom centre of its lettering at its
// origin, so it grows up from the piece.
export function calloutEntry(node: SVGGElement): gsap.core.Timeline {
    return gsap
        .timeline({
            onComplete: () => {
                setPose(node, { scale: 1 })
                gsap.set(node, { clearProps: 'opacity' })
            }
        })
        .fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none' }, 0)
        .add(
            fromToPose(node, { scale: 0.2 }, { scale: 1, duration: 0.35, ease: 'back.out(2.5)' }),
            0
        )
}
