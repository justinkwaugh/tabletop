<script lang="ts">
    import {
        ARTWORKS,
        Good,
        MachineState,
        SUBJECT_NAMES,
        TransporterKind,
        countIn,
        isAtWork,
        isPaused,
        mergeGoods,
        wealthOf,
        type HydratedRoadsAndBoatsPlayerState
    } from '@tabletop/roads-and-boats'
    import { researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_VERBS } from '$lib/words/landWords.js'
    import Fleet from './ui/Fleet.svelte'
    import GoodTile from './ui/GoodTile.svelte'

    let { player, place }: { player: HydratedRoadsAndBoatsPlayerState; place: number } = $props()

    const session = getGameSession()

    const { playerId } = $derived(player)
    const { gameState } = $derived(session)
    const fill = $derived(session.colorOf(playerId))
    const active = $derived(gameState.activePlayerIds.includes(playerId))

    const WIDTHS: Record<TransporterKind, number> = {
        [TransporterKind.Donkey]: 27,
        [TransporterKind.Wagon]: 33,
        [TransporterKind.Truck]: 37,
        [TransporterKind.Raft]: 34,
        [TransporterKind.Rowboat]: 37,
        [TransporterKind.Steamer]: 38,
        [TransporterKind.Plane]: 38,
        [TransporterKind.Caravan]: 35
    }
    const fleet = $derived(
        Object.values(TransporterKind)
            .map((kind) => ({
                kind,
                count: gameState.transportersOf(playerId).filter((one) => one.kind === kind).length
            }))
            .filter(({ count }) => count > 0)
    )
    const carried = $derived(
        mergeGoods(...gameState.transportersOf(playerId).map(({ cargo }) => cargo))
    )
    const riches = $derived(
        [Good.Gold, Good.Coins, Good.Stock, ...ARTWORKS]
            .map((good) => ({ good, count: countIn(carried, good) }))
            .filter(({ count }) => count > 0)
    )
    const points = $derived(wealthOf(gameState, playerId).total)

    const status = $derived.by(() => {
        if (session.over) return ''
        if (gameState.machineState !== MachineState.Working) return active ? 'at play' : ''
        if (active) return isAtWork(gameState, player) ? PHASE_VERBS[player.phase] : 'asked'
        return isPaused(gameState, playerId) || player.waitingFor.length > 0 ? 'waiting' : 'done'
    })
    const isBare = $derived(
        fleet.length + riches.length + player.research.length === 0 && status === ''
    )
</script>

<article class:bare={isBare}>
    <header style:color={session.inkOn(playerId)} style:background={fill}>
        {#if !gameState.solo}<span class="cut place" title="Place in the order of play"
                >{place}</span
            >{/if}
        <b>{session.getPlayerName(playerId)}</b>
        <span class="cut" title="Points now, for goods carried and bricks laid">{points}</span>
    </header>
    {#if !isBare}<div class="own">
            {#each fleet as { kind, count } (kind)}
                <span class="some"><Fleet {kind} {fill} width={WIDTHS[kind]} /><i>{count}</i></span>
            {/each}
            {#if player.research.length + riches.length > 0}
                <span class="break"></span>
                {#each player.research as subject (subject)}
                    <img
                        src={researchArt(subject)}
                        alt={SUBJECT_NAMES[subject]}
                        title={SUBJECT_NAMES[subject]}
                    />
                {/each}
                {#each riches as { good, count } (good)}
                    <span class="some"><GoodTile {good} size={28} flat /><i>{count}</i></span>
                {/each}
            {/if}
            {#if status}<span class="status">{status}</span>{/if}
        </div>{/if}
</article>

<style>
    article {
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        color: var(--rb-ink);
        background: var(--rb-paper);
        box-shadow:
            3px 4px 0 -0.5px var(--rb-board-low),
            3px 4px 0 1.5px var(--rb-ink);
    }

    .bare header {
        border-bottom: 0;
    }

    header {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 35px;
        padding: 2px 9px;
        border-bottom: 2.5px solid var(--rb-ink);
        border-radius: 2px 2px 0 0;
        font-size: 18px;
    }

    header b {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        font-weight: 800;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .cut,
    i {
        font: 900 22px/1 var(--rb-cut);
    }

    .place {
        font-size: 18px;
        opacity: 0.75;
    }

    .own {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px 9px;
        padding: 6px 9px 7px;
    }

    .some {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    i {
        font-size: 19px;
    }

    .status {
        margin-left: auto;
        font-size: 15px;
        font-weight: 700;
        color: var(--rb-quiet);
    }

    .break {
        flex-basis: 100%;
        height: 0;
        margin-top: -5px;
    }

    img {
        height: 32px;
        margin-right: -3px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
    }
</style>
