<script lang="ts">
    import type { Face } from '@tabletop/napoleons-triumph'
    import UnitFace from '$lib/components/UnitFace.svelte'
    import type { RoleMark } from '$lib/model/roleMark.js'
    import { ghostly, washedOut, type ArmyColors } from '$lib/utils/armyColors.js'
    import { uprightAngle } from '$lib/utils/boardView.js'
    import { BLOCK_LENGTH, BLOCK_THICKNESS } from '$lib/utils/blockShape.js'
    import { BLOCK_SYMBOL_HEIGHT, BLOCK_SYMBOL_WIDTH, faceWidth } from '$lib/utils/faceLayout.js'

    let {
        x,
        y,
        angle,
        colors,
        face,
        dimmed = false,
        moved = false,
        seen = false,
        fixed = false,
        ghost = false,
        struck = false,
        roleMark,
        viewRotation
    }: {
        x: number
        y: number
        angle: number
        colors: ArmyColors
        face?: Face
        dimmed?: boolean
        moved?: boolean
        /** The viewer's own unit that the enemy has seen: its owner sees every face, so this one is marked. */
        seen?: boolean
        /** The battery that never moves (rule 6, step 9), as both players know. */
        fixed?: boolean
        ghost?: boolean
        struck?: boolean
        roleMark?: RoleMark
        /** How the board is turned on screen, so the letter of the mark reads upright on a block turned over. */
        viewRotation?: number
    } = $props()

    const ROLE_MARK_AT = BLOCK_LENGTH / 2 - 10
    const STRONGEST = 3
    // A loss stands clear of both the end of the block and the symbols of the strongest unit, the same place on every block.
    const HEAVY_MARK_AT = (faceWidth(STRONGEST, BLOCK_SYMBOL_WIDTH) / 2 + BLOCK_LENGTH / 2) / 2
    const MOVED_DOT_AT = BLOCK_LENGTH / 2 - 8
    const SEEN_MARK_AT = -BLOCK_LENGTH / 2 + 11
    const SEEN_MARK_LIDS = 'M-6.5 0 Q0 -5.6 6.5 0 Q0 5.6 -6.5 0 Z'
    const LETTERLESS_ROLE_LOZENGE = 'M0 -4.6 L4.2 0 L0 4.6 L-4.2 0 Z'
    const FIXED_MARK_FROM_END = 4
    const FIXED_MARK_DEPTH = 8
    const FIXED_MARK_HALF_HEIGHT = 5.5
    const FIXED_ROLE_MARK_AT = BLOCK_LENGTH / 2 - FIXED_MARK_FROM_END - FIXED_MARK_DEPTH - 12
    const EDGE = 3
    const GHOST_STROKE = 1.6
    // Workaround: stacked blocks leave slivers between them, so each takes taps a little beyond its edges.
    const HIT_MARGIN = 2

    const paint = $derived(ghost ? ghostly(colors) : dimmed ? washedOut(colors) : colors)

    const letterTurned = $derived(
        viewRotation !== undefined && uprightAngle(angle, viewRotation) !== angle
    )

    function roleMarkAt(mark: RoleMark): number {
        if (fixed) {
            return FIXED_ROLE_MARK_AT
        }
        return mark.heavy ? HEAVY_MARK_AT : ROLE_MARK_AT
    }
</script>

