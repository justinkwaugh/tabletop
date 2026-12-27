import type { GameAction } from '@tabletop/common'
import {
    isBuild,
    isBuildCity,
    isBuildInn,
    isBuildProducer,
    isCleanLand,
    isPlacePollution,
    type BuildOrder
} from '@tabletop/antiquity'
import { differentTurns } from '$lib/city/pieceShape.js'
import {
    chooseStage,
    pushStage,
    type Selection,
    type SelectionValues,
    type Tool
} from './stagedSelection.js'

// The choices as they stood before the press that placed it, so that it can go elsewhere at once.
export function restaged(action: GameAction): Selection | undefined {
    if (isBuild(action)) return restagedBuilding(action.order)
    if (isBuildProducer(action)) {
        return inHand({ kind: 'producer', producer: action.kind, good: action.good })
    }
    if (isBuildInn(action)) return paid(inHand({ kind: 'inn' }), action.payment)
    if (isBuildCity(action)) return paid(inHand({ kind: 'city' }), action.payment)
    if (isCleanLand(action)) return inHand({ kind: 'clean' })
    if (isPlacePollution(action) && action.hexes.length > 1) {
        return action.hexes.reduce<Selection>(
            (selection, _hex, index) =>
                pushStage(selection, 'hexes', action.hexes.slice(0, index + 1)),
            {}
        )
    }
    return undefined
}

function inHand(tool: Tool): Selection {
    return chooseStage({}, 'tool', tool)
}

// How it was paid for is kept, but is no step of its own to undo.
function paid(selection: Selection, payment: SelectionValues['payment']): Selection {
    return chooseStage(selection, 'payment', [...payment], 'auto')
}

function restagedBuilding({ building, house, saint, payment, placement, size }: BuildOrder) {
    const tool = inHand({ kind: 'building', building, ...(house === undefined ? {} : { house }) })
    const chosen = paid(saint ? chooseStage(tool, 'saint', saint) : tool, payment)
    const layFirst = size !== undefined || differentTurns(building).length > 1
    return layFirst
        ? chooseStage(chosen, 'citySpot', {
              placement: { ...placement },
              ...(size ? { size: { ...size } } : {})
          })
        : chosen
}
