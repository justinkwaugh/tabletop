// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale. GSAP writes x, y and scale as matrix(), so moving pieces tween a
// plain pose that writes translate(), rotate() and scale() itself. `sx` and `sy` squash or stretch
// it across and up, on top of its even `scale`.
export type Pose = { x: number; y: number; scale: number; angle: number; sx: number; sy: number }

// Each property writes the node's transform as it is set, so a tween finished or jumped by its
// timeline still leaves the node where its pose is.
class NodePose implements Pose {
    private at = { x: 0, y: 0, scale: 1, angle: 0, sx: 1, sy: 1 }

    constructor(private readonly node: SVGElement) {}

    get x() {
        return this.at.x
    }
    set x(x: number) {
        this.at.x = x
        this.write()
    }
    get y() {
        return this.at.y
    }
    set y(y: number) {
        this.at.y = y
        this.write()
    }
    get scale() {
        return this.at.scale
    }
    set scale(scale: number) {
        this.at.scale = scale
        this.write()
    }
    get angle() {
        return this.at.angle
    }
    set angle(angle: number) {
        this.at.angle = angle
        this.write()
    }

    get sx() {
        return this.at.sx
    }
    set sx(sx: number) {
        this.at.sx = sx
        this.write()
    }
    get sy() {
        return this.at.sy
    }
    set sy(sy: number) {
        this.at.sy = sy
        this.write()
    }

    private write() {
        const { x, y, scale, angle, sx, sy } = this.at
        if (x === 0 && y === 0 && scale === 1 && angle === 0 && sx === 1 && sy === 1) {
            this.node.removeAttribute('transform')
            return
        }
        const parts = [`translate(${x} ${y})`]
        if (angle !== 0) parts.push(`rotate(${angle})`)
        if (sx !== 1 || sy !== 1) parts.push(`scale(${scale * sx} ${scale * sy})`)
        else if (scale !== 1) parts.push(`scale(${scale})`)
        this.node.setAttribute('transform', parts.join(' '))
    }
}

const poses = new WeakMap<SVGElement, NodePose>()

export function poseOf(node: SVGElement): Pose {
    let pose = poses.get(node)
    if (pose === undefined) {
        pose = new NodePose(node)
        poses.set(node, pose)
    }
    return pose
}

export function setPose(node: SVGElement, pose: Partial<Pose>) {
    Object.assign(poseOf(node), pose)
}

export const REST: Pose = { x: 0, y: 0, scale: 1, angle: 0, sx: 1, sy: 1 }
