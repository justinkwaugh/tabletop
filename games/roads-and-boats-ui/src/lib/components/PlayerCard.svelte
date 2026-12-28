<script lang="ts">
    import {
        MachineState,
        Medium,
        Phase,
        SUBJECT_NAMES,
        TRANSPORTERS,
        TransporterKind,
        WEALTH,
        firstToPlay,
        holdsShows,
        isArtwork,
        isAsked,
        isAtWork,
        isPaused,
        mergeGoods,
        tileOf,
        wealthOf,
        type HydratedRoadsAndBoatsPlayerState,
        type Transporter
    } from '@tabletop/roads-and-boats'
    import { groundArt, researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_VERBS } from '$lib/words/landWords.js'
    import Fleet from './ui/Fleet.svelte'
    import GoodTile from './ui/GoodTile.svelte'
    import ShowFrames from './ui/ShowFrames.svelte'

    let { player, place }: { player: HydratedRoadsAndBoatsPlayerState; place: number } = $props()

    const session = getGameSession()

    const HOUSE = 'M-24 24V-4L0 -26L24 -4V24Z'
    const HORIZON = 'M0 7C30 2 50 0 90 6S170 12 210 6S280 11 315 5'

    const { playerId } = $derived(player)
    const { gameState } = $derived(session)
    const fill = $derived(session.colorOf(playerId))
    const name = $derived(session.getPlayerName(playerId))
    const active = $derived(gameState.activePlayerIds.includes(playerId))

    const WIDTHS: Record<TransporterKind, number> = {
        [TransporterKind.Donkey]: 33,
        [TransporterKind.Wagon]: 40,
        [TransporterKind.Truck]: 44,
        [TransporterKind.Raft]: 40,
        [TransporterKind.Rowboat]: 44,
        [TransporterKind.Steamer]: 46,
        [TransporterKind.Plane]: 44,
        [TransporterKind.Caravan]: 42
    }
    const KINDS = Object.values(TransporterKind)
    const fleet = $derived(
        gameState
            .transportersOf(playerId)
            .toSorted((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
    )
    const isBoat = ({ kind }: Transporter) => TRANSPORTERS[kind].medium === Medium.Water
    const boats = $derived(fleet.filter(isBoat))
    const others = $derived(fleet.filter((one) => !isBoat(one)))

    const land = $derived.by(() => {
        const { home } = player
        return home === undefined
            ? undefined
            : groundArt(session.land.terrain(tileOf(home)), session.land.isSea(tileOf(home)))
    })
    const carried = $derived(
        mergeGoods(...gameState.transportersOf(playerId).map(({ cargo }) => cargo))
    )
    const riches = $derived(
        carried.filter(({ good }) => WEALTH[good] !== undefined || isArtwork(good))
    )
    const points = $derived(wealthOf(gameState, playerId).total)

    const status = $derived.by((): { words: string; isBusy: boolean } | undefined => {
        if (session.over) return undefined
        const busy = (words: string) => ({ words, isBusy: true })
        if (gameState.machineState !== MachineState.Working) {
            return active ? busy('choosing') : undefined
        }
        if (active && isAtWork(gameState, player)) {
            return busy(player.phase === Phase.Wonder ? 'choosing' : PHASE_VERBS[player.phase])
        }
        if (active && isAsked(gameState, player)) return busy('answering')
        const waits = gameState.oneAtATime
            ? player.phase === firstToPlay(gameState)?.phase
            : isPaused(gameState, playerId) || player.waitingFor.length > 0
        return { words: waits ? 'waiting' : 'done', isBusy: false }
    })
    const hasShows = $derived(player.home !== undefined && holdsShows(gameState))
    const hasGoods = $derived(hasShows || player.research.length + riches.length > 0)
    const isBare = $derived(!land && !hasGoods && !status)
</script>

{#snippet pieces(some: readonly Transporter[])}
    {#each some as { id, kind } (id)}<Fleet {kind} {fill} width={WIDTHS[kind]} />{/each}
{/snippet}

{#snippet sign()}
    {#if status}<span class="sign" class:busy={status.isBusy}>{status.words}</span>{/if}
{/snippet}

<article class:bare={isBare} style:--fill={fill} style:--on-fill={session.inkOn(playerId)}>
    <header style:--letters={name.length} style:--digits={`${points}`.length}>
        <span
            class="house"
            role="img"
            aria-label={gameState.solo ? 'Home' : `Place ${place} in the order of play`}
        >
            <svg width="42" height="43" viewBox="-26 -28 56 58" aria-hidden="true">
                <path class="side" transform="translate(4 5)" d={HOUSE}></path>
                <path d={HOUSE}></path>
                {#if gameState.solo}<path class="door" d="M-7 24V6H7V24Z"></path>
                {:else}<text y="17">{place}</text>{/if}
            </svg>
        </span>
        <b>{name}</b>
        <span class="points" title="Points now, for goods carried and bricks laid">{points}</span>
    </header>
    {#if !isBare}
        <div class="land" style:background-image={land && `url(${land})`}>
            <svg class="horizon" viewBox="0 0 315 12" preserveAspectRatio="none" aria-hidden="true">
                <path class="sky" d="{HORIZON}V-2H0Z"></path>
                <path class="line" d={HORIZON}></path>
            </svg>
            {#if fleet.length > 0}
                <div class="strip">
                    <div class="road">
                        {@render pieces(others)}{#if !hasGoods}{@render sign()}{/if}
                    </div>
                    {#if boats.length > 0}<div class="sea">{@render pieces(boats)}</div>{/if}
                </div>
            {/if}
            {#if hasGoods || fleet.length === 0}
                <div class="goods">
                    {#each player.research as subject (subject)}
                        <img
                            src={researchArt(subject)}
                            alt={SUBJECT_NAMES[subject]}
                            title={SUBJECT_NAMES[subject]}
                        />
                    {/each}
                    {#each riches as { good, count } (good)}<GoodTile
                            {good}
                            {count}
                            size={31}
                        />{/each}
                    <div class="end">
                        {#if hasShows}<ShowFrames hostId={playerId} size={27} />{/if}
                        {@render sign()}
                    </div>
                </div>
            {/if}
        </div>
    {/if}
</article>

<style>
    article {
        overflow: hidden;
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        color: var(--rb-ink);
        background: var(--fill);
        box-shadow:
            3px 4px 0 -0.5px var(--rb-board-low),
            3px 4px 0 1.5px var(--rb-ink);
    }

    header {
        position: relative;
        display: flex;
        align-items: center;
        gap: 7px;
        height: 40px;
        padding: 0 9px 0 50px;
        color: var(--on-fill);
        container-type: inline-size;
    }

    header b {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        font-size: clamp(
            13px,
            calc((100cqw - 12px - var(--digits) * 14px) / var(--letters) * 2.04),
            19px
        );
        font-weight: 800;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .points {
        font: 900 27px/1 var(--rb-cut);
    }

    /* Like the homes on the map, on the land beside the road. */
    .house {
        position: absolute;
        z-index: 1;
        top: 6px;
        left: 5px;
    }

    .house svg {
        display: block;
    }

    .bare .house {
        top: 3px;
    }

    .bare .house svg {
        height: 35px;
    }

    .house path {
        fill: var(--fill);
        stroke: var(--rb-ink);
        stroke-width: 3;
        stroke-linejoin: round;
    }

    .house .side {
        fill: color-mix(in srgb, var(--fill) 58%, var(--rb-ink));
    }

    .house .door {
        fill: var(--rb-ink);
        stroke: none;
    }

    text {
        font: 900 29px/1 var(--rb-cut);
        text-anchor: middle;
        fill: var(--on-fill);
    }

    .land {
        position: relative;
        padding: 16px 0 9px;
        background: var(--rb-paper) 0 0 / 360px auto;
    }

    .horizon {
        position: absolute;
        top: -1px;
        left: 0;
        display: block;
        width: 100%;
        height: 12px;
        overflow: visible;
    }

    .sky {
        fill: var(--fill);
    }

    .line {
        fill: none;
        stroke: var(--rb-ink);
        stroke-width: 2.5;
        vector-effect: non-scaling-stroke;
    }

    .strip {
        display: flex;
        height: 45px;
        border-block: 2.5px solid var(--rb-ink);
        background: #f4ecd8;
    }

    .road,
    .sea {
        display: flex;
        align-items: center;
        min-width: 0;
        padding: 0 5px 0 9px;
    }

    .road {
        flex: 1 1 auto;
    }

    .sea {
        flex: 0 1 auto;
        border-left: 2.5px solid var(--rb-ink);
        background: #63bcd6;
    }

    .strip :global(svg) {
        flex: 0 1 auto;
        min-width: 0;
    }

    .goods {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
        padding: 8px 9px 0;
    }

    img {
        height: 34px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
        box-shadow: 1.5px 2px 0 var(--rb-ink);
    }

    .end {
        display: flex;
        flex: none;
        align-items: center;
        gap: 8px;
        margin-left: auto;
    }

    .sign {
        flex: none;
        margin-left: auto;
        padding: 3px 8px 4px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 15px;
        font-weight: 800;
        line-height: 1.1;
        background: var(--rb-paper);
    }

    .busy {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    .road .sign {
        margin-right: 4px;
    }
</style>
