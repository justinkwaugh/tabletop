<script lang="ts">
    import { MachineState, Side } from '@tabletop/doppelkopf'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pigsOf } from '$lib/utils/pigText.js'
    import { announcedBy, SaidNames, SideNames } from '$lib/utils/sideText.js'
    import CardBack from './CardBack.svelte'
    import FoxHead from './FoxHead.svelte'
    import PigHead from './PigHead.svelte'

    let { playerId, showBacks = true }: { playerId: string; showBacks?: boolean } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const player = $derived(state.getPlayerState(playerId))
    const fill = $derived(gameSession.colors.getPlayerBgColorValue(playerId))
    const ink = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const active = $derived(state.activePlayerIds.includes(playerId))
    const shownSide = $derived(state.publicSideOf(playerId))
    const secretSide = $derived(
        shownSide === undefined && gameSession.myPlayer?.id === playerId
            ? gameSession.mySide
            : undefined
    )
    const side = $derived(shownSide ?? secretSide)
    const said = $derived(announcedBy(state.announcements, playerId))
    const pigs = $derived(pigsOf(state, playerId))
    // While everyone answers, your own answer and only whether the others have answered.
    const answer = $derived.by(() => {
        if (state.machineState !== MachineState.Reserving || !player.spoken) {
            return undefined
        }
        return player.said === undefined ? 'answered' : SaidNames[player.said]
    })
    const won = $derived(gameSession.wonCardsOf(playerId))
    const foxes = $derived(gameSession.foxesCaughtBy(playerId))
</script>

<div class="seat" class:active {@attach gameSession.cardPlaces.seat(playerId)}>
    <div class="plate" class:pigs={pigs.length > 0} style:background={fill} style:color={ink}>
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        {#if state.dealerId === playerId}<span class="chip" title="Dealer">D</span>{/if}
        {#if state.forehandId() === playerId}<span class="chip" title="Forehand">F</span>{/if}
        {#each pigs as pig (pig)}<PigHead {pig} />{/each}
    </div>
    <div class="facts">
        {#if side !== undefined}
            <span
                class="badge"
                class:re={side === Side.Re}
                class:kontra={side === Side.Kontra}
                class:secret={secretSide !== undefined}
                class:said={said !== undefined}
                title={secretSide === undefined ? undefined : 'Only you know'}
                >{said ?? SideNames[side]}</span
            >
        {/if}
        {#if answer !== undefined}<span class="badge spoken">{answer}</span>{/if}
        {#if won > 0 || state.machineState === MachineState.Playing}
            <!-- The face-down cards won and how many; an outline until the first. -->
            <span class="won" title="{won} {won === 1 ? 'card' : 'cards'} won">
                <span
                    class="pile"
                    class:empty={won === 0}
                    class:deep={won > 4}
                    {@attach gameSession.cardPlaces.trickPile(playerId)}
                ></span>
                <span class="count">{won}</span>
                <span class="sr-only">{won === 1 ? 'card' : 'cards'} won</span>
                {#each foxes as kind, index (index)}<FoxHead {kind} />{/each}
            </span>
        {/if}
    </div>
    {#if showBacks && player.handCount > 0}
        <div class="backs" style:--count={player.handCount}>
            {#each { length: player.handCount }, index (index)}
                <div class="back"><CardBack /></div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .seat {
        --card-w: 44px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        color: #f1e7cf;
    }

    .plate {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 12px 2px;
        border-radius: 999px;
        font-weight: 700;
        /* Its edge is a border over the board, not a shadow (docs/phone-rendering.md). */
        border-bottom: 1px solid rgb(0 0 0 / 0.4);
        background-clip: padding-box;
    }

    .active .plate {
        outline: 3px solid #f2c94c;
        outline-offset: 2px;
    }

    /* Declared Schweine or Hyperschweine: a pink ring, inside the gold one on their turn. */
    .plate.pigs {
        box-shadow: 0 0 0 3px #f7a1ac;
        outline-offset: 3px;
    }

    .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        font-size: 0.7rem;
        background: rgb(0 0 0 / 0.25);
    }

    .facts {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        /* As tall without the pile as with it, so the cards below stay put. */
        min-height: 30px;
    }

    .won {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding-top: 3px;
    }

    /* The cards won, face down: one trick's worth, or a stack. */
    .pile {
        width: 18px;
        height: 27px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: #2d3a7c;
    }

    .pile.empty {
        border-style: dashed;
        background: transparent;
        opacity: 0.6;
    }

    .count {
        font-size: 1.25rem;
        font-weight: 800;
        line-height: 1;
    }

    /* More than one trick: a second card behind, its edge showing up and to the right. Both are
       flat shapes rather than shadows (docs/phone-rendering.md). */
    .pile.deep {
        position: relative;
        border-color: transparent;
        background: transparent;
    }

    .pile.deep::before,
    .pile.deep::after {
        content: '';
        position: absolute;
        inset: -2px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: #2d3a7c;
    }

    .pile.deep::before {
        translate: 3px -3px;
    }

    .badge {
        padding: 0 8px;
        border-radius: 4px;
        font-size: 1rem;
        font-weight: 600;
        background: rgb(0 0 0 / 0.3);
    }

    .badge.re {
        background: #9b2c2c;
    }

    .badge.kontra {
        background: #2c4f86;
    }

    .spoken {
        text-transform: capitalize;
    }

    /* My side, which the others do not know yet. */
    .badge.secret {
        background: none;
        box-shadow: inset 0 0 0 1px #f1e7cf;
        opacity: 0.8;
    }

    /* What the player announced, beside a side merely known. */
    .badge.said {
        box-shadow: 0 0 0 2px #f2c94c;
    }

    .backs {
        display: flex;
    }

    .back + .back {
        margin-left: -34px;
    }
</style>
