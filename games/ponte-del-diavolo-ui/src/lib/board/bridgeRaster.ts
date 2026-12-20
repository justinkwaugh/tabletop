import type { BoardView, Box } from './view.js'
import type { Vec } from './pieces.js'
import { bridgeBox, eyeOf, type BridgeFace } from './bridgeShape.js'

// A bridge drawn into pixels with a depth buffer, so each pixel shows the nearest of its faces
// however the bridge turns over itself. `shade` colours a pixel from its face, its texture
// coordinates and its height. The bridge stands wholly above the tiles' tops, and the board
// draws it after the tiles at its ends and beside its feet, so no tile hides any of it.

export type Shade = (face: BridgeFace, u: number, v: number, z: number) => [number, number, number]

// The bridge's picture and the box it fills on the board, in board units.
export type BridgeImage = { pixels: ImageData; box: Box }

type P = {
    x: number
    y: number
    depth: number
    u: number
    v: number
    z: number
}

export function rasterBridge(
    view: BoardView,
    faces: readonly BridgeFace[],
    shade: Shade,
    scale: number,
    box: Box = bridgeBox(view, faces)
): BridgeImage {
    const eye = eyeOf(view)
    const project = (c: Vec, uv: [number, number]): P => {
        const p = view.at(c.x, c.y, c.z)
        return {
            x: p.x,
            y: p.y,
            depth: c.x * eye.x + c.y * eye.y + c.z * eye.z,
            u: uv[0],
            v: uv[1],
            z: c.z
        }
    }
    const projected = faces.map((face) => face.corners.map((c, k) => project(c, face.uv[k])))
    const width = Math.ceil(box.width * scale)
    const height = Math.ceil(box.height * scale)
    const depth = new Float32Array(width * height).fill(-Infinity)
    // Which face, and where on it, each pixel shows; shaded once all faces are in.
    const owner = new Int32Array(width * height).fill(-1)
    const at = new Float32Array(width * height * 3)

    const triangle = (a: P, b: P, c: P, index: number) => {
        const ax = (a.x - box.x) * scale
        const ay = (a.y - box.y) * scale
        const bx = (b.x - box.x) * scale
        const by = (b.y - box.y) * scale
        const cx = (c.x - box.x) * scale
        const cy = (c.y - box.y) * scale
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if (Math.abs(area) < 1e-9) return
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
        const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)))
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)))
        const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)))
        for (let y = y0; y <= y1; y += 1) {
            const py = y + 0.5
            for (let x = x0; x <= x1; x += 1) {
                const px = x + 0.5
                const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area
                const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area
                const w2 = 1 - w0 - w1
                if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue
                const z = w0 * a.depth + w1 * b.depth + w2 * c.depth
                const pixel = y * width + x
                if (z <= depth[pixel]) continue
                depth[pixel] = z
                owner[pixel] = index
                at[pixel * 3] = w0 * a.u + w1 * b.u + w2 * c.u
                at[pixel * 3 + 1] = w0 * a.v + w1 * b.v + w2 * c.v
                at[pixel * 3 + 2] = w0 * a.z + w1 * b.z + w2 * c.z
            }
        }
    }
    projected.forEach((points, index) => {
        for (let k = 1; k + 1 < points.length; k += 1) {
            triangle(points[0], points[k], points[k + 1], index)
        }
    })

    const pixels = new ImageData(width, height)
    const data = pixels.data
    for (let pixel = 0; pixel < owner.length; pixel += 1) {
        const index = owner[pixel]
        if (index < 0) continue
        const rgb = shade(faces[index], at[pixel * 3], at[pixel * 3 + 1], at[pixel * 3 + 2])
        data[pixel * 4] = rgb[0]
        data[pixel * 4 + 1] = rgb[1]
        data[pixel * 4 + 2] = rgb[2]
        data[pixel * 4 + 3] = 255
    }
    return { pixels, box }
}
