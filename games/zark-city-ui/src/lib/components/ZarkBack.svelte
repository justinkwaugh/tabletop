<script lang="ts">
    import type { BackProps } from '@tabletop/card-territory-ui'
    import { DAWN, NIGHT, SAND } from '$lib/model/badgeInks.js'

    // The cards' back, light and dark alike: the sunrise of Looney Labs' Zark City badge, a crown
    // over a pyramid in a ring, its rays run out to the card's edges. Drawn about the ring's
    // middle in a card's units, 140 across.
    let { width, height }: BackProps = $props()

    const RING = { outer: 58, inner: 47 }
    const CROWN_FOOT = 'L18,-10L11.1,-27.4L0,0L-11.1,-27.4L-18,-10Z'

    const unit = $derived(Math.min(width, height) / 140)
    const foot = $derived(height / unit / 2)
    const crownReach = $derived(18 + 0.4 * (foot - 10))

    // The ground from the middle to the card's foot, `degrees` either side of straight down.
    function ground(degrees: number): string {
        const across = foot * Math.tan((degrees * Math.PI) / 180)
        return `M0,0L${across},${foot}H${-across}Z`
    }

    // The part of the ring `degrees` either side of straight down, or, `up`, of straight up.
    function arc(degrees: number, up = false): string {
        const { outer, inner } = RING
        const angle = (degrees * Math.PI) / 180
        const [across, down] = [Math.sin(angle), Math.cos(angle) * (up ? -1 : 1)]
        const [there, back] = up ? [1, 0] : [0, 1]
        return (
            `M${-outer * across},${outer * down}A${outer},${outer} 0 0 ${there} ${outer * across},${outer * down}` +
            `L${inner * across},${inner * down}A${inner},${inner} 0 0 ${back} ${-inner * across},${inner * down}Z`
        )
    }
</script>

<g transform="scale({unit})">
    <rect x={-width / unit / 2} y={-foot} width={width / unit} height={2 * foot} fill={NIGHT.sky}
    ></rect>
    <path d={ground(69)} fill={NIGHT.deep}></path>
    <path d={ground(45)} fill={SAND.shade}></path>
    <path d={ground(22)} fill={SAND.pale}></path>
    <path d="M{-crownReach},{-foot}H{crownReach}{CROWN_FOOT}" fill={DAWN.light}></path>
    <path d="M-25.6,-28.9A38.6,38.6 0 0 1 25.6,-28.9{CROWN_FOOT}" fill={DAWN.glow}></path>
    <path d={arc(90)} fill={SAND.pale}></path>
    <path d={arc(45)} fill={SAND.ring}></path>
    <path d={arc(90, true)} fill={DAWN.ring}></path>
</g>
