<script lang="ts">
    import {
        EMPIRE_NAMES,
        REGION_NAMES,
        SPECIAL_ACTION_NAMES,
        TOPPLES,
        asCapability,
        asHeadline,
        cardName,
        isIsolated,
        isTopple,
        tableauDefinition,
        toppleEndsGame,
        topplesGone
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MODE_NAMES, STAR_USE, actionText, playNotes } from '$lib/utils/cardText.js'
    import { cardArt } from '$lib/utils/art.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import SpyCubes from '../pieces/SpyCubes.svelte'
    import Sheet from '../Sheet.svelte'
    import CardDeeds from './CardDeeds.svelte'
    import NewsDeeds from './NewsDeeds.svelte'
    import NewsNotes from './NewsNotes.svelte'

    // The printed card and what it says in words, over everything that can be done with it now.
    const session = getGameSession()
    const state = $derived(session.gameState)
    const cardId = $derived(session.sheetCardId)
    const topple = $derived(cardId !== undefined && isTopple(cardId))
    const card = $derived(cardId === undefined ? undefined : tableauDefinition(cardId))
    // A card of the expansion that is not one for a tableau.
    const news = $derived(
        cardId !== undefined &&
            (asHeadline(cardId) !== undefined || asCapability(cardId) !== undefined)
    )
    const rank = $derived(cardId !== undefined && card ? state.rankOf(cardId) : 0)
    const augments = $derived(
        cardId === undefined ? [] : (state.ownerOf(cardId)?.tableauCard(cardId)?.augments ?? [])
    )

    const place = $derived(cardId === undefined ? undefined : session.placeOf(cardId))
    const mine = $derived(place?.inMyHand === true)
    const toppleForecast = $derived.by(() => {
        const empire = session.supremeEmpire
        const ends = toppleEndsGame(state, session.rules, empire)
        const deed = 'Buying the Topple now would'
        if (session.rules.nationBuilding) {
            const points = empire ? ' score influence in it as victory points and' : ''
            if (ends) return `${deed}${points} end the game, and the most victory points win.`
            if (empire) {
                return `${deed}${points} clear the map, and everyone takes their whole tableau back in hand.`
            }
        } else if (ends) {
            return empire
                ? `${deed} end the game, and the most influence in it wins.`
                : `${deed} end the game, as it is the last one: the most military stars win, then the most rupees.`
        }
        return `${deed} bring a purge: units are thinned out, and everyone keeps one card of each kind and takes the others back in hand.`
    })
    const spies = $derived(cardId === undefined ? [] : session.spiesOn(cardId))

    const tolls = $derived(mine && cardId !== undefined ? session.tolls(cardId) : [])
    // Whether there is anything to do with the card on this turn, usable now or not.
    const orders = $derived(cardId !== undefined && session.takesOrders(cardId))
    const useful = $derived(
        session.acting &&
            (place?.slot !== undefined ||
                place?.holderId !== undefined ||
                (place?.keeperId !== undefined &&
                    place.keeperId === session.myPlayerId &&
                    cardId !== undefined &&
                    session.hasPower(cardId)) ||
                (place?.inMyTableau &&
                    card !== undefined &&
                    (card.actions.length > 0 ||
                        (session.myPlayerId !== undefined &&
                            session.wazirsOf(session.myPlayerId).length > 0))))
    )

    const where = $derived.by(() => {
        if (!place) return undefined
        const { slot, ownerId, holderId, keeperId, hostId, inMyTableau } = place
        if (slot) return 'In the market'
        if (keeperId) {
            const active = session.capabilitiesOf(keeperId).find((each) => each.cardId === cardId)
            const whose = keeperId === session.myPlayerId ? 'Yours' : session.nameOf(keeperId)
            return `${whose}, ${active?.awake ? 'active' : 'inactive'}`
        }
        if (hostId !== undefined) return `Behind ${cardName(hostId)}, for a star`
        if (state.headlines?.some((each) => each.cardId === cardId)) return 'In force'
        if (ownerId)
            return inMyTableau ? 'In your tableau' : `In play for ${session.nameOf(ownerId)}`
        if (holderId) return mine ? 'In your hand' : `In the hand of ${session.nameOf(holderId)}`
        return undefined
    })
    // What becomes of a card nobody buys by the time it is free.
    const fate = $derived.by(() => {
        if (!place?.slot || (!topple && !card?.patriot)) return undefined
        const ends = topple && topplesGone(state) === TOPPLES.length - 1
        const deed = `A ${topple ? 'Topple' : 'Patriot'} still in the Free column when a turn ends is discarded`
        if (!topple) return `${deed}.`
        return ends
            ? `${deed}. As this is the last one, that ends the game.`
            : `${deed}, to no effect.`
    })
</script>

