<script lang="ts">
    import { StationType } from '@tabletop/horseless-carriage'
    import { GarageDoors } from '$lib/animators/garageDoors.svelte.js'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'
    import { counted } from '$lib/words/counted.js'
    import Garage from './Garage.svelte'

    // One garage for each turn in the order of play, from who builds first to who sells first.
    const session = getGameSession()
    const { focus } = session
    const doors = new GarageDoors(session)
    const chart = $derived(stationArt(StationType.Planning, session.host.brand).href)
</script>

<div class="stage" {@attach doors.attach}>
    <div class="street">
        <ol class="row">
            {#each focus.slots as playerId, slot (slot)}
                <li>
                    <Garage
                        {slot}
                        count={focus.slots.length}
                        ownerId={doors.owners[slot] ?? null}
                        isOpen={playerId !== null}
                    />
                </li>
            {/each}
        </ol>
        <p class="sign"><span>Builds first</span><i></i><span>Sells first</span></p>
    </div>
    <section>
        <h3 class="hc-print">
            {focus.queue.length > 0
                ? 'Whoever has the most Gantt charts chooses first'
                : 'Everyone has chosen'}
        </h3>
        <ol class="road">
            {#each focus.queue as playerId, index (playerId)}
                {@const { gantt } = session.gameState.getPlayerState(playerId)}
                <li
                    class:now={index === 0}
                    title="{session.getPlayerName(playerId)}: {counted(gantt, 'Gantt chart')}"
                >
                    <BrandMark {playerId} size={session.compact ? 24 : 38} /><b>{gantt}</b><img
                        src={chart}
                        alt={gantt === 1 ? 'Gantt chart' : 'Gantt charts'}
                    />
                </li>
            {/each}
            {#if focus.passed.length > 0}
                <li class="passed">
                    {#each focus.passed as playerId (playerId)}<BrandMark
                            {playerId}
                            size={session.compact ? 17 : 24}
                        />{/each}
                    <span>kept their charts</span>
                </li>
            {/if}
        </ol>
    </section>
</div>

<style>
    .stage {
        /* What is above and below the picture of a garage, which gets the rest of the height. */
        --around: 300px;
        container: focus / size;
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: clamp(10px, 5cqh, 40px);
        justify-content: center;
        width: 100%;
        max-width: 860px;
        min-height: 0;
        margin: 0 auto;
    }

    .street {
        display: flex;
        flex-direction: column;
        gap: 12px;
        align-self: center;
        max-width: 100%;
    }

    ol {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .row {
        display: flex;
        gap: 9px;
    }

    .row li {
        flex: 1 1 215px;
        min-width: 0;
        max-width: max(56px, (100cqh - var(--around)) / 1.05);
    }

    /* A signboard that points both ways. */
    .sign {
        display: flex;
        gap: 14px;
        align-items: center;
        justify-content: space-between;
        height: 38px;
        margin: 0;
        padding: 0 32px;
        clip-path: polygon(
            0 50%,
            20px 0,
            calc(100% - 20px) 0,
            100% 50%,
            calc(100% - 20px) 100%,
            20px 100%
        );
        font-family: var(--hc-display);
        font-size: 18px;
        white-space: nowrap;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    .sign i {
        flex: 1;
        height: 3px;
        background: var(--hc-belt-line);
    }

    h3 {
        display: inline-block;
        margin: 0 0 7px;
        font-size: 19px;
        font-weight: 400;
    }

    .road {
        display: flex;
        gap: 12px;
        align-items: center;
        min-height: 74px;
        padding: 8px 14px;
        border-radius: 6px;
        color: var(--hc-on-belt);
        background: var(--hc-ink);
    }

    .road li {
        display: flex;
        gap: 8px;
        align-items: center;
        padding: 5px 11px;
        font-size: 17px;
    }

    .road b {
        font-family: var(--hc-display);
        font-size: 25px;
        font-weight: 400;
    }

    .road img {
        width: 20px;
        height: 30px;
        margin-left: -2px;
        border: 1px solid #0a0a0a;
    }

    .road .now {
        border-radius: 5px;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    .road .passed {
        gap: 6px;
        margin-left: auto;
        color: var(--hc-on-belt-quiet);
    }

    @container game (width < 780px) {
        .stage {
            --around: 178px;

            gap: 10px;
        }

        .street {
            gap: 7px;
        }

        .row {
            gap: 5px;
        }

        .sign {
            height: 26px;
            padding: 0 22px;
            clip-path: polygon(
                0 50%,
                13px 0,
                calc(100% - 13px) 0,
                100% 50%,
                calc(100% - 13px) 100%,
                13px 100%
            );
            font-size: 13.5px;
        }

        h3 {
            margin-bottom: 4px;
            font-size: 15.5px;
        }

        .road {
            gap: 2px;
            min-height: 48px;
            padding: 5px 6px;
        }

        .road li {
            gap: 4px;
            padding: 3px 7px;
            font-size: 13.5px;
        }

        .road b {
            font-size: 17px;
        }

        .road img {
            width: 13px;
            height: 19px;
        }
    }

    @media (height < 480px) and (orientation: landscape) {
        .stage {
            --around: 100px;
        }

        section {
            display: none;
        }
    }
</style>
