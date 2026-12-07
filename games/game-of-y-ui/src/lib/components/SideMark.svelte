<script lang="ts">
    // A small Y board: once the player's furthest-reaching chain touches two sides, arms of a Y
    // in their colour run to those sides, and to all three once it forms a Y.
    import { Color } from '@tabletop/common'
    import { Side, type StoneColor } from '@tabletop/game-of-y'
    import { bulgedOutline } from './bulged.js'

    let { color, sides }: { color: StoneColor; sides: Side[] } = $props()

    const W = 46
    const H = 45
    const M = 2.5
    // The sides bow out by a tenth of their length; the bottom one bows down into this room.
    const BOW = 0.1
    const base = H - M - BOW * (W - 2 * M)
    const corners = [
        { x: W / 2, y: M },
        { x: W - M, y: base },
        { x: M, y: base }
    ]
    const SIDE_ORDER = [Side.Right, Side.Bottom, Side.Left]
    const outline = bulgedOutline(corners, (l) => BOW * l, 5)
    const centre = { x: W / 2, y: (M + 2 * base) / 3 + 1 }
    // From the middle of the board to the middle of each side, bowed out.
    const arms = new Map(
        corners.map((a, i) => {
            const b = corners[(i + 1) % 3]!
            const mx = (a.x + b.x) / 2
            const my = (a.y + b.y) / 2
            const dx = mx - centre.x
            const dy = my - centre.y
            const n = Math.hypot(dx, dy)
            const end = { x: mx + (dx / n) * 1.2, y: my + (dy / n) * 1.2 }
            return [
                SIDE_ORDER[i]!,
                `M${centre.x} ${centre.y}L${end.x.toFixed(2)} ${end.y.toFixed(2)}`
            ]
        })
    )
    const shown = $derived(sides.length >= 2 ? sides : [])
    const path = $derived(shown.map((side) => arms.get(side)).join(''))
    const grooves = [...arms.values()].join('')
    const id = $props.id()
</script>

<svg width={W} height={H} viewBox="0 0 {W} {H}" class="shrink-0" aria-hidden="true">
    <defs>
        <linearGradient id="{id}-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#e0b169"></stop>
            <stop offset="1" stop-color="#cf9b51"></stop>
        </linearGradient>
    </defs>
    <path d={outline} fill="url(#{id}-wood)" stroke="#8a5a26" stroke-width="1"></path>
    <path
        d={grooves}
        stroke="rgb(110 66 20 / 0.28)"
        stroke-width="3"
        stroke-linecap="round"
        fill="none"
    ></path>
    {#if path}
        {#if color === Color.White}
            <path d={path} stroke="#3a2a18" stroke-width="5.6" stroke-linecap="round" fill="none"
            ></path>
        {/if}
        <path
            d={path}
            stroke={color === Color.White ? '#fbfaf6' : '#141110'}
            stroke-width="3.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
        ></path>
    {/if}
</svg>
