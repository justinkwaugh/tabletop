<script lang="ts">
    import { definitionOf, MachineState, partnerSuit, PinnarPerBet, suitOf } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { betarText, pinnarText, tricksText } from '$lib/utils/contractText.js'
    import { suitName } from '$lib/utils/cardFaces.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'
    import SuitIcon from './SuitIcon.svelte'
    import Virapulla from './Virapulla.svelte'

    // What lies in the middle of the table all hand: the Preference card, the stock and the pool,
    // and during play how the declarer stands.
    // On phones, `stacked`: the Preference card over the stock and pool, to fit between the seats.
    let { stacked = false }: { stacked?: boolean } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const preference = $derived(suitOf(state.preferenceCard))
    const stockShown = $derived(Math.min(state.stockCount, 3))
    const seatColors = $derived(
        state.players.map(({ playerId }) => gameSession.colors.getPlayerBgColorValue(playerId))
    )
    const progress = $derived.by(() => {
        const declarerId = gameSession.declarerId
        if (
            declarerId === undefined ||
            state.bid === undefined ||
            state.machineState !== MachineState.Playing
        ) {
            return undefined
        }
        const definition = definitionOf(state.bid.contract)
        const taken = state.tricks.filter((trick) => trick.winnerId === declarerId).length
        const name = gameSession.getPlayerName(declarerId)
        return definition.kind === 'suit'
            ? `${name} has ${tricksText(taken)} of ${definition.tricks}`
            : taken === 0
              ? `${name} has taken no trick`
              : `${name} has taken ${tricksText(taken)}: one more is a codille`
    })
</script>

<div class="centre" class:stacked>
    <div class="item preference" title="Preference: {suitName(preference)}">
        <div class="card"><Card cardId={state.preferenceCard} /></div>
        <div class="legend">
            <span class="label">Preference</span>
            <span class="row"
                ><span class="sign"><SuitIcon suit={preference} /></span> Preference</span
            >
            <span class="row"
                ><span class="sign"><SuitIcon suit={partnerSuit(preference)} /></span> Second</span
            >
            <span class="row dim">Others Common</span>
        </div>
    </div>
    <div class="item stock" title="{state.stockCount} cards in the stock">
        <div class="pile" {@attach gameSession.cardPlaces.stock()}>
            {#each { length: stockShown }, index (index)}
                <div class="back" style:--i={index}><CardBack /></div>
            {:else}
                <div class="empty"></div>
            {/each}
        </div>
        <div class="legend">
            <span class="label">Stock</span>
            <span class="count">{state.stockCount}</span>
        </div>
    </div>
    <div class="item pool" title="{betarText(state.pool)} in the pool, {PinnarPerBet} pinnar each">
        <Virapulla betar={state.pool} colors={seatColors} />
        <div class="legend">
            <span class="label">Pool</span>
            <span class="count">{betarText(state.pool)}</span>
            <span>{pinnarText(state.pool * PinnarPerBet)}</span>
        </div>
    </div>
    {#if progress}
        <div class="progress">{progress}</div>
    {/if}
</div>

<style>
    .centre {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 10px 22px;
        color: #f1e7cf;
    }

    .stacked {
        gap: 8px 14px;
    }

    .stacked .preference {
        flex-basis: 100%;
        justify-content: center;
    }

    .item {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .card {
        --card-w: 52px;
    }

    .legend {
        display: flex;
        flex-direction: column;
        font-size: 0.78rem;
        line-height: 1.3;
    }

    .label {
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: #e8c35a;
    }

    .row {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .sign {
        display: inline-flex;
        width: 13px;
        height: 13px;
        padding: 1px;
        border-radius: 3px;
        background: #f7f3ec;
    }

    .dim {
        opacity: 0.7;
    }

    .count {
        font-size: 1.05rem;
        font-weight: 700;
    }

    .pile {
        --card-w: 40px;
        position: relative;
        width: 48px;
        height: 70px;
    }

    .back {
        position: absolute;
        top: calc(var(--i) * -2px);
        left: calc(var(--i) * 2px);
    }

    .empty {
        width: 40px;
        height: 64px;
        border: 2px dashed rgb(241 231 207 / 0.4);
        border-radius: 4px;
    }

    .progress {
        flex-basis: 100%;
        text-align: center;
        font-size: 0.95rem;
        font-weight: 700;
        color: #e8c35a;
    }
</style>
