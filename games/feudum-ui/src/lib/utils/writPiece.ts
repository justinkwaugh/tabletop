import type { WritId } from '@tabletop/feudum'
import type { Attachment } from 'svelte/attachments'
import { OwnHandSet, type ReadPiece, type TableLayers } from '$lib/model/tableLayers.svelte.js'
import type { MatWrit } from '$lib/model/writMat.js'
import { titleRootOf } from '$lib/utils/titleRoot.js'

/** A raised writ lies where it stands, not in the gap it left in its row. */
function placeOf(writId: WritId, row: Element | undefined): Element | undefined {
    return row
        ? (titleRootOf(row).querySelector(`[data-raised-writ="${writId}"] [data-raised-card]`) ??
              row.querySelector(`[data-mat-writ="${writId}"] .face`) ??
              undefined)
        : undefined
}

export function writPiece(writId: WritId, row: () => Element | undefined): ReadPiece {
    return {
        key: writId,
        face: () => ({ kind: 'writ', faceShown: true, writId }),
        place: () => placeOf(writId, row())
    }
}

export function writsToRead(
    layers: TableLayers | undefined,
    writs: () => readonly MatWrit[]
): Attachment<HTMLElement> {
    return (row) =>
        layers?.lay(
            {},
            {
                set: OwnHandSet,
                pieces: () => writs().map(({ writId }) => writPiece(writId, () => row)),
                stands: () => row
            }
        )
}
