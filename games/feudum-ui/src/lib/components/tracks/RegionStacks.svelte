<script lang="ts">
    import { RegionIds, type HydratedFeudumGameState } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import CountChip from '$lib/components/map/CountChip.svelte'
    import PickChrome from '$lib/components/map/PickChrome.svelte'
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import {
        PlainChrome,
        dimmed,
        dimmedWithRest,
        isPickable,
        type BoardChrome
    } from '$lib/model/boardChrome.js'
    import { roleOf, stackTarget } from '$lib/model/boardOffer.js'
    import { stackView } from '$lib/model/boardView.js'
    import { StackFrame } from '$lib/model/ownChips.js'
    import {
        DieCentre,
        DieSize,
        StackCentres,
        StackCountOffset,
        StackSize
    } from '$lib/utils/boardGeometry.js'
    import { rectD } from '$lib/utils/veilShapes.js'

    /** R-4.3.1, R-4.3.2, R-4.11.1 */
    let { state, chrome = PlainChrome }: { state: HydratedFeudumGameState; chrome?: BoardChrome } =
        $props()

    /** The state keeps no roll, so the die rests on a face of five pips. */
    const DiePipRadius = 4
    const DieEdge = DieSize + 2
    const DiePips = [
        { x: -11, y: -11 },
        { x: 11, y: -11 },
        { x: 0, y: 0 },
        { x: -11, y: 11 },
        { x: 11, y: 11 }
    ] as const
</script>

{#each RegionIds as region (region)}
    {@const stack = stackView(state, region)}
    {@const centre = StackCentres[region]}
    {@const target = stackTarget(region)}
    {@const role = roleOf(chrome.offer, target)}
    <g data-stack={region} data-count={stack.count}>
        {#if stack.topEpoch !== undefined}
            <BoardPiece at={centre} piece="stack:{region}">
                <TileFace
                    faceShown={false}
                    epoch={stack.topEpoch}
                    {region}
                    size={StackSize}
                    x={-StackSize / 2}
                    y={-StackSize / 2}
                    dim={dimmed(role)}
                />
                <CountChip
                    count={stack.count}
                    x={StackCountOffset.x}
                    y={StackCountOffset.y}
                    dim={dimmed(role)}
                />
            </BoardPiece>
        {/if}
    </g>
    {#if chrome.openStack && stack.count > 0 && !isPickable(role)}
        <rect
            x={centre.x - StackSize / 2}
            y={centre.y - StackSize / 2}
            width={StackSize}
            height={StackSize}
            fill="transparent"
            role="button"
            tabindex="0"
            aria-label="Open the {region} stack"
            pointer-events="all"
            cursor="zoom-in"
            data-open-stack={region}
            onclick={({ currentTarget }) => chrome.openStack?.(region, currentTarget)}
            onkeydown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    chrome.openStack?.(region, event.currentTarget)
                }
            }}
        ></rect>
    {/if}
    <PickChrome {target} {chrome} at={centre} width={StackFrame} round={false} label={region} />
{/each}

<BoardPiece at={DieCentre} piece="progress-die">
    <g role="img" aria-label="progress die" data-die>
        <title>Progress die</title>
        <rect
            x={-DieSize / 2}
            y={-DieSize / 2}
            width={DieSize}
            height={DieSize}
            rx="7"
            fill="var(--feudum-wood-piece)"
            stroke="var(--feudum-wood-dark)"
            stroke-width="2"
        ></rect>
        {#each DiePips as pip, index (index)}
            <circle cx={pip.x} cy={pip.y} r={DiePipRadius} fill="var(--feudum-ink)" data-die-pip
            ></circle>
        {/each}
        {#if dimmedWithRest(chrome)}
            <PieceVeil
                shape={rectD(
                    { x: -DieEdge / 2, y: -DieEdge / 2, width: DieEdge, height: DieEdge },
                    8
                )}
            />
        {/if}
    </g>
</BoardPiece>