{#if cardId !== undefined}
    {#snippet deeds()}{#if news}<NewsDeeds {cardId} />{:else}<CardDeeds {cardId} />{/if}{/snippet}
    <Sheet
        title={cardName(cardId)}
        width={topple ? 520 : 660}
        testid="pp-card"
        onclose={() => (session.sheetCardId = undefined)}
        foot={useful || orders ? deeds : undefined}
    >
        <div class="columns">
            <img class="art" src={cardArt(cardId)} alt="" />
            <div class="side">
                {#if where}<p class="where">{where}</p>{/if}

                {#if topple}
                    <p class="verdict">
                        {session.supremeEmpire
                            ? `${EMPIRE_NAMES[session.supremeEmpire]} is supreme.`
                            : 'No empire is supreme.'}
                        {toppleForecast}
                    </p>
                {/if}

                {#if news}<NewsNotes {cardId} />{/if}
                {#if fate}<p class="note">{fate}</p>{/if}
                {#if mine && session.acting && tolls.length > 0 && card}
                    <p class="note">
                        For the tribes in {REGION_NAMES[card.region]} you pay
                        {#each tolls as each, index (each.playerId)}{index > 0 ? ', ' : ''}<Rupees
                                count={each.amount}
                                size={15}
                            /> to {session.nameOf(each.playerId)}{/each}.
                    </p>
                {/if}
                {#if spies.length > 0}
                    <p class="note spies">
                        Spies on it <SpyCubes
                            playerIds={spies.map((spy) => spy.playerId)}
                            size={20}
                        />
                    </p>
                {/if}

                {#if card}
                    <p class="kind">
                        {MODE_NAMES[card.mode]}, {rank}
                        {rank === 1 ? 'star' : 'stars'}, {REGION_NAMES[card.region]}
                    </p>
                    {#if augments.length > 0}
                        <p class="note">
                            {augments.length === 1 ? 'One star comes' : 'Two stars come'} from
                            {augments.map((each) => cardName(each)).join(' and ')}, tucked behind
                            it.
                        </p>
                    {/if}
                    {#if !place?.ownerId && isIsolated(state, card.region)}
                        <p class="note">
                            {REGION_NAMES[card.region]} is closed: none of its cards can be played until
                            the next Topple that is bought.
                        </p>
                    {/if}
                    <p class="note">
                        While in your tableau, each star {STAR_USE[card.mode]}.
                    </p>

                    {#if !place?.ownerId}
                        <h3>When played</h3>
                        <dl>
                            {#each playNotes(cardId) as note (note.key)}
                                <div>
                                    <dt>
                                        {#if note.impact || note.regime}<ActionPlate
                                                impact={note.impact}
                                                regime={note.regime}
                                                height={20}
                                            />{/if}{note.name}
                                    </dt>
                                    <dd>{note.text}</dd>
                                </div>
                            {/each}
                        </dl>
                    {/if}
                    {#if card.actions.length > 0}
                        <h3>Actions</h3>
                        <dl>
                            {#each card.actions as action (action)}
                                <div>
                                    <dt>
                                        <ActionPlate {action} height={20} />{SPECIAL_ACTION_NAMES[
                                            action
                                        ]}
                                    </dt>
                                    <dd>{actionText(action, { ...card, rank })}</dd>
                                </div>
                            {/each}
                        </dl>
                    {/if}
                    {#if card.prize}
                        <p class="note">
                            A player who assassinates this card may keep it as a Loyalty Prize,
                            worth one influence in {EMPIRE_NAMES[card.prize]}.
                        </p>
                    {/if}
                {/if}
            </div>
        </div>
    </Sheet>
{/if}

<style>
    .columns {
        display: grid;
        grid-template-columns: 250px minmax(0, 1fr);
        align-items: start;
        gap: 18px;
    }
    .art {
        display: block;
        width: 100%;
        border-radius: 7px;
    }
    .side {
        display: flex;
        flex-direction: column;
        gap: 9px;
        font-size: 14.5px;
        line-height: 1.4;
    }
    p,
    dl,
    dd {
        margin: 0;
    }
    .where {
        font-size: 15px;
        color: var(--pp-dim);
    }
    .verdict {
        font-size: 16px;
    }
    .note {
        color: var(--pp-dim);
    }
    .spies {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .kind {
        font-size: 16px;
        font-weight: 700;
    }
    .kind + .note {
        margin-top: -7px;
    }
    h3 {
        margin: 3px 0 0;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--pp-edge);
        font-size: 15px;
        font-weight: 700;
    }
    dl {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    dt {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-bottom: 1px;
        font-weight: 700;
    }
    dd {
        color: var(--pp-dim);
    }
    @media (max-width: 639px) {
        .columns {
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
        }
        .art {
            width: min(62vw, 34dvh);
            margin: 0 auto;
        }
    }
</style>
