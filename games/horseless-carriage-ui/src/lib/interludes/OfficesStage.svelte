<script lang="ts">
    import {
        DIMENSIONS,
        StationType,
        VEHICLES,
        VEHICLE_NAMES,
        stationName,
        type OfficeReport
    } from '@tabletop/horseless-carriage'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import SpecChip from '$lib/pieces/SpecChip.svelte'
    import { counted } from '$lib/words/counted.js'

    // Fresh from the press: a brochure for each of the player's dealerships, and the new charts.
    let { report }: { report: OfficeReport } = $props()
    const session = getGameSession()
    const own = $derived(
        report.players.find(({ playerId }) => playerId === (session.me ?? session.host).playerId)
    )
    const gained = $derived(own ? own.gantt - own.ganttBefore : 0)
</script>

{#if own}
    {@const brand = session.brandOf(own.playerId)}
    <div class="stage">
        <div class="brochures">
            {#each own.brochures as { dealerId, type, specs, makes, meetsMinimums } (dealerId)}
                {@const wares = VEHICLES.filter((vehicle) => makes[vehicle] > 0)}
                <article class="hc-plate" class:short={!meetsMinimums}>
                    <h3
                        style:color={session.inkOn(own.playerId)}
                        style:background={session.colorOf(own.playerId)}
                    >
                        {stationName(type, brand)}
                    </h3>
                    <div class="pictures">
                        {#each wares as vehicle (vehicle)}
                            <span style:background="var(--hc-{vehicle})">
                                <svg viewBox="0 22 100 56" aria-hidden="true"
                                    ><path d={VEHICLE_SHAPES[vehicle]}></path></svg
                                >
                            </span>
                        {/each}
                    </div>
                    <div class="specs">
                        {#each DIMENSIONS as dimension (dimension)}<SpecChip
                                {dimension}
                                value={specs[dimension]}
                                size={session.compact ? 19 : 28}
                                off={specs[dimension] === 0}
                            />{/each}
                    </div>
                    <p>
                        {meetsMinimums
                            ? wares
                                  .map((vehicle) =>
                                      counted(
                                          makes[vehicle],
                                          VEHICLE_NAMES[vehicle].one,
                                          VEHICLE_NAMES[vehicle].many
                                      )
                                  )
                                  .join(', ')
                            : 'Below the minimum'}
                    </p>
                </article>
            {:else}
                <p class="none hc-print">
                    You have no dealership yet, so you cannot sell anything this year.
                </p>
            {/each}
        </div>
        <div class="charts hc-plate">
            <img src={stationArt(StationType.Planning, brand).href} alt="" />
            <p>
                <b>+{counted(gained, 'chart')}</b><br />
                {gained > 0
                    ? `from your planning departments, ${own.gantt} in total`
                    : `${own.gantt} in total`}
            </p>
        </div>
    </div>
{/if}

<style>
    .stage {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 26px;
        align-items: center;
        justify-content: center;
        min-height: 0;
    }

    .brochures {
        display: flex;
        gap: 18px;
        justify-content: center;
        width: 100%;
    }

    article {
        flex: 0 1 204px;
        min-width: 0;
        padding: 9px 0 10px;
        border-width: 4px;
    }

    .short {
        opacity: 0.6;
    }

    h3 {
        margin: 0;
        padding: 3px 11px 5px;
        overflow: hidden;
        border-block: 3px solid var(--hc-ink);
        font-family: var(--hc-display);
        font-size: 20px;
        font-weight: 400;
        line-height: 1.3;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .pictures {
        display: flex;
        flex-direction: column;
        height: 176px;
        border-bottom: 3px solid var(--hc-ink);
    }

    .pictures span {
        display: grid;
        flex: 1;
        place-items: center;
        min-height: 0;
    }

    .pictures span + span {
        border-top: 3px solid var(--hc-ink);
    }

    .pictures svg {
        width: 88%;
        height: 88%;
    }

    path {
        fill: var(--hc-cream);
    }

    .specs {
        display: flex;
        gap: 4px;
        justify-content: center;
        padding: 12px 6px 8px;
    }

    p {
        margin: 0;
        font-size: 18px;
        line-height: 1.25;
        text-align: center;
    }

    .none {
        font-size: 21px;
    }

    .charts {
        display: flex;
        gap: 14px;
        align-items: center;
        padding: 12px 20px 12px 14px;
    }

    .charts img {
        height: 60px;
        border: 1.5px solid var(--hc-ink);
        border-radius: 2px;
    }

    .charts p {
        text-align: left;
    }

    .charts b {
        font-family: var(--hc-display);
        font-size: 23px;
        font-weight: 400;
    }

    @container game (width < 780px) {
        .stage {
            gap: 14px;
        }

        .brochures {
            gap: 8px;
        }

        article {
            flex-basis: 124px;
            padding-top: 5px;
            border-width: 3px;
        }

        h3 {
            padding: 1px 6px 2px;
            font-size: 13.5px;
        }

        .pictures {
            height: 92px;
        }

        .specs {
            gap: 2px;
            padding: 8px 2px 5px;
        }

        p {
            font-size: 14.5px;
        }

        .charts {
            padding: 8px 14px 8px 10px;
        }

        .charts img {
            height: 44px;
        }

        .charts b {
            font-size: 18px;
        }
    }

    @media (height < 480px) and (orientation: landscape) {
        .charts {
            display: none;
        }
    }
</style>
