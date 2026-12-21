import { describe, expect, it } from 'vitest'
import {
    controllingOwner,
    finiteCashOwnedBy,
    getCompany,
    privateOwner,
    trainsOwnedBy
} from '@tabletop/18xx'
import { auctionMinor, edit, finishStockRound, opened, setCash } from '../test/kit.js'

/** The Nikolaev auctioned, the operating round run to its train purchase. */
function nikolaevBuying(cash: number, loans = 0, phaseId?: string) {
    const game = opened(3)
    auctionMinor(game, 'N', 100)
    finishStockRound(game)
    edit(game, (state) => {
        setCash(state, 'N', cash)
        if (loans) getCompany(state, 'N').loans = loans
        if (phaseId) state.phaseId = phaseId
    })
    const steps = ['LayingTrack', 'PlacingStation', 'RunningTrains', 'DistributingEarnings']
    while (steps.includes(game.state.machineState))
        game.act(
            game.valid().includes('FinishTrack')
                ? 'FinishTrack'
                : game.valid().includes('FinishStations')
                  ? 'FinishStations'
                  : game.valid().includes('RunTrains')
                    ? 'RunTrains'
                    : 'DistributeEarnings',
            game.valid().includes('RunTrains')
                ? { companyId: 'N', routes: [] }
                : game.valid().includes('DistributeEarnings')
                  ? { companyId: 'N', choice: 'half-pay' }
                  : { companyId: 'N' }
        )
    return game
}

describe('1861 loans', () => {
    it('borrows the fewest R50 loans a trainless company needs for a bank train (§10.2)', () => {
        const game = nikolaevBuying(60)
        const [train] = game.state.trainInventory.trains.filter((entry) => entry.status === 'depot')
        game.act('BuyTrain', {
            companyId: 'N',
            trainId: train.id,
            definitionId: '2',
            expectedPrice: 100
        })
        const state = game.hydrated
        expect(getCompany(state, 'N').loans).toBe(1)
        // R60 and a loan's R45 after its first interest, less the R100 train.
        expect(finiteCashOwnedBy(state, { kind: 'company', companyId: 'N' })).toBe(5)
        expect(trainsOwnedBy(state, { kind: 'company', companyId: 'N' })).toHaveLength(1)
    })

    it('charges interest on the loans held and repays what it can (§10.8, §10.9)', () => {
        const game = nikolaevBuying(160, 2)
        const settle = game.actions.findLast((action) => action.type === 'SettleLoans')
        expect(settle?.metadata).toMatchObject({ interest: 10 })
        // R160 less R10 interest repays two loans.
        expect(getCompany(game.state, 'N').loans).toBeUndefined()
        expect(finiteCashOwnedBy(game.state, { kind: 'company', companyId: 'N' })).toBe(50)
    })

    it('nationalises a company that cannot pay its interest (§10.8, §11)', () => {
        const game = nikolaevBuying(0, 2)
        const settle = game.actions.findLast((action) => action.type === 'SettleLoans')
        expect(JSON.stringify(settle?.metadata)).toContain('nationalisation')
        expect(getCompany(game.state, 'N').closed).toBe(true)
        expect(game.state.machineState).not.toBe('BuyingTrains')
        // The price falls a space, and a space for each unpaid loan; the owner is paid two shares.
        const details = (
            settle?.metadata as {
                nationalisation: { price: number; payouts: { amount: number }[] }
            }
        ).nationalisation
        expect(details.price).toBe(35)
        expect(details.payouts.map((payout) => payout.amount)).toEqual([70])
        // The RSR takes the Moscow station with the station kept for Moscow.
        expect(game.state.stations.find((station) => station.id === 'RSR:station:1')).toMatchObject(
            { status: 'placed', position: { locationId: 'H8', nodeId: 'city-1' } }
        )
    })

    it('lets a company with loans buy a private before it repays them (§10, §10.9)', () => {
        const game = nikolaevBuying(60, 1, '3')
        const state = game.hydrated
        expect(getCompany(state, 'N').loans).toBe(1)
        expect(game.valid()).toEqual(expect.arrayContaining(['OfferPurchase', 'SettleLoans']))
        expect(game.valid()).not.toContain('BuyTrain')
        const director = controllingOwner(state, 'N')?.playerId
        const owned = state.companies.find(
            (company) =>
                company.kind === 'private' &&
                privateOwner(state, company.id)?.kind === 'player' &&
                Reflect.get(privateOwner(state, company.id) ?? {}, 'playerId') === director
        )
        expect(owned).toBeDefined()
        game.act('OfferPurchase', {
            companyId: 'N',
            asset: { kind: 'private', privateCompanyId: owned?.id },
            seller: { kind: 'player', playerId: director },
            price: 20
        })
        expect(getCompany(game.state, 'N').loans).toBe(1)
        game.act('SettleLoans', { companyId: 'N' })
        // R60 less the R20 private and R5 interest leaves too little to repay the loan.
        expect(getCompany(game.state, 'N').loans).toBe(1)
        expect(finiteCashOwnedBy(game.state, { kind: 'company', companyId: 'N' })).toBe(35)
        expect(game.valid()).toContain('FinishOperatingTurn')
        expect(game.valid()).not.toContain('SettleLoans')
    })

    it('settles at once when the director cannot buy a private (§10.9)', () => {
        const game = nikolaevBuying(160, 1, '2')
        expect(getCompany(game.state, 'N').loans).toBeUndefined()
        expect(game.valid()).not.toContain('SettleLoans')
    })

    it('settles through the private purchase window on a standing run instruction', () => {
        const game = opened(3)
        auctionMinor(game, 'N', 100)
        finishStockRound(game)
        edit(game, (state) => {
            setCash(state, 'N', 160)
            getCompany(state, 'N').loans = 1
            state.phaseId = '3'
        })
        game.act('SetRunInstruction', {
            outOfTurn: true,
            supersedable: true,
            supersessionScope: 'companyId',
            companyId: 'N',
            instruction: { payout: 'half-pay', run: { routes: [], key: 'n' } }
        })
        const settle = game.actions.findLast((action) => action.type === 'SettleLoans')
        expect(settle).toMatchObject({ source: 'system', companyId: 'N' })
        expect(getCompany(game.state, 'N').loans).toBeUndefined()
    })
})
