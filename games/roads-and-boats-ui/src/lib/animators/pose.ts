import type { Point } from '$lib/map/geometry.js'

export type Pose = { x: number; y: number; scale: number }

// Moving pieces write translate() and scale() themselves: Firefox 140 leaves the offset of the
// matrix() GSAP writes out of the CSS zoom the board is drawn under.
export class NodePose implements Pose {
    private at: Pose = { x: 0, y: 0, scale: 1 }

    constructor(
        private readonly node: SVGElement,
        private readonly center: Point
    ) {}

    get x() {
        return this.at.x
    }
    set x(x: number) {
        this.moveTo({ ...this.at, x })
    }
    get y() {
        return this.at.y
    }
    set y(y: number) {
        this.moveTo({ ...this.at, y })
    }
    get scale() {
        return this.at.scale
    }
    set scale(scale: number) {
        this.moveTo({ ...this.at, scale })
    }

    moveTo(pose: Pose) {
        this.at = pose
        const { x, y, scale } = pose
        const grown = scale === 1 ? '' : this.about(scale)
        this.node.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})${grown}`)
    }

    private about(scale: number): string {
        const { x, y } = this.center
        const [dx, dy] = [x * (1 - scale), y * (1 - scale)]
        return ` translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${scale.toFixed(4)})`
    }

    rest() {
        this.at = { x: 0, y: 0, scale: 1 }
        this.node.removeAttribute('transform')
    }
}
