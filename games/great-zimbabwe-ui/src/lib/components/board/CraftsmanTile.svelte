<script lang="ts">
    import type { CraftsmanPiece } from '$lib/utils/boardPieces.js'
    import { SKRANJI_SHIFT } from '$lib/utils/palette.js'

    let { craftsman }: { craftsman: CraftsmanPiece } = $props()

    const box = $derived(craftsman.box)
    const cx = $derived(box.x + box.width - 26)
    const cy = $derived(box.y + box.height - 26)
</script>

<g data-testid="gz-craftsman-{craftsman.id}">
    <image
        href={craftsman.href}
        x={box.x + 2}
        y={box.y + 2}
        width={box.width - 4}
        height={box.height - 4}
        preserveAspectRatio="none"
    ></image>
    <rect
        class="owner"
        x={box.x + 5}
        y={box.y + 5}
        width={box.width - 10}
        height={box.height - 10}
        stroke={craftsman.colors.fill}
    ></rect>
    <rect class="edge" x={box.x + 1} y={box.y + 1} width={box.width - 2} height={box.height - 2}
    ></rect>
    {#if craftsman.price !== undefined}
        <circle {cx} {cy} r="23" fill={craftsman.colors.fill} stroke="#17110e" stroke-width="3"
        ></circle>
        <text x={cx} y={cy + 34 * SKRANJI_SHIFT} font-size="34" fill={craftsman.colors.ink}
            >{craftsman.price}</text
        >
    {/if}
</g>

<style>
    .owner {
        fill: none;
        stroke-width: 8;
    }
    .edge {
        fill: none;
        stroke: #17110e;
        stroke-width: 2;
    }
    text {
        font-family: var(--gz-display);
        font-weight: 700;
        text-anchor: middle;
        pointer-events: none;
    }
</style>
