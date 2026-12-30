<script lang="ts">
    import ScoreDisc from '$lib/components/pieces/ScoreDisc.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { scoreWords, type SeatRibbon } from '$lib/model/seatPanel.js'
    import SeatHand from './SeatHand.svelte'

    /** R-3.1 The public count alone, so it is the same whatever the seat has drafted. */
    let {
        id,
        ribbon,
        handCount,
        paint,
        slim,
        scale
    }: {
        id: string
        ribbon: SeatRibbon
        handCount: number | undefined
        paint: SeatPaint
        slim: boolean
        scale: number
    } = $props()

    const Disc = { wide: 36, slim: 30 }
    const BackWidth = 15
</script>

<span class="band" data-seat-band>
    <span class="score" title={scoreWords(ribbon)} data-seat-score={ribbon.score}>
        <ScoreDisc
            {paint}
            score={ribbon.score}
            laurelled={ribbon.leading}
            size={(slim ? Disc.slim : Disc.wide) * scale}
        />
    </span>
    {#if handCount !== undefined}
        <SeatHand {id} {handCount} {paint} back={BackWidth * scale} />
    {/if}
</span>

<style>
    .band {
        position: absolute;
        top: var(--roller);
        right: 0;
        bottom: 0;
        display: flex;
        width: var(--band);
        flex-direction: column;
        align-items: center;
        gap: 0.35em;
        padding-top: 0.2em;
        background-color: var(--seat);
        clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 0.7em), 0 100%);
        color: var(--on-seat);
        line-height: 0;
    }
</style>
