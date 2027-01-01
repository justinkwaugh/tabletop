<script lang="ts">
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        placeWidthOf,
        TaxScrollRod,
        TaxScrollRodEnd,
        TaxScrollRodLap,
        TaxScrollRodReach,
        TaxScrollRule,
        TaxScrollRuleRoom,
        type TaxScrollPlace
    } from '$lib/model/taxScrollPlace.js'

    let { place }: { place: TaxScrollPlace } = $props()

    const gameSession = getGameSession()
    const { afterGlide } = gameSession.cardGlide
    let look = $derived(place.look)

    function rollUp(_node: Element) {
        return {
            duration: gameSession.taxScrollAnimator.rollUpMs,
            css: (t: number) => `transform: scaleY(${t}); transform-origin: 50% 0%`
        }
    }
</script>

<svelte:window
    onpointerdown={() => {
        if (gameSession.taxScrollAnimator.shown) {
            gameSession.closeTaxScroll()
        }
    }}
/>

{#snippet rod()}
    <span class="rod" aria-hidden="true">
        <span class="end first"></span>
        <span class="end last"></span>
    </span>
{/snippet}

{#snippet coin()}
    <svg width={look.piece} height={look.piece} viewBox="0 0 {look.piece} {look.piece}">
        <ShillingToken value={1} size={look.piece} x={0} y={0} />
    </svg>
{/snippet}

{#snippet total()}
    <div class="total" data-tax-total>
        <span>{place.total}</span>
        {@render coin()}
    </div>
{/snippet}

<div
    class="stand"
    style:left="{place.left}px"
    style:bottom="{place.foot}px"
    style:width="{place.width}px"
    style:height="{place.height}px"
    style:--rod="{TaxScrollRod}px"
    style:--rod-lap="{-TaxScrollRodLap}px"
    style:--rod-reach="{TaxScrollRodReach}px"
    style:--rod-end="{TaxScrollRodEnd}px"
    style:--row="{look.row}px"
    style:--piece-gap="{look.pieceGap}px"
    style:--total="{look.total}px"
    style:--rule="{TaxScrollRule}px"
    style:--under-rule="{TaxScrollRuleRoom}px"
    in:afterGlide|global
>
    <div
        class="scroll"
        role="status"
        aria-label="Tax: {place.total} shillings"
        data-tax-scroll={place.total}
        {@attach gameSession.taxScrollAnimator.scroll}
        out:rollUp|global
    >
        {@render rod()}
        <div
            class="sheet"
            class:under={place.totalUnder}
            style:padding="{look.pad.y}px {look.pad.x}px"
            style:row-gap="{look.rowGap}px"
            style:font-size="{look.text}px"
            style:--gap="{look.gap}px"
            style:--rule-room="{look.pad.x}px"
            aria-hidden="true"
        >
            {#each place.rows as row, at (at)}
                <div class="row">
                    {#each row as { spaceId, kind, shillings } (spaceId)}
                        <div
                            class="place"
                            style:width="{placeWidthOf(look)}px"
                            data-tax-place={spaceId}
                        >
                            <svg
                                width={look.piece}
                                height={look.piece}
                                viewBox="0 0 {look.piece} {look.piece}"
                            >
                                <LocationDisc {kind} size={look.piece} x={0} y={0} />
                            </svg>
                            <span>+{shillings}</span>
                            {@render coin()}
                        </div>
                    {/each}
                    {#if !place.totalUnder && at === place.rows.length - 1}
                        {@render total()}
                    {/if}
                </div>
            {/each}
            {#if place.totalUnder}
                {@render total()}
            {/if}
        </div>
        {@render rod()}
    </div>
</div>

<style>
    .stand {
        position: absolute;
        z-index: 19;
        pointer-events: none;

        --sheet-light: color-mix(
            in srgb,
            var(--feudum-parchment-light) 70%,
            var(--feudum-parchment-picked)
        );
        --sheet-shade: color-mix(
            in srgb,
            var(--feudum-parchment-shade) 50%,
            var(--feudum-parchment-picked)
        );
        --sheet-edge: color-mix(
            in srgb,
            var(--feudum-parchment-shade) 70%,
            var(--feudum-parchment-gold)
        );
        --curl: color-mix(in srgb, var(--feudum-wood-dark) 40%, transparent);
        --drop: 0 6px 10px color-mix(in srgb, var(--feudum-halo) 65%, transparent);
    }

    .scroll {
        display: flex;
        height: 100%;
        flex-direction: column;
        padding-inline: calc(var(--rod-reach) + var(--rod-end));
    }

    .sheet {
        display: flex;
        flex: 1;
        flex-direction: column;
        background:
            linear-gradient(var(--curl), transparent 9px),
            linear-gradient(to top, var(--curl), transparent 9px),
            radial-gradient(
                ellipse at center,
                var(--sheet-light) 45%,
                var(--sheet-shade) 85%,
                var(--sheet-edge) 100%
            );
        box-shadow: var(--drop);
        color: var(--feudum-ink);
        font-family: var(--feudum-font-text);
        font-weight: 700;
        line-height: var(--row);
    }

    .rod {
        position: relative;
        z-index: 1;
        display: block;
        flex-shrink: 0;
        height: var(--rod);
        margin-inline: calc(-1 * var(--rod-reach));
        border: 1px solid var(--feudum-wood-dark);
        border-radius: 7px;
        background: linear-gradient(
            color-mix(in srgb, var(--feudum-parchment-shade) 60%, var(--feudum-parchment-edge)),
            var(--sheet-light) 38%,
            var(--sheet-edge) 62%,
            color-mix(in srgb, var(--feudum-parchment-edge) 70%, var(--feudum-wood-dark))
        );
    }

    .rod:first-child {
        margin-bottom: var(--rod-lap);
    }

    .rod:last-child {
        margin-top: var(--rod-lap);
        box-shadow: var(--drop);
    }

    .end {
        position: absolute;
        top: 0;
        bottom: 0;
        width: var(--rod-end);
        border: 1px solid var(--feudum-ink);
        background: linear-gradient(
            var(--feudum-good-wood),
            var(--feudum-wood-dark) 60%,
            color-mix(in srgb, var(--feudum-wood-dark) 50%, var(--feudum-ink))
        );
    }

    .end.first {
        right: 100%;
        border-radius: 6px 3px 3px 6px;
    }

    .end.last {
        left: 100%;
        border-radius: 3px 6px 6px 3px;
    }

    .row,
    .place,
    .total {
        display: flex;
        height: var(--row);
        align-items: center;
        justify-content: center;
    }

    .row {
        gap: var(--gap);
    }

    .place,
    .total {
        gap: var(--piece-gap);
    }

    .total {
        border-left: var(--rule) solid var(--feudum-ink);
        padding-left: var(--rule-room);
        font-size: var(--total);
    }

    .under .total {
        height: calc(var(--rule) + var(--under-rule) + var(--row));
        border-top: var(--rule) solid var(--feudum-ink);
        border-left: none;
        padding-top: var(--under-rule);
        padding-left: 0;
    }
</style>