<g transform="translate({x} {y}) rotate({angle})">
    <rect
        x={-BLOCK_LENGTH / 2}
        y={-BLOCK_THICKNESS / 2 - HIT_MARGIN}
        width={BLOCK_LENGTH}
        height={BLOCK_THICKNESS + HIT_MARGIN * 2}
        fill="transparent"
    ></rect>
    {#if ghost}
        <rect
            x={-BLOCK_LENGTH / 2 + GHOST_STROKE / 2}
            y={-BLOCK_THICKNESS / 2 + GHOST_STROKE / 2}
            width={BLOCK_LENGTH - GHOST_STROKE}
            height={BLOCK_THICKNESS - EDGE - GHOST_STROKE}
            rx="1.5"
            fill={paint.block}
            stroke={paint.shade}
            stroke-width={GHOST_STROKE}
            stroke-dasharray="5 3"
        ></rect>
    {:else}
        <rect
            x={-BLOCK_LENGTH / 2}
            y={-BLOCK_THICKNESS / 2}
            width={BLOCK_LENGTH}
            height={BLOCK_THICKNESS}
            rx="1.5"
            fill={paint.shade}
        ></rect>
        <rect
            x={-BLOCK_LENGTH / 2}
            y={-BLOCK_THICKNESS / 2}
            width={BLOCK_LENGTH}
            height={BLOCK_THICKNESS - EDGE}
            rx="1.5"
            fill={paint.block}
        ></rect>
    {/if}
    {#if fixed}
        <g transform="translate(0 {-EDGE / 2})" data-fixed-battery>
            <title>The fixed battery: it never moves</title>
            {#each [-1, 1] as end (end)}
                {@const base = end * (BLOCK_LENGTH / 2 - FIXED_MARK_FROM_END)}
                <polygon
                    points="{base},{-FIXED_MARK_HALF_HEIGHT} {base},{FIXED_MARK_HALF_HEIGHT} {base -
                        end * FIXED_MARK_DEPTH},0"
                    fill={paint.ink}
                ></polygon>
            {/each}
        </g>
    {/if}
    {#if face}
        <g transform="translate(0 {-EDGE / 2})" data-unit-face>
            <UnitFace
                {face}
                ink={paint.ink}
                ground={paint.block}
                symbolHeight={BLOCK_SYMBOL_HEIGHT}
                symbolWidth={BLOCK_SYMBOL_WIDTH}
            />
        </g>
    {/if}
    {#if roleMark}
        <g transform="translate({roleMarkAt(roleMark)} {-EDGE / 2})">
            {#if roleMark.letter}
                <text
                    y={roleMark.heavy ? 4.6 : 4}
                    transform={letterTurned ? 'rotate(180)' : undefined}
                    font-size={roleMark.heavy ? 13 : 11}
                    font-weight="700"
                    text-anchor="middle"
                    fill={paint.ink}
                    stroke={roleMark.heavy ? paint.ink : undefined}
                    stroke-width="0.7"
                    class:nt-block-heavy-mark={roleMark.heavy}>{roleMark.letter}</text
                >
            {:else}
                <path d={LETTERLESS_ROLE_LOZENGE} fill={paint.ink}></path>
            {/if}
        </g>
    {/if}
    {#if seen}
        <g transform="translate({SEEN_MARK_AT} {-EDGE / 2})" data-seen-by-the-enemy>
            <title>Seen by the enemy until the turn ends</title>
            <path
                d={SEEN_MARK_LIDS}
                fill="none"
                stroke={paint.ink}
                stroke-width="1.3"
                stroke-linejoin="round"
            ></path>
            <circle r="2" fill={paint.ink}></circle>
        </g>
    {/if}
    {#if struck}
        <line
            x1={-BLOCK_LENGTH / 2 + EDGE}
            y1={BLOCK_THICKNESS / 2 - EDGE}
            x2={BLOCK_LENGTH / 2 - EDGE}
            y2={-BLOCK_THICKNESS / 2 + EDGE}
            stroke={paint.ink}
            stroke-width="1.6"
            stroke-linecap="round"
            data-struck
        ></line>
    {/if}
    {#if moved}
        <!-- Full ink even on a dimmed block, so what has moved still reads through an attack. -->
        <circle cx={MOVED_DOT_AT} cy={-EDGE / 2} r="3.2" fill={colors.ink} opacity="0.85"></circle>
    {/if}
</g>

<style>
    .nt-block-heavy-mark {
        font-variant-numeric: lining-nums;
    }
</style>
