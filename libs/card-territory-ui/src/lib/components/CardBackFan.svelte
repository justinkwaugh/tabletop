<script lang="ts">
    import backUrl from '../images/card-back.webp'
    import { cardRules } from '../board/cardRules.js'
    import { backLook } from '../board/cardBacks.js'
    import CardBack from './CardBack.svelte'
    import { getTableSession } from '../model/tableContext.svelte.js'

    // A few cards face down, fanned as a hand is, for a button that hands over or takes that
    // many unseen: one card upright, or several turned about their feet.
    let { count, height = 24 }: { count: number; height?: number } = $props()

    const uid = $props.id()
    const session = getTableSession()
    // The backs as the table draws them: the tarot's, or white or black with the emblem.
    const look = $derived(backLook(session.faces))
    // The title's own tall card: a tarot card's 7:12, as the back picture is, so it is drawn at the
    // card's box rather than fitted by "slice", which browsers disagree on (docs/phone-rendering.md).
    const CARD = { width: 14, height: (14 * cardRules.tallLong) / 140 }
    const STEP = 16
    const angles = $derived(
        Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * STEP)
    )
    // Room for the outermost cards' corners as they turn.
    const half = $derived(CARD.width / 2 + Math.max(0, count - 1) * 4.6)
</script>

<svg
    class="fan"
    viewBox="{-half} {-CARD.height - 1.5} {half * 2} {CARD.height + 3}"
    style:height="{height}px"
    aria-hidden="true"
>
    <defs>
        <clipPath id="{uid}-card">
            <rect
                x={-CARD.width / 2}
                y={-CARD.height}
                width={CARD.width}
                height={CARD.height}
                rx="1.6"
            ></rect>
        </clipPath>
    </defs>
    {#each angles as angle, index (index)}
        <g transform="rotate({angle} 0 2)">
            {#if look === 'tarot'}
                <image
                    href={backUrl}
                    x={-CARD.width / 2}
                    y={-CARD.height}
                    width={CARD.width}
                    height={CARD.height}
                    preserveAspectRatio="none"
                    clip-path="url(#{uid}-card)"
                ></image>
                <rect
                    x={-CARD.width / 2}
                    y={-CARD.height}
                    width={CARD.width}
                    height={CARD.height}
                    rx="1.6"
                    fill="none"
                    stroke="#f3ead6"
                    stroke-width="1.1"
                ></rect>
            {:else}
                <!-- The minimal back, as on the board. -->
                <g transform="translate(0 {-CARD.height / 2}) scale({CARD.width / 140})">
                    <CardBack width={140} height={cardRules.tallLong} {look} />
                </g>
            {/if}
        </g>
    {/each}
</svg>

<style>
    .fan {
        display: inline-block;
        vertical-align: middle;
        width: auto;
    }
</style>
