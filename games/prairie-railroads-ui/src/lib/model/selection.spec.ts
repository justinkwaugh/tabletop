import { describe, expect, it } from 'vitest'
import { setStagedSelectionValue } from '@tabletop/frontend-components'
import { RailroadId } from '@tabletop/prairie-railroads'
import {
    BuildStageOrder,
    clearFirstLink,
    selectBuildRailroad,
    selectFirstLink
} from './selection.js'

describe('the build selection', () => {
    it('throws for a stage outside the stage order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, string>, string>(
                {},
                BuildStageOrder,
                'notAStage',
                'x',
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })

    it('clears the first segment when the railroad is chosen again', () => {
        const staged = selectFirstLink(selectBuildRailroad({}, RailroadId.CRIP), 'segment')
        const other = selectBuildRailroad(staged, RailroadId.ATSF)
        expect(other.railroad?.value).toBe(RailroadId.ATSF)
        expect(other.firstLink).toBeUndefined()
        const same = selectBuildRailroad(staged, RailroadId.CRIP)
        expect(same.railroad?.value).toBe(RailroadId.CRIP)
        expect(same.firstLink).toBeUndefined()
    })

    it('marks each press as a manual stage', () => {
        const staged = selectFirstLink(selectBuildRailroad({}, RailroadId.CRIP), 'segment')
        expect(staged.railroad?.source).toBe('manual')
        expect(staged.firstLink?.source).toBe('manual')
    })

    it('drops only the first segment when it is cleared', () => {
        const staged = selectFirstLink(selectBuildRailroad({}, RailroadId.CRIP), 'segment')
        const cleared = clearFirstLink(staged)
        expect(cleared.railroad?.value).toBe(RailroadId.CRIP)
        expect(cleared.firstLink).toBeUndefined()
    })
})
