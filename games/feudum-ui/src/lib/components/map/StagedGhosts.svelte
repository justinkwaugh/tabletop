<script lang="ts">
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import { asksPilfer } from '$lib/model/pilferChips.js'
    import { shownOn } from '$lib/model/shownPieces.js'
    import { PawnSize, PieceSlotCount, spaceGeometry } from '$lib/utils/boardGeometry.js'

    /** R-3.7.1 */
    let {
        state,
        chrome = PlainChrome
    }: {
        state: HydratedFeudumGameState
        chrome?: BoardChrome
    } = $props()

    let ghosts = $derived(
        (chrome.offer.trail && !asksPilfer(chrome.offer)
            ? (chrome.offer.staged ?? [])
            : []
        ).flatMap((staged) => {
            if (staged.from === staged.to) {
                return []
            }
            const slot = shownOn(state, chrome.offer, staged.from).shown.length
            const at = spaceGeometry(staged.from).pieceSlots.at(slot)
            return slot < PieceSlotCount && at ? [{ staged, at }] : []
        })
    )
</script>

{#each ghosts as { staged, at } (staged.target)}
    <circle
        cx={at.x}
        cy={at.y}
        r={PawnSize / 2}
        fill="none"
        stroke={chrome.markerPaint?.fill ?? 'var(--feudum-text)'}
        stroke-width="3"
        stroke-dasharray="7 6"
        pointer-events="none"
        data-staged-ghost={staged.target}
    ></circle>
{/each}
