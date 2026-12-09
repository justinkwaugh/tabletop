import {
    CashPayment,
    closePrivate,
    getCompany,
    privateOwner,
    settleCashPayments,
    startCompanyAtPar,
    systemEvent,
    titleAction,
    type ActionDefinition
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { homePairs, isHomePair } from './cities.js'
import {
    BrownPrivateIds,
    ConvertingPrivateIds,
    Locals1839,
    PrivateCatalog1839
} from './companies.js'
import { IpoPoolId1839 } from './names.js'
import { reserveHomes } from './stock.js'
import { ConvertedParSpaceId1839, Market1839 } from './stockMarket.js'
import { TakingLocalState, type HydratedState1839, type StateHandler1839 } from './state.js'

const Id = Type.String({ minLength: 1 })

/** The shares a closed yellow or brown private becomes: the director's and two others (§14.2.3). */
const OrdinaryShares = 2
/** What its owner receives when no local or no homes are left (§14.2.3). */
export const ConversionCash1839 = 80

/** Notes the open yellow and brown privates whose owners take a local as they close. */
export function recordConversions(
    state: HydratedState1839,
    privateIds: readonly string[]
): { privateId: string; playerId: string }[] {
    const added = privateIds.flatMap((privateId) => {
        if (!ConvertingPrivateIds.includes(privateId) || getCompany(state, privateId).closed)
            return []
        const owner = privateOwner(state, privateId)
        return owner?.kind === 'player' ? [{ privateId, playerId: owner.playerId }] : []
    })
    state.conversions = [...state.conversions, ...added]
    return added
}

/** The conversion to make now: the closed private of the greatest face value (§8.3). */
export function nextConversion(
    state: HydratedState1839
): { privateId: string; playerId: string } | undefined {
    return [...state.conversions].sort(
        (a, b) =>
            PrivateCatalog1839.faceValue(b.privateId) - PrivateCatalog1839.faceValue(a.privateId)
    )[0]
}

/** Locals in the supply, unparred. */
export function unparredLocalIds(state: HydratedState1839): string[] {
    return Locals1839.filter(({ id }) => !getCompany(state, id).started).map(({ id }) => id)
}

/** Whether its owner can take a local: one is unparred and two homes are open to it. */
export function canTakeLocal(state: HydratedState1839): boolean {
    return unparredLocalIds(state).length > 0 && homePairs(state).length > 0
}

/** A brown private whose company has bought a train and finished its operating turn (§14.2.3.3). */
export function brownPrivateToClose(state: HydratedState1839): string | undefined {
    const completed = state.operatingSet?.completedCompanyIds ?? []
    return BrownPrivateIds.find((privateId) => {
        const companyId = state.privateMajors[privateId]
        return (
            !getCompany(state, privateId).closed &&
            getCompany(state, companyId).operated &&
            completed.includes(companyId)
        )
    })
}

function finishConversion(state: HydratedState1839, privateId: string): void {
    state.conversions = state.conversions.filter((entry) => entry.privateId !== privateId)
}

const CloseBrownPrivateAction = systemEvent('CloseBrownPrivate', {
    privateId: Id,
    metadata: Type.Optional(Type.Object({ playerId: Id }, { additionalProperties: false }))
})
export const CloseBrownPrivate = CloseBrownPrivateAction.schema
export type CloseBrownPrivate = Type.Static<typeof CloseBrownPrivate>
export const isCloseBrownPrivate = CloseBrownPrivateAction.is

export class HydratedCloseBrownPrivate
    extends CloseBrownPrivateAction.Base
    implements CloseBrownPrivate
{
    declare type: 'CloseBrownPrivate'
    declare privateId: string
    declare metadata?: CloseBrownPrivate['metadata']
    apply(state: HydratedState1839): void {
        assert(
            this.source === ActionSource.System && brownPrivateToClose(state) === this.privateId,
            'A brown private closes after its company’s first turn'
        )
        const [conversion] = recordConversions(state, [this.privateId])
        closePrivate(state, this.privateId)
        assertExists(conversion, 'A brown private belongs to a player')
        this.metadata = { playerId: conversion.playerId }
    }
}

const StartConversionsAction = systemEvent('StartConversions', {
    metadata: Type.Optional(
        Type.Object(
            {
                conversions: Type.Array(
                    Type.Object({ privateId: Id, playerId: Id }, { additionalProperties: false })
                )
            },
            { additionalProperties: false }
        )
    )
})
export const StartConversions = StartConversionsAction.schema
export type StartConversions = Type.Static<typeof StartConversions>
export const isStartConversions = StartConversionsAction.is

/** Turns to the owners of the privates that closed in the turn, for their locals (§8.3). */
export class HydratedStartConversions
    extends StartConversionsAction.Base
    implements StartConversions
{
    declare type: 'StartConversions'
    declare metadata?: StartConversions['metadata']
    apply(state: HydratedState1839): void {
        assert(
            this.source === ActionSource.System && state.conversions.length > 0,
            'Locals are taken for privates that closed'
        )
        this.metadata = { conversions: state.conversions.map((entry) => ({ ...entry })) }
    }
}

const TakeLocalAction = titleAction('TakeLocal', {
    privateId: Id,
    companyId: Id,
    homes: Type.Tuple([Id, Id]),
    metadata: Type.Optional(
        Type.Object(
            { certificateIds: Type.Array(Id), marketSpaceId: Id },
            { additionalProperties: false }
        )
    )
})
export const TakeLocal = TakeLocalAction.schema
export type TakeLocal = Type.Static<typeof TakeLocal>
export const isTakeLocal = TakeLocalAction.is

/** Takes 40% of a new local, parred at ƒ25, and reserves its homes (§14.2.3). */
export class HydratedTakeLocal extends TakeLocalAction.Base implements TakeLocal {
    declare type: 'TakeLocal'
    declare playerId: string
    declare privateId: string
    declare companyId: string
    declare homes: [string, string]
    declare metadata?: TakeLocal['metadata']
    isValid(state: HydratedState1839): boolean {
        const conversion = nextConversion(state)
        return (
            this.source === ActionSource.User &&
            state.machineState === TakingLocalState &&
            conversion?.privateId === this.privateId &&
            conversion.playerId === this.playerId &&
            unparredLocalIds(state).includes(this.companyId) &&
            isHomePair(state, this.homes)
        )
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'A closed private’s owner takes an unparred local')
        startCompanyAtPar(state, Market1839, this.companyId, ConvertedParSpaceId1839)
        const available = state.certificates.filter(
            (certificate) =>
                certificate.kind === 'share' &&
                certificate.companyId === this.companyId &&
                certificate.poolId === IpoPoolId1839
        )
        const isDirectors = (certificate: (typeof available)[number]) =>
            certificate.kind === 'share' && !!certificate.president
        const taken = [
            ...available.filter(isDirectors),
            ...available.filter((certificate) => !isDirectors(certificate)).slice(0, OrdinaryShares)
        ]
        for (const certificate of taken) {
            certificate.owner = { kind: 'player', playerId: this.playerId }
            delete certificate.poolId
        }
        reserveHomes(state, this.companyId, this.homes)
        finishConversion(state, this.privateId)
        this.metadata = {
            certificateIds: taken.map(({ id }) => id),
            marketSpaceId: ConvertedParSpaceId1839
        }
    }
}

