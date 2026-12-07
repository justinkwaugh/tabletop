import type * as Type from 'typebox'
import { AwardShare } from '../actions/awardShare.js'
import { CompleteExpansion } from '../actions/endExpansion.js'
import { OpenWabash } from '../actions/openWabash.js'
import { PayChicagoDividend } from '../actions/payChicagoDividend.js'
import { PayGeneralDividends } from '../actions/payGeneralDividends.js'
import { ActionType } from './actions.js'
import { WabashApiActions } from './apiActions.js'

// Every serialized action: the players' own and the system's.
export const WabashActionSchemas = {
    ...WabashApiActions,
    [ActionType.AwardShare]: AwardShare,
    [ActionType.CompleteExpansion]: CompleteExpansion,
    [ActionType.PayChicagoDividend]: PayChicagoDividend,
    [ActionType.OpenWabash]: OpenWabash,
    [ActionType.PayGeneralDividends]: PayGeneralDividends
} satisfies Record<ActionType, Type.TSchema>
