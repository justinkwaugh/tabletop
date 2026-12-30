export type WoodShape = 'pointed' | 'flat' | 'disc'

export interface WoodOutline {
    readonly face: string
    readonly side: string
    readonly light: string
}

/** Half its width between two sides, for a radius of one. */
export const HexagonInner = Math.cos(Math.PI / 6)

const at = (value: number) => Number(value.toFixed(2))

export function woodOutline(shape: WoodShape, radius: number, depth: number): WoodOutline {
    const [far, near, half, low] = [radius, radius * HexagonInner, radius / 2, depth].map(at)
    switch (shape) {
        case 'pointed':
            return {
                face: `M0 ${-far} L${near} ${-half} L${near} ${half} L0 ${far} L${-near} ${half} L${-near} ${-half} Z`,
                side: `M${-near} ${half} L${-near} ${at(half + low)} L0 ${at(far + low)} L${near} ${at(half + low)} L${near} ${half} L0 ${far} Z`,
                light: `M${-near} ${half} L${-near} ${-half} L0 ${-far} L${near} ${-half}`
            }
        case 'flat':
            return {
                face: `M${-far} 0 L${-half} ${-near} L${half} ${-near} L${far} 0 L${half} ${near} L${-half} ${near} Z`,
                side: `M${-far} 0 L${-far} ${low} L${-half} ${at(near + low)} L${half} ${at(near + low)} L${far} ${low} L${far} 0 L${half} ${near} L${-half} ${near} Z`,
                light: `M${-far} 0 L${-half} ${-near} L${half} ${-near} L${far} 0`
            }
        case 'disc':
            return {
                face: `M${-far} 0 A${far} ${far} 0 0 1 ${far} 0 A${far} ${far} 0 0 1 ${-far} 0 Z`,
                side: `M${-far} 0 L${-far} ${low} A${far} ${far} 0 0 0 ${far} ${low} L${far} 0 A${far} ${far} 0 0 1 ${-far} 0 Z`,
                light: `M${-far} 0 A${far} ${far} 0 0 1 ${far} 0`
            }
    }
}
