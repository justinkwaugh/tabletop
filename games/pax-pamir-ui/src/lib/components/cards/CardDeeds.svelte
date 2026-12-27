<script lang="ts">
    import {
        AskKind,
        SPECIAL_ACTION_NAMES,
        Side,
        askProblem,
        discardsFree,
        isTopple,
        offered,
        standingOffer,
        tableauDefinition,
        tollTotal,
        wazirName
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import LentDeeds from './LentDeeds.svelte'
    import LoyaltyWarning from './LoyaltyWarning.svelte'
    import Stepper from '../actions/Stepper.svelte'

    // What the player can do with a card on their turn, each with its price, and why not. It stays
    // in view at the foot of the card's sheet.
    let { cardId }: { cardId: number } = $props()

    const session = getGameSession()
    const state = $derived(session.gameState)
    const topple = $derived(isTopple(cardId))
    const card = $derived(tableauDefinition(cardId))
    const { slot, holderId, inMyTableau, inMyHand: mine } = $derived(session.placeOf(cardId))
    const specials = $derived(card && inMyTableau ? session.specialsOf(cardId) : [])
    const wazirs = $derived(
        card && inMyTableau && session.myPlayerId ? session.wazirsOf(session.myPlayerId) : []
    )
    // A reason all of them share is given once.
    const hindrances = $derived.by(() => {
        const problems = new Set(specials.map(({ problem }) => problem))
        const [shared] = problems
        if (problems.size === 1) return shared ? [`${shared}.`] : []
        return specials.flatMap(({ action, problem }) =>
            problem ? [`${SPECIAL_ACTION_NAMES[action]}: ${problem}.`] : []
        )
    })

    const price = $derived(session.priceOf(cardId))
    const buying = $derived(session.acting && slot ? session.buyProblem(cardId) : undefined)
    const playing = $derived(session.acting && mine ? session.playProblem(cardId) : undefined)
    const tolls = $derived(mine ? session.tolls(cardId) : [])
    const toll = $derived(
        card && session.myPlayerId ? tollTotal(state, session.myPlayerId, card.region) : 0
    )
    const turns = $derived(
        card?.patriot && mine && card.patriot !== session.myState?.loyalty
            ? card.patriot
            : undefined
    )
    const firstCard = $derived((session.myState?.tableau.length ?? 0) === 0)
    const freeDiscards = $derived(
        session.myPlayerId !== undefined && discardsFree(state, session.myPlayerId)
    )
    const secondDiscard = $derived(state.turn.discards % 2 === 1)

    // What the holder has offered to sell the card for, after refusing less.
    const standing = $derived.by(() => {
        if (holderId === undefined) return undefined
        const ask = { kind: AskKind.Card, playerId: holderId, cardId, rupees: 0 } as const
        const found = standingOffer(state, ask)
        return found && offered(found)
    })
    let offer = $derived(Math.min(standing ?? 1, session.myState?.rupees ?? 0))
    const asking = $derived.by(() => {
        const playerId = session.myPlayerId
        if (!session.acting || holderId === undefined || mine || !playerId) return undefined
        const ask = {
            kind: AskKind.Card,
            playerId: holderId,
            cardId,
            rupees: offer
        } as const
        return { ask, problem: askProblem(state, playerId, ask) }
    })
    const bargains = $derived.by(() => {
        const playerId = session.myPlayerId
        if (!session.acting || !card || !mine || !playerId) return []
        return tolls
            .filter((each) => each.amount > 0)
            .map(({ playerId: ownerId, amount }) => {
                const toll = {
                    kind: AskKind.Toll,
                    playerId: ownerId,
                    region: card.region,
                    rupees: amount
                } as const
                const standing = standingOffer(state, toll)
                const rupees = standing ? offered(standing) : amount
                return {
                    playerId: ownerId,
                    standing,
                    asks: session.lowerAsks({ ...toll, rupees })
                }
            })
            .filter((each) => each.standing || each.asks.length > 0)
    })
</script>

<div class="deeds">
    {#if slot && session.acting && price !== undefined}
        <div class="deed">
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || buying !== undefined}
                onclick={() => session.buy(cardId)}
            >
                {topple ? 'Topple' : 'Buy'}
                {#if price > 0}for <Rupees count={price} size={18} />{:else}for free{/if}
            </button>
            {#if slot.card.rupees > 0}
                <span class="gain"
                    >and collect the <Rupees count={slot.card.rupees} size={16} /> on it</span
                >
            {/if}
            {#if buying}<p class="why">{buying}.</p>{/if}
        </div>
    {/if}
    {#if mine && session.acting}
        <div class="deed">
            {#each firstCard ? [Side.Right] : [Side.Left, Side.Right] as side (side)}
                <button
                    type="button"
                    class="pp-button"
                    disabled={!session.canAct || playing !== undefined}
                    onclick={() => session.play(cardId, side)}
                    >{firstCard ? 'Play' : `Play on the ${side}`}{#if toll > 0}
                        {' '}for <Rupees count={toll} size={18} />{/if}</button
                >
            {/each}
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct || session.discardProblem !== undefined}
                onclick={() => session.discard(cardId)}
                >Discard{#if freeDiscards}{' '}for no action{/if}{#if secondDiscard}{' '}and take a
                    rupee{/if}</button
            >
            {#if playing}<p class="why">{playing}.</p>{/if}
            {#if turns}
                <p class="why">
                    <LoyaltyWarning empire={turns} />
                </p>
            {/if}
        </div>
        {#each bargains as bargain (bargain.playerId)}
            <div class="deed">
                {#if bargain.standing}
                    {@const { standing } = bargain}
                    <button
                        type="button"
                        class="pp-button"
                        disabled={!session.canAct}
                        onclick={() => session.ask(standing)}
                        >Accept {session.nameOf(bargain.playerId)}’s offer to take
                        <Rupees count={offered(standing)} size={18} /></button
                    >
                {/if}
                {#if bargain.asks.length > 0}
                    <span class="note">Ask {session.nameOf(bargain.playerId)} to take only</span>
                {/if}
                {#each bargain.asks as ask (ask.rupees)}
                    <button
                        type="button"
                        class="pp-button quiet small"
                        disabled={!session.canAct}
                        onclick={() => session.ask(ask)}
                        ><Rupees count={ask.rupees} size={16} /></button
                    >
                {/each}
            </div>
        {/each}
    {/if}
    {#if asking && session.myState}
        <div class="deed">
            <Stepper
                value={offer}
                least={0}
                most={Math.min(standing ?? Infinity, session.myState.rupees)}
                label="Rupees to offer"
                onchange={(value) => (offer = value)}
            />
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || asking.problem !== undefined}
                onclick={() => session.ask(asking.ask)}
                >{#if offer === standing}Buy it for <Rupees count={offer} size={18} />{:else}Offer <Rupees
                        count={offer}
                        size={18}
                    /> for it{/if}</button
            >
            <p class="why">
                {asking.problem
                    ? `${asking.problem}.`
                    : offer === standing
                      ? 'They have offered it for that. It takes one of your actions.'
                      : 'It takes one of your actions if they agree.'}
            </p>
        </div>
    {/if}
    {#if specials.length > 0}
        <div class="deed">
            {#each specials as { action, free, problem } (action)}
                <button
                    type="button"
                    class="pp-button"
                    disabled={!session.canAct || problem !== undefined}
                    onclick={() => session.startSpecial(cardId, action)}
                >
                    <ActionPlate {action} height={20} />
                    {SPECIAL_ACTION_NAMES[action]}{free ? ', free' : ''}
                </button>
            {/each}
            {#each hindrances as hindrance (hindrance)}<p class="why">
                    {hindrance}
                </p>{/each}
        </div>
    {/if}
    {#each wazirs as { region } (region)}
        <LentDeeds {region} {cardId} label={wazirName(region)} />
    {/each}
</div>

<style>
    .deeds {
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 14.5px;
        line-height: 1.35;
    }
    .deed {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
    }
    p {
        margin: 0;
    }
    .why {
        flex-basis: 100%;
        color: var(--pp-camel);
    }
    .note {
        color: var(--pp-dim);
    }
</style>
