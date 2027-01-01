<script lang="ts">
    import { stageTabShape } from '$lib/animators/scoreTabs.js'
    import { paidPoints } from '$lib/model/dawnScores.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    /** R-6.2 */
    let { paint, vp, phone }: { paint: SeatPaint; vp: number; phone: boolean } = $props()

    let shape = $derived(stageTabShape(phone))
</script>

<span
    class="sum"
    class:lost={vp < 0}
    style:height="{shape.height}px"
    style:padding="0 {shape.right}px 0 {shape.left}px"
    style:gap="{shape.gap}px"
    style:font-size="{shape.font}px"
    style:border-radius="{shape.height / 3}px"
>
    <i
        style:width="{shape.picture}px"
        style:height="{shape.picture}px"
        style:background-color={paint.fill}
    ></i>
    {paidPoints(vp)}
</span>

<style>
    .sum {
        display: inline-flex;
        align-items: center;
        box-sizing: border-box;
        border: 1.5px solid var(--feudum-accent);
        background: var(--feudum-surface-raised);
        color: var(--feudum-accent-light);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .lost {
        border-color: var(--feudum-danger);
        color: var(--feudum-danger);
    }

    i {
        flex: none;
        box-sizing: border-box;
        border: 1.5px solid var(--feudum-text);
        border-radius: 50%;
    }
</style>
