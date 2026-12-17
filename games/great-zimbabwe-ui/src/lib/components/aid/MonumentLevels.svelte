<script lang="ts">
    import { MONUMENT_VICTORY_POINTS } from '@tabletop/great-zimbabwe'
    import { TILE } from '$lib/utils/geometry.js'
    import { SKRANJI_SHIFT, type PieceColors } from '$lib/utils/palette.js'
    import MonumentPiece from '../board/MonumentPiece.svelte'

    const STONE: PieceColors = {
        fill: '#cdbb9c',
        side: '#85735b',
        ink: '#241608',
        outline: '#17110e'
    }
    const LEVELS = [1, 2, 3, 4, 5]
    const size = TILE - 28

    const LABEL = `Monuments score ${LEVELS.map((level) => `${MONUMENT_VICTORY_POINTS[level]} at level ${level}`).join(', ')}. A ritual takes one good for every level the monument already has.`

    function zigzag(left: number, top: number, width: number): string {
        const step = 22
        const count = Math.floor(width / step)
        let d = `M${left} ${top + 14}`
        for (let index = 1; index <= count; index++) {
            d += `L${left + index * step} ${top + (index % 2 === 1 ? 0 : 14)}`
        }
        return d
    }
</script>

<svg viewBox="0 0 {size} {size}" role="img" aria-label={LABEL}>
    <rect class="card" x="1.5" y="1.5" width={size - 3} height={size - 3} rx="10"></rect>
    <path class="frieze" d={zigzag(26, 86, size - 52)}></path>
    <text class="heading" x={26} y={62} font-size="44">Monuments</text>
    {#each LEVELS as level, index (level)}
        {@const cx = 62 + index * 94}
        <MonumentPiece x={cx} y={210} {level} colors={STONE} radius={36} />
        <text class="points" x={cx} y={330 + 58 * SKRANJI_SHIFT} font-size="58"
            >{MONUMENT_VICTORY_POINTS[level]}</text
        >
    {/each}
    <text class="small" x={size / 2} y={392} font-size="27">victory points at each level</text>
    <text class="small" x={size / 2} y={448} font-size="27">A ritual takes one good for every</text>
    <text class="small" x={size / 2} y={480} font-size="27">level the monument already has.</text>
</svg>

<style>
    svg {
        display: block;
        width: 100%;
        height: auto;
    }
    .card {
        fill: #2a1f19;
        stroke: #5d4535;
        stroke-width: 3;
    }
    .frieze {
        fill: none;
        stroke: #e0a63a;
        stroke-width: 3.5;
        stroke-linejoin: round;
    }
    text {
        font-family: var(--gz-display);
        pointer-events: none;
        text-rendering: geometricPrecision;
    }
    .heading {
        fill: #e0a63a;
        font-weight: 700;
    }
    .points {
        text-anchor: middle;
        fill: #f0e4cd;
        font-weight: 700;
    }
    .small {
        text-anchor: middle;
        fill: #bdac93;
        font-family: var(--gz-text);
        font-weight: 600;
    }
</style>
