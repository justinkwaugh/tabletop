<script lang="ts">
    import { CRAFTSMEN, HUB_FEE, hubsPassed, isRaiseMonument } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanArt } from '$lib/utils/art.js'
    import { storyText, actionStory, isCraftsmanType } from '$lib/utils/describe.js'
    import { modal } from '$lib/utils/modal.js'
    import BoardSnapshot from './board/BoardSnapshot.svelte'
    import { boardSize } from './board/Board.svelte'
    import ActionLine from './cards/ActionLine.svelte'
    import Cattle from './Cattle.svelte'

    const session = getGameSession()
    const shown = $derived(session.historyMap)

    const feesToQamata = $derived(
        isRaiseMonument(shown?.action) && shown.action.metadata?.hubFeesToPlayerId !== undefined
    )
    const goods = $derived(
        (shown?.goods ?? []).map((good) => {
            const { delivery } = good
            const fees = hubsPassed(delivery) * HUB_FEE
            return {
                good,
                name: isCraftsmanType(delivery.type) ? CRAFTSMEN[delivery.type].good : 'good',
                art: isCraftsmanType(delivery.type) ? craftsmanArt(delivery.type, false) : '',
                payments: delivery.payments
                    .map((paid) => ({
                        to:
                            paid.playerId === session.myPlayerId
                                ? 'you'
                                : session.nameOf(paid.playerId),
                        amount: paid.amount - paid.toOvia
                    }))
                    .filter((paid) => paid.amount > 0),
                toOvia: delivery.payments.reduce((sum, paid) => sum + paid.toOvia, 0),
                fees,
                cost: delivery.payments.reduce((sum, paid) => sum + paid.amount, fees)
            }
        })
    )
</script>

{#if shown}
    {@const size = boardSize(shown.state.players.length)}
    {@const story = actionStory(shown.action)}
    <dialog
        class="history-map gz-table"
        aria-label="The map at this step"
        data-testid="gz-history-map"
        style:--map-ratio={size.width / size.height}
        style:--above-map={goods.length > 0 ? '172px' : '110px'}
        {@attach modal}
        onclose={() => session.closeHistoryMap()}
        onclick={(event) => {
            if (event.target === event.currentTarget) session.closeHistoryMap()
        }}
    >
        <div class="sheet">
            <header>
                <p class="step"><ActionLine action={shown.action} /></p>
                <button
                    type="button"
                    class="gz-button quiet"
                    onclick={() => session.closeHistoryMap()}>Close</button
                >
            </header>
            {#if goods.length > 0}
                <div class="goods">
                    <ul aria-label="Goods of the ritual">
                        {#each goods as each, index (index)}
                            <li>
                                <button
                                    type="button"
                                    class="good"
                                    aria-pressed={shown.traced === each.good}
                                    onclick={() => session.traceHistoryGood(each.good)}
                                >
                                    <img src={each.art} alt={each.name} />
                                    <span class="pay">
                                        {#each each.payments as paid, at (at)}
                                            <span>{paid.amount} to {paid.to}</span>
                                        {/each}
                                        {#if each.toOvia > 0}<span>{each.toOvia} to Ovia</span>{/if}
                                        {#if each.fees > 0}<span
                                                >{each.fees}
                                                {feesToQamata ? 'to Qamata' : 'in hub fees'}</span
                                            >{/if}
                                    </span>
                                    <span class="cost"><Cattle count={each.cost} /></span>
                                </button>
                            </li>
                        {/each}
                    </ul>
                    <p class="hint">Press a good to see how it came to the monument.</p>
                </div>
            {/if}
            <div class="gz-frieze"></div>
            <div class="map">
                <BoardSnapshot
                    state={shown.state}
                    pieces={shown.traced?.pieces ?? shown.pieces}
                    lines={shown.traced?.lines}
                    label={story
                        ? `The map after this step: ${storyText(story, (id) => session.nameOf(id))}`
                        : 'The map after this step'}
                />
            </div>
        </div>
    </dialog>
{/if}

<style>
    /* As wide as the map can be drawn whole under the heading. */
    .history-map {
        width: min(100vw - 16px, (100dvh - var(--above-map)) * var(--map-ratio));
        max-width: none;
        max-height: none;
        margin: auto;
        padding: 0;
        border: 2px solid var(--gz-ochre);
        border-radius: 10px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        overflow: hidden;
    }
    .history-map::backdrop {
        background: rgb(10 7 5 / 0.72);
    }
    .sheet {
        display: flex;
        flex-direction: column;
    }
    header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 48px;
        padding: 6px 10px;
    }
    .step {
        margin: 0;
        font-size: 14px;
        line-height: 1.35;
    }
    .goods {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        padding: 0 10px 8px;
    }
    .goods ul {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .good {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 46px;
        padding: 4px 9px 4px 5px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .good:hover {
        border-color: var(--gz-bone-dim);
    }
    .good[aria-pressed='true'] {
        border-color: var(--gz-ochre);
        background: var(--gz-char);
    }
    .good img {
        height: 34px;
        width: auto;
        border-radius: 2px;
    }
    .pay {
        display: flex;
        flex-direction: column;
        font-size: 11.5px;
        line-height: 1.2;
        color: var(--gz-bone-dim);
    }
    .cost {
        display: flex;
        align-items: center;
        gap: 3px;
        font-family: var(--gz-display);
        font-size: 18px;
        font-weight: 700;
    }
    .hint {
        margin: 0;
        font-size: 12px;
        color: var(--gz-bone-dim);
    }
    .map {
        aspect-ratio: var(--map-ratio);
    }
    @media (max-width: 639px) {
        .goods ul {
            gap: 4px;
        }
        .good {
            gap: 5px;
            padding: 3px 6px 3px 4px;
        }
        .good img {
            height: 30px;
        }
        .pay {
            font-size: 11px;
        }
        .cost {
            font-size: 16px;
        }
    }
</style>
