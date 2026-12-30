<script lang="ts">
    import {
        EpicVoyageTrack,
        MilitaryServiceTrack,
        type HydratedFeudumGameState
    } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import PickChrome from '$lib/components/map/PickChrome.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import { PlainChrome, dimmed, type BoardChrome } from '$lib/model/boardChrome.js'
    import { militaryTarget, roleOf, voyageTarget } from '$lib/model/boardOffer.js'
    import { serviceDiscs, voyageDiscs } from '$lib/model/boardView.js'
    import { ServiceRing, VoyageRing } from '$lib/model/ownChips.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import {
        ServiceFanStep,
        ServiceSpaces,
        TrackDiscSize,
        VoyageFanStep,
        VoyageSpaces,
        fanOffset,
        trackPlace
    } from '$lib/utils/boardGeometry.js'

    /** R-3.7.5, R-4.9-H2 */
    let {
        state,
        paintOf,
        chrome = PlainChrome
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
    } = $props()

    function voyageRole(spaceId: string) {
        const number = EpicVoyageTrack.find(({ id }) => id === spaceId)?.space
        return number === undefined ? 'plain' : roleOf(chrome.offer, voyageTarget(number))
    }

    function serviceRole(spaceId: string) {
        const number = MilitaryServiceTrack.find(({ id }) => id === spaceId)?.space
        return number === undefined ? 'plain' : roleOf(chrome.offer, militaryTarget(number))
    }
</script>

{#each voyageDiscs(state) as disc (disc.key)}
    {@const at = trackPlace(VoyageSpaces, disc.spaceId)}
    <BoardPiece
        at={{ x: at.x + fanOffset(disc.index, disc.count, VoyageFanStep), y: at.y }}
        piece={disc.key}
    >
        <SeatToken
            kind="disc"
            paint={paintOf(disc.playerId)}
            size={TrackDiscSize}
            x={-TrackDiscSize / 2}
            y={-TrackDiscSize / 2}
            dim={dimmed(voyageRole(disc.spaceId))}
        />
    </BoardPiece>
{/each}
{#each serviceDiscs(state) as disc (disc.key)}
    {@const at = trackPlace(ServiceSpaces, disc.spaceId)}
    <BoardPiece
        at={{ x: at.x + fanOffset(disc.index, disc.count, ServiceFanStep), y: at.y }}
        piece={disc.key}
    >
        <SeatToken
            kind="disc"
            paint={paintOf(disc.playerId)}
            size={TrackDiscSize}
            x={-TrackDiscSize / 2}
            y={-TrackDiscSize / 2}
            dim={dimmed(serviceRole(disc.spaceId))}
        />
    </BoardPiece>
{/each}
{#each EpicVoyageTrack as space (space.id)}
    <PickChrome
        target={voyageTarget(space.space)}
        {chrome}
        at={trackPlace(VoyageSpaces, space.id)}
        width={VoyageRing}
        label="Voyage {space.space}"
    />
{/each}
{#each MilitaryServiceTrack as space (space.id)}
    <PickChrome
        target={militaryTarget(space.space)}
        {chrome}
        at={trackPlace(ServiceSpaces, space.id)}
        width={ServiceRing.width}
        height={ServiceRing.height}
        label="Military service {space.space}"
    />
{/each}
