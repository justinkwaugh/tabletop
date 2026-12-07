<script lang="ts">
    // A small Y board: once the player's furthest-reaching chain touches two sides, arms of a Y
    // in their colour run to those sides, and to all three once it forms a Y.
    import { Color } from '@tabletop/common'
    import { Side, type StoneColor } from '@tabletop/game-of-y'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { TILT } from '$lib/board/geometry.js'
    import { bulgedOutline } from './bulged.js'

    let { color, sides }: { color: StoneColor; sides: Side[] } = $props()

    const H = 45
    const M = 2.5
    // The block of wood stands this thick, like the card it sits on.
    const SLAB = 2.5
    // The sides bow out by a tenth of their length.
    const BOW = 0.1
    const SIDE_ORDER = [Side.Right, Side.Bottom, Side.Left]
    // As wide as the card has room for: seen tilted like the stone, it stands lower.
    const W = 54
    // The board is laid out flat, its top corner at 0, then squashed into the view, as the
    // board itself is when tilted.
    function shape(width: number, tilt: number) {
        const side = width - 2 * M
        const height = 0.875 * side
        // Centred on the card, its edge included.
        const top = (H - SLAB - tilt * (height + BOW * side)) / 2
        const project = (p: { x: number; y: number }) => ({ x: p.x, y: top + p.y * tilt })
        const corners = [
            { x: width / 2, y: 0 },
            { x: width - M, y: height },
            { x: M, y: height }
        ]
        const centre = { x: width / 2, y: (2 * height) / 3 + 1 }
        const c = project(centre)
        // From the middle of the board to the middle of each side, bowed out.
        const arms = new Map(
            corners.map((a, i) => {
                const b = corners[(i + 1) % 3]!
                const mx = (a.x + b.x) / 2
                const my = (a.y + b.y) / 2
                const dx = mx - centre.x
                const dy = my - centre.y
                const n = Math.hypot(dx, dy)
                const end = project({ x: mx + (dx / n) * 1.2, y: my + (dy / n) * 1.2 })
                return [
                    SIDE_ORDER[i]!,
                    `M${c.x.toFixed(2)} ${c.y.toFixed(2)}L${end.x.toFixed(2)} ${end.y.toFixed(2)}`
                ]
            })
        )
        return {
            outline: bulgedOutline(corners, (l) => BOW * l, 5, project),
            arms,
            grooves: [...arms.values()].join('')
        }
    }

    const { outline, grooves, arms } = shape(W, TILT)
    const shown = $derived(sides.length >= 2 ? sides : [])
    const path = $derived(shown.map((side) => arms.get(side)).join(''))
    const white = $derived(color === Color.White)
    const id = $props.id()
</script>

<svg width={W} height={H} viewBox="0 0 {W} {H}" class="shrink-0" aria-hidden="true">
    <defs>
        <!-- The card's own wood, at the card's scale. -->
        <pattern
            id="{id}-grain"
            patternUnits="userSpaceOnUse"
            width="640"
            height="656"
            patternTransform="translate(-300 -300)"
        >
            <image href={LOOK_URLS['wood-kadon-flat']} width="640" height="656"></image>
        </pattern>
        <clipPath id="{id}-top"><path d={outline}></path></clipPath>
    </defs>

    <!-- A block of the card's wood standing on its own edge. -->
    <path d={outline} transform="translate(0 {SLAB})" fill="#b7843f"></path>
    <path d={outline} fill="url(#{id}-grain)" stroke="rgb(110 70 25 / 0.5)" stroke-width="1"></path>
    <!-- Light along the top edges only: the clip stays put while the line moves down. -->
    <g clip-path="url(#{id}-top)">
        <path
            d={outline}
            transform="translate(0 1)"
            fill="none"
            stroke="rgb(255 240 210 / 0.6)"
            stroke-width="1.2"
        ></path>
    </g>
    <!-- Grooves cut along the arms: shade inside, a light lower lip. -->
    <path
        d={grooves}
        transform="translate(0 0.8)"
        stroke="rgb(255 240 210 / 0.5)"
        stroke-width="3"
        stroke-linecap="round"
        fill="none"
    ></path>
    <path
        d={grooves}
        stroke="rgb(110 66 20 / 0.36)"
        stroke-width="3"
        stroke-linecap="round"
        fill="none"
    ></path>

    {#if path}
        <!-- The arms lie in the grooves, with a shadow under them and a faint sheen. -->
        <path
            d={path}
            transform="translate(0 1)"
            stroke="rgb(40 25 10 / 0.35)"
            stroke-width={white ? 6.2 : 4.4}
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
        ></path>
        {#if white}
            <path d={path} stroke="#3a2a18" stroke-width="5.6" stroke-linecap="round" fill="none"
            ></path>
        {/if}
        <path
            d={path}
            stroke={white ? '#fbfaf6' : '#141110'}
            stroke-width="3.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
        ></path>
        <path
            d={path}
            transform={white ? 'translate(0.3 0.9)' : 'translate(-0.4 -0.7)'}
            stroke={white ? 'rgb(60 40 20 / 0.18)' : 'rgb(255 255 255 / 0.22)'}
            stroke-width="1.1"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
        ></path>
    {/if}
</svg>

<style>
    /* Sitting on the card: a dark line where it touches, and a soft shadow cast below. */
    svg {
        overflow: visible;
        filter: drop-shadow(0 1px 0.6px rgb(50 30 10 / 0.5))
            drop-shadow(0 4px 4px rgb(60 40 20 / 0.3));
    }
</style>
