// Firefox 140 leaves the offset of an SVG matrix() transform out of a CSS zoom, and the board is
// drawn under one at view scale. GSAP writes x, y and scale as matrix(), so moving pieces tween a
// plain pose that writes translate() and scale() itself.
// A turn, in degrees about the node's own 0,0, comes last.
export type Pose = { x: number; y: number; scale: number; turn: number }

// Writes an attribute only when it changes: WebKit repaints everything a shape covers when its path
// or transform is set, even to what it was.
export function put(node: SVGElement, name: string, value: string | number) {
    const text = String(value)
    if (node.getAttribute(name) !== text) node.setAttribute(name, text)
}

// Each property writes the node's transform as it is set, so a tween finished or jumped by its
// timeline still leaves the node where its pose is.
class NodePose implements Pose {
    private at = { x: 0, y: 0, scale: 1, turn: 0 }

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

    get turn() {
        return this.at.turn
    }
    set turn(turn: number) {
        this.at.turn = turn
        this.write()
    }

    set(pose: Partial<Pose>) {
        Object.assign(this.at, pose)
        this.write()
    }

    private write() {
        const { x, y, scale, turn } = this.at
        if (x === 0 && y === 0 && scale === 1 && turn === 0) {
            this.node.removeAttribute('transform')
        } else {
            const scaled = scale === 1 ? '' : ` scale(${scale})`
            const turned = turn === 0 ? '' : ` rotate(${turn})`
            put(this.node, 'transform', `translate(${x} ${y})${scaled}${turned}`)
        }
    }
}

const poses = new WeakMap<SVGElement, NodePose>()

function nodePose(node: SVGElement): NodePose {
    let pose = poses.get(node)
    if (pose === undefined) {
        pose = new NodePose(node)
        poses.set(node, pose)
    }
    return pose
}

export function poseOf(node: SVGElement): Pose {
    return nodePose(node)
}

export function setPose(node: SVGElement, pose: Partial<Pose>) {
    nodePose(node).set(pose)
}
