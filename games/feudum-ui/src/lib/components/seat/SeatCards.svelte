<script lang="ts">
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { cardWords, useWords } from '$lib/model/seatPanel.js'
    import type { SeatCardsItem } from '$lib/model/seatLines.js'
    import { CardBox } from '$lib/utils/cardShape.js'
    import { CardVeil } from '$lib/utils/cardVeil.js'

    let {
        items,
        paint,
        scale,
        still
    }: {
        items: readonly SeatCardsItem[]
        paint: SeatPaint
        scale: number
        still: boolean
    } = $props()

    const ofSeat = {}
    const CardWidth = 24
    let width = $derived(CardWidth * scale)
    let height = $derived((width * CardBox.height) / CardBox.width)
</script>

<div
    class="flex flex-wrap items-center gap-x-[0.45em] gap-y-[0.35em]"
    style:--card-width="{width}px"
    style:--card-height="{height}px"
    style:--card-veil={CardVeil}
    style:min-height="{height}px"
    data-seat-line="cards"
    data-seat-section="cards"
>
    {#each items as entry, index (index)}
        {#if entry.item === 'choosing'}
            <!-- R-3.1 A hand still being chosen shows one back. -->
            <span
                class="flex"
                role="img"
                aria-label="choosing"
                title="choosing"
                data-pouch="choosing"><ActionCardFace faceShown={false} {paint} {width} /></span
            >
        {:else}
            {@const card = entry.card}
            {@const played = entry.item === 'played' ? entry.card : undefined}
            {@const copied = played?.copied}
            {@const ended = played?.ended}
            {@const forfeited = played?.use === 'forfeited'}
            {@const name = `${card.name} card`}
            {@const use = played && useWords(played)}
            {@const words = played ? cardWords(played) : name}
            <div
                class="card"
                class:turned={played?.use === 'defend-flip'}
                class:copy={copied}
                title={words}
                data-card-mark={played?.mark}
            >
                {#if copied}
                    <div
                        class="face under"
                        class:ended
                        aria-hidden="true"
                        data-card-copied={copied.kind}
                    >
                        <ActionCardFace
                            faceShown={true}
                            kind={copied.kind}
                            number={copied.number}
                            {paint}
                            {width}
                        />
                    </div>
                {/if}
                <div class="lying">
                    <Enlargeable
                        tag="div"
                        off={still}
                        among={ofSeat}
                        label={name}
                        detail={use}
                        face={() => ({
                            kind: 'card',
                            faceShown: true,
                            card: card.kind,
                            number: card.number,
                            paint
                        })}
                    >
                        <div
                            class="face"
                            class:gilt={played?.use === 'special' && !copied}
                            class:ended
                            role="img"
                            aria-label={words}
                            data-seat-card={card.kind}
                            data-card-played={played ? '' : undefined}
                            data-card-ended={ended ? '' : undefined}
                        >
                            <div class:grey={forfeited}>
                                <ActionCardFace
                                    faceShown={true}
                                    kind={card.kind}
                                    number={card.number}
                                    {paint}
                                    {width}
                                />
                            </div>
                            {#if forfeited}
                                <svg
                                    class="cross"
                                    viewBox="0 0 16 16"
                                    aria-hidden="true"
                                    data-card-cross
                                >
                                    <path d="M3 3 L13 13 M13 3 L3 13"></path>
                                </svg>
                            {/if}
                        </div>
                    </Enlargeable>
                </div>
            </div>
        {/if}
    {/each}
</div>

<style>
    .card {
        --gilt-edge: 0.17em;
        position: relative;
    }

    /* The face's own title says less than the card's, and would show in its place. */
    .face {
        position: relative;
        pointer-events: none;
    }

    .gilt {
        border-radius: 1px;
        box-shadow:
            0 0 0 var(--gilt-edge) var(--feudum-accent),
            0 0 0.6em 0.15em color-mix(in srgb, var(--feudum-accent) 60%, transparent);
    }

    .grey {
        filter: grayscale(1) brightness(0.72) opacity(0.8);
    }

    .cross {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        fill: none;
        stroke: var(--feudum-decline);
        stroke-linecap: round;
        stroke-width: 2.8;
    }

    .turned {
        width: var(--card-height);
        height: var(--card-width);
    }

    .turned .lying {
        position: absolute;
        top: 50%;
        left: 50%;
        translate: -50% -50%;
        rotate: 90deg;
    }

    .copy {
        padding-left: calc(var(--card-width) / 2);
    }

    .copy .under {
        position: absolute;
        top: 0;
        left: 0;
    }

    .copy .lying {
        translate: 0 0.25em;
        box-shadow: -0.15em 0 0.3em color-mix(in srgb, var(--feudum-halo) 55%, transparent);
    }

    .ended::after {
        position: absolute;
        inset: 0;
        border-radius: 1px;
        background: var(--card-veil);
        content: '';
    }

    .gilt.ended {
        box-shadow: 0 0 0 var(--gilt-edge) var(--feudum-accent);
    }

    .gilt.ended::after {
        box-shadow: 0 0 0 var(--gilt-edge) var(--card-veil);
    }
</style>
