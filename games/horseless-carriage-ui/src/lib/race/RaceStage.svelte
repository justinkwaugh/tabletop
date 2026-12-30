<script lang="ts">
    import { Vehicle } from '@tabletop/horseless-carriage'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Everyone's wealth as a race: the richest is furthest along the road.
    const session = getGameSession()
    const { race } = session
    const lanes = $derived.by(() => {
        // Equal wealth goes to the higher sales focus.
        const ranked = session.gameState.salesOrder
            .map((playerId) => session.gameState.getPlayerState(playerId))
            .toSorted((a, b) => b.wealth - a.wealth)
        const most = Math.max(1, ranked[0].wealth)
        return ranked.map(({ playerId, wealth }) => ({ playerId, wealth, share: wealth / most }))
    })
    const winners = $derived(race.isUnderway ? [] : session.gameState.winningPlayerIds)
</script>

<div class="stage">
    {#if session.gameCall}<div class="called hc-plate"><CalledGameEnding /></div>{/if}
    <ol {@attach race.attach}>
        {#each lanes as { playerId, wealth, share } (playerId)}
            <li style:--share={share} class:won={winners.includes(playerId)}>
                <span class="runner" data-share={share}>
                    <span class="car" data-car
                        ><svg viewBox="-1 23 102 54" aria-hidden="true"
                            ><path
                                d={VEHICLE_SHAPES[Vehicle.Family]}
                                fill={session.colorOf(playerId)}
                            ></path></svg
                        ></span
                    >
                    <b data-wealth>${wealth}</b>
                </span>
                <span class="name">{session.getPlayerName(playerId)}</span>
            </li>
        {/each}
    </ol>
</div>

<style>
    .stage {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 12px;
        justify-content: center;
        width: 100%;
        max-width: 860px;
        min-height: 0;
        margin: 0 auto;
    }

    .called {
        padding: 9px 14px;
    }

    ol {
        --start: 10px;
        --sum: 118px;
        position: relative;
        display: flex;
        flex: 0 1 600px;
        flex-direction: column;
        min-height: 0;
        margin: 0;
        padding: 0;
        border: 4px solid var(--hc-ink);
        border-radius: 7px;
        list-style: none;
        color: var(--hc-on-belt);
        background: var(--hc-belt);
    }

    li {
        container: lane / size;
        position: relative;
        flex: 1;
        min-height: 0;
    }

    li + li {
        border-top: 3px dashed #8a857b;
    }

    .runner {
        --car: min(104px, 150cqh, 24cqw);
        position: absolute;
        top: 46%;
        --way: calc(var(--share) * (100cqw - var(--car) - var(--sum)));
        left: calc(var(--start) + var(--way));
        display: flex;
        gap: 9px;
        align-items: center;
        translate: 0 -50%;
    }

    /* On its way, as long as some of it is still to go. */
    .car {
        transform: translateX(calc(var(--to-go, 0) * -1 * var(--way)));
    }

    svg {
        display: block;
        width: var(--car);
        overflow: visible;
    }

    path {
        stroke: var(--hc-cream);
        stroke-width: 2.4;
    }

    b {
        font-family: var(--hc-display);
        font-size: min(34px, 44cqh);
        font-weight: 400;
        line-height: 1;
    }

    .name {
        position: absolute;
        right: 10px;
        bottom: 3px;
        font-size: 15px;
        line-height: 1.2;
        color: var(--hc-on-belt-quiet);
    }

    .won {
        background: #45413c;
    }

    .won b,
    .won .name {
        color: var(--hc-gold);
    }

    @container game (width < 780px) {
        ol {
            --start: 6px;
            --sum: 82px;
            flex-basis: 380px;
        }

        .runner {
            gap: 6px;
        }

        b {
            font-size: min(23px, 44cqh);
        }

        .name {
            right: 6px;
            bottom: 1px;
            font-size: 12.5px;
        }
    }
</style>
