<script lang="ts" module>
    // How the card a coin is on lies on the table: its turn, and the table's tilt.
    export type CoinTable = { readonly turn: number; readonly tilt: number }

    // A coin's edge, `depth` deep below its face of radius `r`, centred on the face's centre.
    export function coinEdgePath(r: number, depth: number): string {
        return `M${-r} 0 V${depth} A${r} ${r} 0 0 0 ${r} ${depth} V0 A${r} ${r} 0 0 0 ${-r} 0 Z`
    }
</script>

<script lang="ts">
    import {
        type CoinFace,
        coinDrawing,
        faceTint,
        INK,
        LINE,
        LINE_SCALE,
        type Paint,
        PAPER
    } from '../board/icons.js'

    // A power as a coin, like the sticker sheet's: its drawing in black outline, the suits
    // pencilled in their colours, reaching nearly to the coin's ring, inside an SVG. A blank coin
    // has no power.
    let {
        kind,
        x = 0,
        y = 0,
        r = 12,
        tinted = true,
        thickness = 0,
        table = { turn: 0, tilt: 1 }
    }: {
        kind?: CoinFace
        x?: number
        y?: number
        r?: number
        tinted?: boolean
        // The coin's edge showing below it, as a share of its radius, its milling ruled across
        // it.
        thickness?: number
        table?: CoinTable
    } = $props()

    // The edge is drawn down the screen however the card lies: turned back from the card's turn,
    // and as deep on screen however far the table tilts.
    const depth = $derived((thickness * r) / table.tilt)
    const edge = $derived(coinEdgePath(r, depth))
    const MILLING = Array.from({ length: 11 }, (_, index) => Math.cos(((index + 1) * Math.PI) / 12))

    const drawing = $derived(kind ? coinDrawing(kind) : undefined)
    // A shade darker than the coin's face.
    const EDGE = '#ddd0b4'
    const tint = $derived((tinted && kind ? faceTint(kind) : undefined) ?? INK)

    function paint(value: Paint | undefined): string {
        if (value === undefined || value === 'none') return 'none'
        if (value === 'tint') return tint
        if (value === 'ink') return INK
        if (value === 'paper') return PAPER
        return value
    }
</script>

<g transform="translate({x} {y})">
    {#if thickness > 0}
        <g transform="rotate({-table.turn})">
            <circle r={r * 1.02} cx={r * 0.08} cy={depth + r * 0.1} fill="rgb(40 25 10 / 0.35)"
            ></circle>
            <path d={edge} fill={EDGE} stroke={INK} stroke-width={r * 0.09}></path>
            <path
                d={MILLING.map((share) => {
                    const along = share * r
                    const top = Math.sqrt(r * r - along * along)
                    return `M${along} ${top} V${top + depth}`
                }).join(' ')}
                stroke={INK}
                stroke-opacity="0.45"
                stroke-width={r * 0.035}
            ></path>
        </g>
    {:else}
        <circle r={r * 1.02} cx={r * 0.08} cy={r * 0.1} fill="rgb(40 25 10 / 0.35)"></circle>
    {/if}
    <circle {r} fill={PAPER} stroke={INK} stroke-width={r * 0.09}></circle>
    {#if drawing}
        <g
            transform="scale({r / 12}) translate(-12 -12)"
            stroke-linecap="round"
            stroke-linejoin="round"
        >
            {#each drawing as part, index (index)}
                <path
                    d={part.d}
                    fill={paint(part.fill)}
                    stroke={paint(part.stroke)}
                    stroke-width={(part.width ?? LINE) * LINE_SCALE}
                    transform={part.transform}
                ></path>
            {/each}
        </g>
    {/if}
</g>
