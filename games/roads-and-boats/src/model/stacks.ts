import * as Type from 'typebox'
import { assert } from '@tabletop/common'
import { Good, mergeGoods, type GoodAmount, type Goods } from '../components/goods.js'

export type Mover = Type.Static<typeof Mover>
export const Mover = Type.Object({ playerId: Type.String(), transporterId: Type.String() })

// `movedBy` names the transporters that moved these goods this turn, one for each player at most: no
// other transporter of the same player may move them again. A manager made this turn is `fresh`, and
// works from the next turn on (designer, forum thread 3758406).
export type Stack = Type.Static<typeof Stack>
export const Stack = Type.Object({
    good: Type.Enum(Good),
    count: Type.Integer({ minimum: 1 }),
    movedBy: Type.Optional(Type.Array(Mover, { minItems: 1 })),
    fresh: Type.Optional(Type.Literal(true))
})

function sameMovers(a: readonly Mover[] = [], b: readonly Mover[] = []): boolean {
    return (
        a.length === b.length &&
        a.every(({ playerId, transporterId }) =>
            b.some((mover) => mover.playerId === playerId && mover.transporterId === transporterId)
        )
    )
}

export function addStack(stacks: Stack[], added: Stack) {
    const same = stacks.find(
        ({ good, movedBy, fresh }) =>
            good === added.good && fresh === added.fresh && sameMovers(movedBy, added.movedBy)
    )
    if (same) same.count += added.count
    else stacks.push({ ...added })
}

export function addStacks(stacks: Stack[], added: readonly Stack[]) {
    for (const stack of added) addStack(stacks, stack)
}

export function movedAlong(stack: Stack, mover: Mover): Stack {
    const others = (stack.movedBy ?? []).filter(({ playerId }) => playerId !== mover.playerId)
    return { ...stack, movedBy: [...others, mover] }
}

export function takeGoods(
    stacks: Stack[],
    goods: readonly GoodAmount[],
    rank: (stack: Stack) => number = () => 0
): Stack[] {
    const taken: Stack[] = []
    for (const { good, count } of goods) {
        let missing = count
        const sources = stacks
            .filter((stack) => stack.good === good)
            .toSorted((a, b) => rank(a) - rank(b))
        for (const source of sources) {
            const part = Math.min(missing, source.count)
            if (part === 0) continue
            addStack(taken, { ...source, count: part })
            source.count -= part
            missing -= part
        }
        assert(missing === 0, `Not enough ${good}`)
    }
    stacks.splice(0, stacks.length, ...stacks.filter(({ count }) => count > 0))
    return taken
}

export function holds(stacks: readonly GoodAmount[], goods: readonly GoodAmount[]): boolean {
    return mergeGoods(goods).every(
        ({ good, count }) =>
            stacks.reduce((sum, stack) => (stack.good === good ? sum + stack.count : sum), 0) >=
            count
    )
}

export function plain(stacks: readonly GoodAmount[]): Goods {
    return mergeGoods(stacks)
}
