<script lang="ts">
    import { paidPoints } from '$lib/model/dawnScores.js'
    import { dropOf } from '$lib/model/endRun.svelte.js'
    import type { EndPurse } from '$lib/model/endTable.js'
    import type { PursePlace } from '$lib/model/pursePlace.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'

    /** R-6.2 */
    let {
        purses,
        seconds,
        paintOf,
        place
    }: {
        purses: readonly EndPurse[]
        seconds: number
        paintOf: (playerId: string) => SeatPaint
        place: PursePlace
    } = $props()

    let rows = $derived(
        [0, place.first]
            .map((before, row) => ({
                before,
                row: purses.slice(before, row === 0 ? place.first : undefined)
            }))
            .filter(({ row }) => row.length > 0)
    )
</script>

<div
    class="purses"
    class:small={place.small}
    style:left="{place.left}px"
    style:bottom="calc(var(--foot-covered, 0px) + {place.bottom}px)"
    aria-hidden="true"
    data-end-purses
>
    {#each rows as { before, row } (before)}
        <div class="row">
            {#each row as { playerId, held, vp }, index (playerId)}
                {@const above = dropOf(seconds, before + index)}
                <span
                    class="purse"
                    class:waits={above === undefined}
                    style:transform="translateY({above ?? 0}px)"
                    data-end-purse={playerId}
                    data-stage-tab={playerId}
                >
                    <i style:background-color={paintOf(playerId).fill}></i>
                    {#if held !== undefined}
                        <ShillingToken value={1} size={place.small ? 19 : 26} />
                        <span class="held">{held}</span>
                        <svg viewBox="0 0 10 12" width="9" height="11">
                            <path d="M1 1 L9 6 L1 11 Z" fill="var(--feudum-text-muted)"></path>
                        </svg>
                    {/if}
                    <span>{paidPoints(vp)}</span>
                </span>
            {/each}
        </div>
    {/each}
</div>

<style>
    .purses {
        position: absolute;
        right: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        pointer-events: none;
    }

    .row {
        display: flex;
        gap: 14px;
    }

    .small {
        gap: 5px;
    }

    .small .row {
        gap: 6px;
    }

    .purse {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px 5px 7px;
        border: 1.5px solid var(--feudum-accent);
        border-radius: 11px;
        background: var(--feudum-surface-raised);
        box-shadow: 0 2px 8px rgb(0 0 0 / 60%);
        color: var(--feudum-accent-light);
        font-size: 18px;
        font-weight: 800;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .small .purse {
        gap: 4px;
        padding: 3px 7px 3px 4px;
        font-size: 14px;
    }

    .waits {
        visibility: hidden;
    }

    .held {
        color: var(--feudum-text);
    }

    i {
        width: 13px;
        height: 13px;
        flex: none;
        border: 1.5px solid var(--feudum-text);
        border-radius: 50%;
    }

    .small i {
        width: 10px;
        height: 10px;
    }
</style>