const PayConversionAction = systemEvent('PayConversion', {
    privateId: Id,
    metadata: Type.Optional(Type.Object({ payment: CashPayment }, { additionalProperties: false }))
})
export const PayConversion = PayConversionAction.schema
export type PayConversion = Type.Static<typeof PayConversion>
export const isPayConversion = PayConversionAction.is

/** With no local or no homes left, the private's owner receives ƒ80 instead (§14.2.3). */
export class HydratedPayConversion extends PayConversionAction.Base implements PayConversion {
    declare type: 'PayConversion'
    declare privateId: string
    declare metadata?: PayConversion['metadata']
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.System &&
            state.machineState === TakingLocalState &&
            nextConversion(state)?.privateId === this.privateId &&
            !canTakeLocal(state)
        )
    }
    apply(state: HydratedState1839): void {
        const conversion = nextConversion(state)
        assert(this.isValid(state) && conversion, 'Cash takes the place of a local none can take')
        const payment: CashPayment = {
            from: { kind: 'bank' },
            to: { kind: 'player', playerId: conversion.playerId },
            amount: ConversionCash1839
        }
        settleCashPayments(state, [payment])
        finishConversion(state, this.privateId)
        this.metadata = { payment }
    }
}

export const ConversionActions1839: ActionDefinition[] = [
    CloseBrownPrivateAction.define((action) => new HydratedCloseBrownPrivate(action)),
    StartConversionsAction.define((action) => new HydratedStartConversions(action)),
    TakeLocalAction.define((action) => new HydratedTakeLocal(action)),
    PayConversionAction.define((action) => new HydratedPayConversion(action))
]

export const takingLocalHandler: StateHandler1839 = {
    isValidAction: (action, context) =>
        (action instanceof HydratedTakeLocal || action instanceof HydratedPayConversion) &&
        action.isValid(context.gameState),
    validActionsForPlayer: (playerId, context) =>
        nextConversion(context.gameState)?.playerId === playerId && canTakeLocal(context.gameState)
            ? ['TakeLocal']
            : [],
    enter(context) {
        const state = context.gameState
        const conversion = nextConversion(state)
        assertExists(conversion, 'A closed private’s owner takes a local')
        state.activePlayerIds = [conversion.playerId]
        if (!canTakeLocal(state))
            context.addSystemAction(PayConversion, { privateId: conversion.privateId })
    },
    onAction: (_action, context) =>
        context.gameState.conversions.length ? TakingLocalState : 'OperatingSet'
}
