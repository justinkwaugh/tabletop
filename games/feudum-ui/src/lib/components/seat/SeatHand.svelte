<script lang="ts">
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import { scoreShade } from '$lib/model/scoreShade.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { CardBox } from '$lib/utils/cardShape.js'

    /** R-3.1 */
    let {
        id,
        handCount,
        paint,
        back,
        beside = false
    }: {
        id: string
        handCount: number
        paint: SeatPaint
        back: number
        beside?: boolean
    } = $props()

    const BackOverlap = { under: 0.72, beside: 0.62 }
    let step = $derived(-back * (beside ? BackOverlap.beside : BackOverlap.under))
    let backPaint = $derived({ ...paint, fill: scoreShade(paint.fill) })
</script>

<span
    {id}
    class="hand"
    class:beside
    role="img"
    aria-label="{handCount} in hand"
    title="{handCount} in hand"
    data-hand-backs={handCount}
>
    <span class="backs">
        {#each { length: handCount }, index (index)}
            <span style:margin-left={index === 0 ? undefined : `${step}px`}>
                <ActionCardFace faceShown={false} paint={backPaint} width={back} />
            </span>
        {:else}
            <span
                class="none"
                style:width="{back}px"
                style:height="{(back * CardBox.height) / CardBox.width}px"
                data-hand-none
            ></span>
        {/each}
    </span>
    <span class="count">{handCount}</span>
</span>

<style>
    .hand {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.3em;
        line-height: 0;
    }

    .hand.beside {
        flex-direction: row;
        gap: 0.35em;
    }

    /* A back's own tooltip would name it over the count's. */
    .backs {
        display: flex;
        pointer-events: none;
    }

    .none {
        border: 1px solid currentColor;
        border-radius: 2px;
    }

    .count {
        font-family: var(--feudum-font-number);
        font-size: 1.15em;
        font-weight: 800;
        line-height: 1;
    }
</style>
