<script lang="ts">
    import {
        BuildingType,
        GOODS,
        MachineState,
        emptyHexes,
        type HydratedAntiquityPlayerState
    } from '@tabletop/antiquity'
    import { getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodToken from './GoodToken.svelte'
    import MiniCities from './MiniCities.svelte'
    import SaintLine from './SaintLine.svelte'

    let { player, onvisit }: { player: HydratedAntiquityPlayerState; onvisit: () => void } =
        $props()

    const session = getGameSession()
    const flights = getGoodsFlights()

    const { playerId } = $derived(player)
    const estate = $derived(player.cities)
    const men = $derived(session.gameState.men(player))
    const active = $derived(session.gameState.activePlayerIds.includes(playerId))
    const place = $derived(session.gameState.turnManager.turnOrder.indexOf(playerId) + 1)
    const carts = $derived(estate.ofType(BuildingType.CartShop).length)
    const empty = $derived(emptyHexes(session.gameState, playerId, session.land.land))

    const status = $derived.by(() => {
        if (player.isEliminated || session.gameState.result) return ''
        if (session.machineState === MachineState.BuildingCities) {
            return active ? 'building' : 'ready'
        }
        return active ? 'at work' : ''
    })
</script>

<button
    type="button"
    class="card"
    disabled={!player.hasCities}
    class:out={player.isEliminated}
    class:shown={session.place === 'cities' && session.host.playerId === playerId}
    onclick={() => {
        session.visit(playerId)
        onvisit()
    }}
    {@attach flights.card(playerId)}
>
    <span
        class="name"
        style:color={session.inkOn(playerId)}
        style:background={session.colorOf(playerId)}
    >
        {#if session.gameState.round() > 0}<span class="place">{place}</span>{/if}
        <b>{session.getPlayerName(playerId)}</b>
        <span class="status">{status}</span>
    </span>
    <span class="body">
        <MiniCities {player} />
        <span class="ledger">
            <span class="goods">
                {#each GOODS as good (good)}
                    <span
                        ><GoodToken {good} size={19} faint={estate.goods[good] === 0} /><b
                            >{estate.goods[good] || ''}</b
                        ></span
                    >
                {/each}
            </span>
            <span class="line"
                ><span>Men free</span><span><b>{men.free}</b> of {men.total}</span></span
            >
            <span class="line"
                ><span>Carts <b>{carts}</b></span><span>Empty land <b>{empty}</b></span></span
            >
        </span>
    </span>
    <SaintLine {player} />
</button>

<style>
    .card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        width: 100%;
        padding: 3px 3px 7px;
        border: 1px solid #17120d;
        text-align: left;
        color: var(--aq-ink);
        background: var(--aq-paper);
        outline: 1px solid var(--aq-ink);
        outline-offset: -3px;
    }

    .card > :global(.saint) {
        padding: 0 10px;
    }

    .shown {
        background: var(--aq-paper-bright);
    }

    .out {
        opacity: 0.6;
    }

    .name {
        display: flex;
        align-items: baseline;
        gap: 8px;
        margin: 2px 2px 1px;
        padding: 0 8px 1px;
        font-size: 16.5px;
        line-height: 1.3;
    }

    .name b {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .place {
        font-family: var(--aq-display);
        font-variation-settings: 'opsz' 9;
        font-weight: 600;
    }

    .status {
        font-size: 14.5px;
    }

    .body {
        display: flex;
        gap: 11px;
        padding: 0 10px;
    }

    .ledger {
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: space-between;
        min-width: 0;
        font-size: 14.5px;
        line-height: 1.3;
    }

    .goods {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 3px 0;
        margin-bottom: 3px;
    }

    .goods > span {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 14.5px;
        line-height: 1;
    }

    .line {
        display: flex;
        justify-content: space-between;
        gap: 6px;
        white-space: nowrap;
    }
</style>
