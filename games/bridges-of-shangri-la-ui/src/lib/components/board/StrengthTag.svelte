<script lang="ts">
    import { strengthTagCorner } from '$lib/board/geometry.js'

    let {
        village,
        strength,
        standing,
        boardScale
    }: {
        village: number
        strength: number
        standing?: 'stronger' | 'weaker'
        boardScale: number
    } = $props()

    // Drawn larger on a small board, so its number can still be read.
    const FULL_SIZE_FROM = 0.42
    const LARGEST = 1.6

    const corner = $derived(strengthTagCorner(village))
    const size = $derived(Math.min(LARGEST, Math.max(1, FULL_SIZE_FROM / boardScale)))
    const DIGIT_BASELINE = -24
</script>

<g
    class="tag {standing ?? ''}"
    transform="translate({corner.x} {corner.y}) scale({size})"
    role="img"
    aria-label="Village {village + 1} strength {strength}"
>
    <path d="M-46-62H0V0L-23-12-46 0z"></path>
    <text x="-23" y={DIGIT_BASELINE}>{strength}</text>
</g>

<style>
    .tag {
        pointer-events: none;
    }

    path {
        fill: #1f2a5a;
        stroke: #fde3b4;
        stroke-width: 4;
        stroke-linejoin: round;
        paint-order: stroke;
    }

    text {
        fill: #ffffff;
        font:
            700 36px 'Bridges Body',
            system-ui,
            sans-serif;
        font-variant-numeric: lining-nums;
        text-anchor: middle;
    }

    .stronger path {
        fill: #1f7a3d;
    }

    .weaker path {
        fill: #b81f2b;
    }
</style>
