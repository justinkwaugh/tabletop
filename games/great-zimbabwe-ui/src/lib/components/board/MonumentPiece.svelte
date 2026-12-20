<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { MONUMENT_RADIUS, discRise, discThickness } from '$lib/utils/boardPieces.js'
    import type { PieceColors } from '$lib/utils/palette.js'
    import { SKRANJI_SHIFT } from '$lib/utils/palette.js'
    import Placed from './Placed.svelte'

    // A guest's disc on top keeps the owner's colour round its face, so the monument is never
    // taken for the guest's.
    let {
        x,
        y,
        level,
        colors,
        guest,
        radius = MONUMENT_RADIUS,
        motion,
        discMotion
    }: {
        x: number
        y: number
        level: number
        colors: PieceColors
        guest?: { levels: readonly number[]; colors: PieceColors }
        radius?: number
        motion?: Attachment<SVGGElement>
        discMotion?: (level: number) => Attachment<SVGGElement>
    } = $props()

    const rise = $derived(discRise(radius))
    const thickness = $derived(discThickness(radius))
    const discs = $derived(
        Array.from({ length: level }, (_, index) => ({
            index,
            colors: guest?.levels.includes(index + 1) ? guest.colors : colors
        }))
    )
    const top = $derived(y + rise * (level - 1) * 0.5 - rise * (level - 1))
    const guestOnTop = $derived(guest?.levels.includes(level) ?? false)
    const fontSize = $derived(radius * 1.15)
</script>

<Placed {x} {y} {motion}>
    <g class="monument">
        {#each discs as disc (disc.index)}
            {@const cy = y + rise * (level - 1) * 0.5 - rise * disc.index}
            <Placed {x} y={cy} motion={discMotion?.(disc.index + 1)}>
                <circle cx={x} cy={cy + thickness} r={radius} fill={disc.colors.side}></circle>
                <circle
                    cx={x}
                    {cy}
                    r={radius}
                    fill={disc.colors.fill}
                    stroke={disc.colors.outline}
                    stroke-width={radius * 0.07}
                ></circle>
                {#if disc.index === level - 1}
                    {#if guestOnTop}
                        <circle
                            class="owner"
                            cx={x}
                            cy={top}
                            r={radius * 0.84}
                            stroke={colors.fill}
                            stroke-width={radius * 0.25}
                        ></circle>
                    {/if}
                    <text
                        {x}
                        y={top + fontSize * SKRANJI_SHIFT}
                        font-size={fontSize}
                        fill={disc.colors.ink}
                        text-anchor="middle">{level}</text
                    >
                {/if}
            </Placed>
        {/each}
    </g>
</Placed>

<style>
    .owner {
        fill: none;
    }
    text {
        font-family: var(--gz-display);
        font-weight: 700;
        pointer-events: none;
    }
</style>
