import { gsap } from 'gsap'

export type Pose = { x: number; y: number; scale: number; rotation: number }

const AT_REST: Pose = { x: 0, y: 0, scale: 1, rotation: 0 }

// GSAP writes an SVG transform as a matrix, whose offset Firefox 140 leaves out of the CSS zoom
// the board is drawn under, so a pose writes the node's transform itself.
export class Motion {
    private readonly pose: Pose

    constructor(
        private readonly node: Element,
        start: Partial<Pose> = {}
    ) {
        this.pose = { ...AT_REST, ...start }
        this.write()
    }

    to(
        timeline: gsap.core.Timeline,
        pose: Partial<Pose>,
        options: { at: number; duration: number; ease?: string }
    ) {
        timeline.to(
            this.pose,
            {
                ...pose,
                duration: options.duration,
                ease: options.ease ?? 'power1.inOut',
                onUpdate: () => this.write()
            },
            options.at
        )
    }

    private write() {
        const { x, y, scale, rotation } = this.pose
        if (x === 0 && y === 0 && scale === 1 && rotation === 0) {
            this.node.removeAttribute('transform')
            return
        }
        const turn = rotation === 0 ? '' : ` rotate(${rotation})`
        const size = scale === 1 ? '' : ` scale(${scale})`
        this.node.setAttribute('transform', `translate(${x} ${y})${turn}${size}`)
    }
}
