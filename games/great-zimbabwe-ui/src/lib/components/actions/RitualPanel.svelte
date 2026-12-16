<script lang="ts">
    import { CRAFTSMEN, GodId, HUB_FEE, type Monument } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanArt, godArt } from '$lib/utils/art.js'
    import { list } from '$lib/utils/describe.js'
    import { GoodsAim } from '$lib/utils/ritualTradeOff.js'
    import Cattle from '../Cattle.svelte'
    import PowerNote from '../cards/PowerNote.svelte'
    import StoryPicture from '../cards/StoryPicture.svelte'

    const session = getGameSession()
    const ritual = $derived(session.ritual)

    const goods = $derived(
        (ritual?.goods ?? []).map((offer) => {
            const maker = session.gameState.craftsman(offer.good.craftsmanId)
            const hubs = offer.delivery.hubs.length + offer.delivery.inputHubs.length
            return {
                id: [
                    offer.good.craftsmanId,
                    offer.good.resourceCell,
                    offer.good.secondResourceCell,
                    offer.good.input?.craftsmanId,
                    offer.good.input?.resourceCell
                ].join('/'),
                good: CRAFTSMEN[offer.type].good,
                art: craftsmanArt(offer.type, false),
                payments: offer.delivery.payments
                    .map((paid) => ({
                        to:
                            paid.playerId === session.myPlayerId
                                ? 'you'
                                : session.nameOf(paid.playerId),
                        amount: paid.amount - paid.toOvia
                    }))
                    .filter((paid) => paid.amount > 0),
                toOvia: offer.delivery.payments.reduce((sum, paid) => sum + paid.toOvia, 0),
                makerName: session.nameOf(maker.playerId),
                fees: hubs * HUB_FEE,
                cost: offer.cost
            }
        })
    )
    // Ekwensu's plaque is a choice of the player's, so its line holds the choice.
    const plaque = $derived(ritual?.plaque)
    const notes = $derived(
        (ritual?.notes ?? []).filter(
            (note) => !(note.card.kind === 'god' && note.card.godId === GodId.Ekwensu)
        )
    )
    // Hub fees are said by Qamata's card when they go to it.
    const feesToCard = $derived(
        (ritual?.notes ?? []).some(
            (note) => note.card.kind === 'god' && note.card.godId === GodId.Qamata
        )
    )

    const tradeOff = $derived(ritual?.tradeOff)

    function named(monuments: readonly Monument[]): string {
        return list(
            monuments.map(
                (monument) =>
                    `${monument.playerId === session.myPlayerId ? 'your' : `${session.nameOf(monument.playerId)}’s`} level ${monument.level} monument`
            )
        )
    }

    const tradeOffText = $derived.by(() => {
        if (!tradeOff) return ''
        const many = tradeOff.monuments.length > 1
        const which = named(tradeOff.monuments)
        if (tradeOff.kind === 'keeps') {
            return tradeOff.extra > 0
                ? `Keeps ${which} raisable this turn, for ${tradeOff.extra} more than the cheapest goods.`
                : `Keeps ${which} raisable this turn, where the cheapest goods would not.`
        }
        const why = tradeOff.byCattle
            ? 'too few cattle would be left'
            : `these goods use what ${many ? 'they need' : 'it needs'}`
        return `${which.charAt(0).toUpperCase()}${which.slice(1)} can’t be raised after this: ${why}.`
    })
</script>

