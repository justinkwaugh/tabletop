import { assertExists } from '@tabletop/common'
import {
    GuildTrackSpaces,
    Landscapes,
    sum,
    type BeginDawn,
    type GuildTrackSpace,
    type Landscape,
    type MilitarySpaceId,
    type RegionId,
    type SpaceId
} from '@tabletop/feudum'

export type DawnRecord = NonNullable<BeginDawn['metadata']>
type DawnRow = DawnRecord['sheet'][number]

/** R-4.12.1, R-4.12.2 */
export const ScoreColumns = ['ranks', 'landscapes', 'regions', 'disloyalty'] as const
export type ScoreColumn = (typeof ScoreColumns)[number]

export type ScorePlace =
    | { readonly at: 'rank'; readonly space: GuildTrackSpace }
    | { readonly at: 'landscape'; readonly spaceId: SpaceId }
    | { readonly at: 'region'; readonly region: RegionId }
    | { readonly at: 'service'; readonly space: MilitarySpaceId }

export interface Score {
    readonly column: ScoreColumn
    readonly playerId: string
    readonly vp: number
    /** None in a dawn recorded before its place was. */
    readonly place?: ScorePlace
}

/** R-4.12.3 */
export interface Fill {
    readonly spaceId: SpaceId
    readonly resource: Landscape['resource']
    readonly added: number
}

function rankScores({ playerId, ranks }: DawnRow): Score[] {
    return ranks.map(({ guild, rank, vp }) => {
        const space = GuildTrackSpaces.find((one) => one.guild === guild && one.rank === rank)
        assertExists(space, `R-1.3 ${guild} has a ${rank} space`)
        return { column: 'ranks', playerId, vp, place: { at: 'rank', space } }
    })
}

function landscapeScores({ playerId, landscapes }: DawnRow): Score[] {
    const { spaces, vp } = landscapes
    if (!spaces) {
        return vp === 0 ? [] : [{ column: 'landscapes', playerId, vp }]
    }
    return spaces.map((space) => ({
        column: 'landscapes',
        playerId,
        vp: space.vp,
        place: { at: 'landscape', spaceId: space.spaceId }
    }))
}

/** R-4.12.1 One vp for a seat's first active region and two for each further one. */
function regionScores({ playerId, activeRegions }: DawnRow): Score[] {
    return activeRegions.regions.map((region, index) => ({
        column: 'regions',
        playerId,
        vp: index === 0 ? 1 : 2,
        place: { at: 'region', region }
    }))
}

function disloyaltyScores({
    playerId,
    disloyaltyVp: vp,
    disloyaltySpace: space
}: DawnRow): Score[] {
    if (vp === 0) {
        return []
    }
    return [
        {
            column: 'disloyalty',
            playerId,
            vp,
            ...(space ? { place: { at: 'service', space } } : {})
        }
    ]
}

const ScoresOf: Readonly<Record<ScoreColumn, (row: DawnRow) => Score[]>> = {
    ranks: rankScores,
    landscapes: landscapeScores,
    regions: regionScores,
    disloyalty: disloyaltyScores
}

/** R-4.12.1, R-4.12.2 */
export function scoresIn(
    { sheet }: Pick<DawnRecord, 'sheet'>,
    column: ScoreColumn
): readonly Score[] {
    return sheet.flatMap((row) => ScoresOf[column](row))
}

/** R-4.12.3 */
export function fillsOf({ fills }: Pick<DawnRecord, 'fills'>): readonly Fill[] {
    return fills
        .filter(({ added }) => added > 0)
        .map(({ spaceId, landscape, added }) => {
            const held = Landscapes.find(({ kind }) => kind === landscape)
            assertExists(held, `R-4.3.4 ${landscape} holds a resource`)
            return { spaceId, resource: held.resource, added }
        })
}

export interface DawnTableRow {
    readonly playerId: string
    readonly points: readonly (number | undefined)[]
    readonly total: number
}

/** R-4.12.1, R-4.12.2 */
export function dawnTableRows(
    record: Pick<DawnRecord, 'sheet'>,
    counted: readonly Score[],
    begun: readonly ScoreColumn[]
): readonly DawnTableRow[] {
    const all = ScoreColumns.map((column) => scoresIn(record, column))
    return record.sheet.map(({ playerId }) => {
        const own = counted.filter((score) => score.playerId === playerId)
        return {
            playerId,
            points: ScoreColumns.map((column, index) => {
                const shown = own.filter((score) => score.column === column)
                const waits = all[index].some((score) => score.playerId === playerId)
                return shown.length > 0 || (!waits && begun.includes(column))
                    ? sum(shown.map(({ vp }) => vp))
                    : undefined
            }),
            total: sum(own.map(({ vp }) => vp))
        }
    })
}

export function signedPoints(vp: number): string {
    return vp < 0 ? `−${-vp}` : `+${vp}`
}

export const paidPoints = (vp: number): string => (vp === 0 ? '0' : signedPoints(vp))
