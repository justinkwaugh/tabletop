<script lang="ts">
    import { MachineState, milestoneDefinition } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART } from '$lib/utils/art.js'
    import { list } from '$lib/utils/describe.js'
    import {
        MILESTONE_CHIP_NAMES,
        milestoneEffect,
        milestoneFill,
        milestoneNews
    } from '$lib/utils/milestoneNews.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const turn = $derived(gameState.machineState === MachineState.Restructuring ? 'last' : 'this')
    const seat = $derived(session.game.hotseat ? undefined : session.myPlayerId)
    const news = $derived(
        session.rules.milestones ? milestoneNews(session.actions, turn, seat) : []
    )
    const latest = $derived(news.findLast((entry) => entry.fresh)?.milestone)

    const told = $derived.by(() => {
        const entry = news.find((candidate) => candidate.milestone === latest)
        if (!entry) return undefined
        const mine =
            session.myPlayerId !== undefined && entry.playerIds.includes(session.myPlayerId)
        const others = entry.playerIds.filter((playerId) => playerId !== session.myPlayerId)
        const names = [...(mine ? ['You'] : []), ...others.map((id) => session.nameOf(id))]
        const everyone = gameState.players.every((player) => player.has(entry.milestone))
        return {
            name: milestoneDefinition(entry.milestone).name,
            effect: milestoneEffect(entry.milestone, mine),
            who: list(names),
            rest: everyone
                ? undefined
                : gameState.milestoneOpen(entry.milestone)
                  ? 'Others can still reach it this turn.'
                  : 'No one else can reach it now.'
        }
    })
</script>

{#if news.length > 0}
    <div class="milestones" data-testid="fcm-milestones">
        <span class="fc-label heading">Milestones <span>{turn} turn</span></span>
        <ul class="reached">
            {#each news as entry (entry.milestone)}
                <li>
                    <button
                        type="button"
                        class="reach"
                        class:fresh={entry.fresh}
                        aria-label="{entry.fresh ? 'New: ' : ''}{milestoneDefinition(
                            entry.milestone
                        ).name}, reached by {list(
                            entry.playerIds.map((playerId) => session.nameOf(playerId))
                        )}"
                        onclick={() => (session.shownMilestone = entry.milestone)}
                    >
                        <img
                            class="card"
                            src={MILESTONE_ART[entry.milestone]}
                            style:background={milestoneFill(entry.milestone)}
                            alt=""
                            draggable="false"
                        />
                        <span class="fc-caps what">{MILESTONE_CHIP_NAMES[entry.milestone]}</span>
                        <span class="who">
                            {#each entry.playerIds as playerId (playerId)}
                                <img
                                    class="logo"
                                    src={session.chain(playerId).art.logo}
                                    alt=""
                                    draggable="false"
                                />
                            {/each}
                        </span>
                    </button>
                </li>
            {/each}
        </ul>
        {#if told}
            <p class="detail" aria-live="polite">
                <b>{told.who}</b> reached <b>{told.name}</b>. {told.effect}
                {#if told.rest}<span class="fc-soft">{told.rest}</span>{/if}
            </p>
        {/if}
    </div>
{/if}

<style>
    .milestones {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px 10px;
        padding: 6px 12px;
        border-bottom: 2px solid var(--fc-ink);
        background: var(--fc-paper-deep);
        color: var(--fc-ink);
        font-size: 14px;
    }
    .heading {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        line-height: 1.05;
    }
    .heading span {
        font-size: 11px;
    }
    .reached {
        display: flex;
        flex: 1 1 0;
        flex-wrap: wrap;
        gap: 5px 6px;
        min-width: 0;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .reach {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 2px 7px 2px 2px;
        border: 1.5px solid var(--fc-paper-edge);
        border-radius: 6px;
        background: var(--fc-paper);
        color: var(--fc-ink);
        cursor: pointer;
    }
    .reach.fresh {
        border-color: var(--fc-ink);
        background: var(--fc-mustard);
    }
    .card {
        width: 30px;
        height: 28px;
        border: 1.2px solid var(--fc-ink);
        border-radius: 3px;
        background: var(--fc-paper);
        object-fit: contain;
    }
    .what {
        font-size: 15px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
    }
    .who {
        display: flex;
        gap: 2px;
    }
    .logo {
        width: 21px;
        height: 21px;
        border: 1.2px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .detail {
        flex: 1 1 100%;
        margin: 0;
        line-height: 1.3;
    }
    .detail .fc-soft {
        white-space: nowrap;
    }
    @media (max-width: 639px) {
        .milestones {
            padding: 5px 10px;
            font-size: 13.5px;
        }
        .heading {
            flex: 1 1 100%;
            flex-direction: row;
            gap: 0.3em;
            font-size: 11px;
        }
        .reached {
            flex-basis: 100%;
        }
        .detail .fc-soft {
            white-space: normal;
        }
    }
</style>
