import { MarketColor } from '@tabletop/marracash'
import type { AwningColors } from '$lib/utils/marketColors.js'

export type FabricMark = {
    path: string
    ink: Exclude<keyof AwningColors, 'base'> | 'cream'
    opacity?: number
    strokeWidth?: number
}

export type StallFabric = { repeat: number; marks: FabricMark[] }

const StripeRepeat = 22
const DiamondRepeat = 26
const ZigzagRepeat = 20
const DotRepeat = 18
const CheckRepeat = 20

const Stripes: StallFabric = {
    repeat: StripeRepeat,
    marks: [
        { path: `M 0 0 H 9 V ${StripeRepeat} H 0 Z`, ink: 'band' },
        { path: `M 12 0 H 13.5 V ${StripeRepeat} H 12 Z`, ink: 'outline', opacity: 0.5 }
    ]
}

const Diamonds: StallFabric = {
    repeat: DiamondRepeat,
    marks: [
        { path: diamond(2), ink: 'band' },
        { path: diamond(7), ink: 'outline', opacity: 0.6 },
        { path: diamond(10.5), ink: 'cream', opacity: 0.75 },
        {
            path: [
                'M 0 0 L 3 3',
                `M ${DiamondRepeat} 0 L ${DiamondRepeat - 3} 3`,
                `M 0 ${DiamondRepeat} L 3 ${DiamondRepeat - 3}`,
                `M ${DiamondRepeat} ${DiamondRepeat} L ${DiamondRepeat - 3} ${DiamondRepeat - 3}`
            ].join(' '),
            ink: 'outline',
            strokeWidth: 2
        }
    ]
}

const Zigzags: StallFabric = {
    repeat: ZigzagRepeat,
    marks: [
        { path: 'M 0 10 L 10 0 L 20 10 V 17.5 L 10 7.5 L 0 17.5 Z', ink: 'band' },
        {
            path: `${zigzagThread(13.75)} ${zigzagThread(13.75 - ZigzagRepeat)}`,
            ink: 'outline',
            opacity: 0.6,
            strokeWidth: 1.4
        }
    ]
}

const Dots: StallFabric = {
    repeat: DotRepeat,
    marks: [
        { path: halfDropDots(4.2), ink: 'band' },
        { path: halfDropDots(1.8), ink: 'outline', opacity: 0.6 }
    ]
}

const Checks: StallFabric = {
    repeat: CheckRepeat,
    marks: [{ path: 'M 0 0 H 10 V 20 H 20 V 10 H 0 Z', ink: 'outline', opacity: 0.5 }]
}

export const StallFabrics: Record<MarketColor, StallFabric> = {
    [MarketColor.Red]: Stripes,
    [MarketColor.Blue]: Diamonds,
    [MarketColor.Green]: Zigzags,
    [MarketColor.Purple]: Dots,
    [MarketColor.Yellow]: Checks
}

export function stallFabricId(color: MarketColor, vertical: boolean): string {
    return `marracash-fabric-${color}-${vertical ? 'vertical' : 'horizontal'}`
}

function diamond(inset: number): string {
    const middle = DiamondRepeat / 2
    return `M ${middle} ${inset} L ${DiamondRepeat - inset - 2} ${middle} L ${middle} ${DiamondRepeat - inset} L ${inset + 2} ${middle} Z`
}

function zigzagThread(peakY: number): string {
    const middle = ZigzagRepeat / 2
    return `M -2 ${peakY + middle + 2} L ${middle} ${peakY} L ${ZigzagRepeat + 2} ${peakY + middle + 2}`
}

function halfDropDots(radius: number): string {
    return [DotRepeat / 4, (3 * DotRepeat) / 4]
        .map(
            (center) =>
                `M ${center - radius} ${center} a ${radius} ${radius} 0 1 0 ${2 * radius} 0 a ${radius} ${radius} 0 1 0 ${-2 * radius} 0 Z`
        )
        .join(' ')
}