{#if ritual}
    <div class="ritual" data-testid="gz-ritual">
        <p class="prompt">
            <span class="gz-display title"
                >Raise {ritual.ownerId ? `${session.nameOf(ritual.ownerId)}’s monument ` : ''}to
                level {ritual.level + 1}</span
            >
            <span>
                {ritual.goodsNeeded === 1 ? 'One good' : `${ritual.goodsNeeded} goods`}.
                {#if ritual.choices.size > 0 || ritual.spare.size > 0}
                    Press a dashed mark to use it, or one in use to leave it out.
                {/if}
            </span>
        </p>
        <ul class="goods">
            {#each goods as good (good.id)}
                <li>
                    <img src={good.art} alt={good.good} />
                    <span class="pay">
                        {#each good.payments as paid, index (index)}
                            <span>{paid.amount} to {paid.to}</span>
                        {/each}
                        {#if good.toOvia > 0}<span>{good.toOvia} to Ovia</span>{/if}
                        {#if good.fees > 0}<span
                                >{good.fees} {feesToCard ? 'to Qamata' : 'in hub fees'}</span
                            >{/if}
                    </span>
                    <span class="cost"><Cattle count={good.cost} /></span>
                </li>
            {/each}
        </ul>
        {#if tradeOff}
            <p
                class="trade-off"
                class:blocks={tradeOff.kind === 'blocks'}
                data-testid="gz-trade-off"
            >
                <span class="monuments">
                    {#each tradeOff.monuments as monument (monument.cell)}
                        <StoryPicture
                            picture={{
                                kind: 'level',
                                level: monument.level,
                                playerId: monument.playerId
                            }}
                            squarePx={11}
                        />
                    {/each}
                </span>
                <span class="text">{tradeOffText}</span>
                {#if tradeOff.kind === 'keeps'}
                    <button
                        type="button"
                        class="gz-button quiet switch"
                        onclick={() => session.aimGoods(GoodsAim.Cheapest)}
                        >Cheapest: <Cattle count={tradeOff.cheapestCost} /></button
                    >
                {:else if tradeOff.keepOpenCost !== undefined}
                    <button
                        type="button"
                        class="gz-button quiet switch"
                        onclick={() => session.aimGoods(GoodsAim.KeepOpen)}
                        >Keep {tradeOff.monuments.length > 1 ? 'them' : 'it'} open: <Cattle
                            count={tradeOff.keepOpenCost}
                        /></button
                    >
                {/if}
            </p>
        {/if}
        {#if notes.length > 0 || plaque}
            <ul class="powers" aria-label="Cards at work">
                {#each notes as note (note.key)}
                    <li><PowerNote {note} /></li>
                {/each}
                {#if plaque}
                    <li class="plaque" data-testid="gz-plaque">
                        <img src={godArt(GodId.Ekwensu)} alt="" />
                        <b class="gz-display">Ekwensu</b>
                        <span>covers</span>
                        <span class="stepper">
                            <button
                                type="button"
                                class="gz-button quiet step"
                                aria-label="Less from the plaque"
                                disabled={ritual.fromPlaque <= plaque.least}
                                onclick={() => session.takeFromPlaque(ritual.fromPlaque - 1)}
                                >−</button
                            >
                            <span class="amount gz-display">{ritual.fromPlaque}</span>
                            <button
                                type="button"
                                class="gz-button quiet step"
                                aria-label="More from the plaque"
                                disabled={ritual.fromPlaque >= plaque.most}
                                onclick={() => session.takeFromPlaque(ritual.fromPlaque + 1)}
                                >+</button
                            >
                        </span>
                        <span>cattle owed to {session.nameOf(plaque.ownerId)}’s craftsmen</span>
                    </li>
                {/if}
            </ul>
        {/if}
        <div class="commit">
            <button
                type="button"
                class="gz-button"
                disabled={!session.canAct}
                onclick={() => session.raiseMonument()}
                >Raise for {ritual.cost - ritual.fromPlaque} cattle</button
            >
            <span class="back">
                {#if ritual.hubFees > 0 && !feesToCard}
                    <span>{ritual.hubFees} of it in hub fees.</span>
                {/if}
                {#if ritual.returned > 0}
                    <span>{ritual.returned} comes back in Revenues.</span>
                {/if}
            </span>
        </div>
    </div>
{/if}

<style>
    .ritual {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .prompt {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        align-items: baseline;
        margin: 0;
        font-size: 13px;
        color: var(--gz-bone-dim);
    }
    .title {
        font-size: 18px;
        color: var(--gz-ochre);
    }
    .goods {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .goods li {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 9px 4px 5px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
    }
    .goods img {
        height: 38px;
        width: auto;
        border-radius: 2px;
    }
    .trade-off {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-size: 12.5px;
        line-height: 1.3;
        color: var(--gz-bone-dim);
    }
    .trade-off.blocks .text {
        color: var(--gz-bone);
    }
    .trade-off .monuments {
        display: flex;
        flex: none;
        gap: 3px;
    }
    .trade-off .text {
        flex: 1;
        min-width: 0;
    }
    .switch {
        flex: none;
        min-height: 28px;
        padding: 2px 10px;
        font-size: 13px;
        white-space: nowrap;
    }
    .powers {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        margin: 0;
        padding: 0;
        list-style: none;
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
    .plaque {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
    }
    .plaque img {
        height: 26px;
        width: auto;
        border-radius: 2px;
    }
    .plaque b {
        font-size: 14px;
        color: var(--gz-ochre);
    }
    .stepper {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }
    .step {
        min-height: 28px;
        width: 30px;
        padding: 0;
        font-size: 17px;
    }
    .amount {
        min-width: 20px;
        font-size: 18px;
        font-weight: 700;
        text-align: center;
    }
    .commit {
        display: flex;
        gap: 12px;
        align-items: center;
    }
    .commit button {
        flex: none;
    }
    .back {
        display: flex;
        flex-wrap: wrap;
        gap: 0 6px;
        min-width: 0;
        font-size: 12.5px;
        line-height: 1.25;
        color: var(--gz-bone-dim);
    }
    @media (max-width: 639px) {
        .ritual {
            gap: 5px;
        }
        .prompt {
            font-size: 12px;
        }
        .title {
            font-size: 16px;
        }
        .goods {
            gap: 4px;
        }
        .goods li {
            gap: 5px;
            padding: 3px 6px 3px 3px;
        }
        .goods img {
            height: 30px;
        }
        .pay {
            display: none;
        }
        .cost {
            font-size: 16px;
        }
        .commit {
            gap: 8px;
        }
        .back {
            font-size: 12px;
        }
    }
</style>
