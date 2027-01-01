<script lang="ts">
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import type { SeatNames } from '$lib/model/actionPanel.js'
    import { paidPoints } from '$lib/model/dawnScores.js'
    import { turnOf } from '$lib/model/endRun.svelte.js'
    import type { TurnedCharter } from '$lib/model/endShows.js'
    import { PointsOut, SealOut, turnedPlace } from '$lib/model/turnedPlace.js'
    import { writName } from '$lib/model/writLabels.js'
    import Enlargeable from './Enlargeable.svelte'

    /** R-4.4.3, R-6.2 */
    let {
        charters,
        seconds,
        seats,
        phone,
        width,
        height,
        reads,
        away
    }: {
        charters: readonly TurnedCharter[]
        seconds: number
        seats: SeatNames
        phone: boolean
        width: number
        height: number
        reads: boolean
        away: boolean
    } = $props()

    let place = $derived(turnedPlace({ count: charters.length, phone, width, height }))
    let turn = $derived(turnOf(seconds))
</script>

<div class="veil" class:away aria-hidden="true" data-turned-veil></div>
<div class="charters" class:phone class:away data-turned-charters>
    {#each charters as { playerId, writId, vp }, index (writId)}
        {@const box = place.boxes[index]}
        {#if box}
            <div
                class="charter"
                class:reads
                style:left="{box.x}px"
                style:top="{box.y}px"
                style:width="{place.width}px"
                data-turned-charter={playerId}
            >
                <div class="turns" style:transform="scaleX({turn.width})">
                    {#if turn.faceUp}
                        <Enlargeable
                            tag="div"
                            off={!reads}
                            label={writName(writId)}
                            detail="{seats.nameOf(playerId)} {paidPoints(vp)}"
                            face={() => ({
                                kind: 'writ',
                                faceShown: true,
                                writId,
                                holder: playerId
                            })}
                        >
                            <div data-writ-face={writId}>
                                <WritFace faceShown {writId} width={place.width} />
                            </div>
                        </Enlargeable>
                    {:else}
                        <WritFace faceShown={false} width={place.width} />
                    {/if}
                </div>
                <span class="seal" style:top="{-SealOut}px" style:right="{-SealOut}px">
                    <SealFace faceShown={false} size={place.width * 0.27} />
                </span>
                {#if turn.faceUp}
                    <span
                        class="pays"
                        style:bottom="{-PointsOut}px"
                        data-turned-vp={vp}
                        data-stage-tab={vp === 0 ? undefined : playerId}
                    >
                        <i style:background-color={seats.paintOf(playerId).fill}></i>
                        <span class="sr-only">{seats.nameOf(playerId)}</span>
                        {paidPoints(vp)}
                    </span>
                {/if}
            </div>
        {/if}
    {/each}
</div>

<style>
    .veil,
    .charters {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .veil {
        background: var(--feudum-dim);
        box-shadow: 0 0 0 8px var(--feudum-dim);
    }

    .away {
        visibility: hidden;
    }

    .charter {
        position: absolute;
    }

    .charter.reads {
        pointer-events: auto;
    }

    .seal {
        position: absolute;
        line-height: 0;
        pointer-events: none;
    }

    .pays {
        position: absolute;
        left: 50%;
        display: inline-flex;
        height: 26px;
        box-sizing: border-box;
        align-items: center;
        gap: 6px;
        padding-inline: 7px 10px;
        border: 1.5px solid var(--feudum-accent);
        border-radius: 9px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-accent-light);
        font-size: 18px;
        font-variant-numeric: tabular-nums;
        font-weight: 800;
        line-height: 1;
        pointer-events: none;
        transform: translateX(-50%);
        white-space: nowrap;
    }

    i {
        width: 13px;
        height: 13px;
        flex: none;
        box-sizing: border-box;
        border: 1.5px solid var(--feudum-text);
        border-radius: 50%;
    }

    .phone .pays {
        height: 21px;
        gap: 4px;
        padding-inline: 5px 7px;
        font-size: 14px;
    }

    .phone i {
        width: 10px;
        height: 10px;
    }
</style>
