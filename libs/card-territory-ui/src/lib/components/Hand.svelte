<script lang="ts">
    import { Popover } from 'flowbite-svelte'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import { untrack, type Snippet } from 'svelte'
    import type { Point } from '@tabletop/common'
    import { flip } from 'svelte/animate'
    import { backOut, cubicOut } from 'svelte/easing'
    import { prefersReducedMotion } from 'svelte/motion'
    import CardRing from './CardRing.svelte'
    import CardCloseUp from './CardCloseUp.svelte'
    import { CloseLook } from './closeLook.svelte.js'
    import HandCard from './HandCard.svelte'
    import { cardRules } from '../board/cardRules.js'
    import { PILE_SHOWN } from '../animators/handMotion.svelte.js'
    import { handDrag, noTextSelection } from './handDrag.js'
    import { moved } from '../model/handOrder.js'
    import JoinedCoins from './JoinedCoins.svelte'
    import PowerCoin from './PowerCoin.svelte'
    import RunRail from './RunRail.svelte'
    import WildCoin from './WildCoin.svelte'
    import { evenRows, pileGroups } from '../model/pileGroups.js'
    import { TAKE_BACK } from '../words/powerPrompts.js'
    import { MediaQuery } from 'svelte/reactivity'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { coinLook } from '../board/coinLook.svelte.js'
    import { coinRadius, coinSlots, coinSpots } from '../board/coins.js'
    import { COIN_DOWN, FULL_COIN } from '../animators/wildCoin.js'
    import { backLook, tarotBackground } from '../board/cardBacks.js'
    import { heldCards, isHiddenCard } from '../model/hiddenHand.js'
    import BackPicture from './BackPicture.svelte'
    import PileCount from './PileCount.svelte'

    // The hand's tray, parting it from the board cut off behind it; beside the board it takes more
    // room than the hand, and is laid out round it.
    let { tray }: { tray?: Snippet } = $props()

    // Along the bottom of the table: the hand fanned, the bid cards waiting to be taken, the
    // piles. A card played rises over the hand while its powers are used, then goes to the
    // discard pile; taken back, it returns to the hand.
    const session = getTableSession()
    // The cards' backs: the tarot's, or white or black with the title's emblem by the minimal
    // faces.
    const backs = $derived(backLook(session.faces))
    // As a change plays, the hand, the cards in play and the discard pile show the incoming
    // state at once, the hand's motion moving each card from where it was (animators/handMotion).
    // A card staged to play shows out of the hand, played, before it is sent.
    const showing = $derived(
        session.handMotion.shown ?? { state: session.turnState, actions: session.turnActions }
    )
    const game = $derived(showing.state)
    const shownInPlay = $derived(session.inPlayOf(showing.state, showing.actions))
    const faction = $derived(session.shownHandFaction)
    // A spectator's is of cards they may not see (model/hiddenHand).
    const hand = $derived(faction ? heldCards(game.faction(faction.id)) : [])
    // The card held out over it, as one bid is.
    const heldOut = $derived(faction ? session.heldOutOf(game, faction.id) : undefined)
    // Nothing by the hand eases by a transition of its own while a change is shown or put on
    // screen: the change's own motion has moved it, or nothing should.
    const instant = $derived(session.handMotion.presenting || session.publishing)
    const acting = $derived(session.actingFaction?.id === faction?.id && faction !== undefined)
    const pool = $derived(session.poolOf(game))
    const discard = $derived(session.shownDiscardOf(game, shownInPlay))
    // The top of the discard pile, deep enough that every card discarded at once lands on it.
    const pileTop = $derived(discard.slice(-PILE_SHOWN))
    // Cards the Star or the Tower may take from the discard pile, chosen in its view. The card in
    // play is among them, being in the discard pile already.
    const offering = $derived(acting && session.offeredDiscards.size > 0)
    const viewed = $derived([
        ...discard,
        ...[...session.offeredDiscards.keys()].filter((cardId) => !discard.includes(cardId))
    ])
    // Whether a power takes back as many as may be from anywhere in the pile, each picked by a tap.
    const recalling = $derived(session.recallLimit > 0)
    // The whole discard pile laid out to look through, by suit and rank or newest first.
    const laidOutPile = $derived(recalling ? game.discard : viewed)
    const discardGroups = $derived(session.discardsInOrder ? [] : pileGroups(laidOutPile))
    // The card in play may be one of them, and a tap on it there uses it, as one in the view.
    const offeredInPlay = (cardId: number) => offering && session.offeredDiscards.has(cardId)
    // Cards a power takes back off the top of the pile: shown above it from when they are offered,
    // until a tap on the pile puts them away, as many of them chosen as may be until the viewer
    // says fewer.
    const takeBacks = $derived(session.takeBacks)
    let takeCount = $derived(takeBacks.length)
    const taking = $derived(takeBacks.length > 0 || recalling)
    let takeOpen = $derived(taking)
    let viewOpen = $state(false)
    function chooseFromView(cardId: number) {
        viewOpen = false
        session.tapDiscard(cardId)
    }
    // Each group's cards overlap as the hand's do, in rows no wider than the view.
    const narrow = new MediaQuery('max-width: 639px')
    const perRow = $derived(narrow.current ? 10 : 13)
    // In the pile's own order, one fewer to a row, for the line down beside the rows.
    const orderedRows = $derived(
        session.discardsInOrder ? evenRows(laidOutPile.toReversed(), perRow - 1) : []
    )
    const choosableInView = (cardId: number) =>
        recalling || (offering && session.offeredDiscards.has(cardId))
    const closeLook = new CloseLook(
        (cardId) =>
            choosableInView(cardId) || takeBacks.some((takeBack) => takeBack.cardId === cardId)
    )
    // A card of the hand held is drawn large to read, a tap on it still its own.
    const handLook = new CloseLook(
        () => true,
        true,
        (cardId) => hand.includes(cardId)
    )
    function orderPile(inOrder: boolean) {
        closeLook.close()
        session.showDiscardsInOrder(inOrder)
    }
    const uid = $props.id()
    const discardOpener = `ct-discard-${uid}`

    // How far round from upright each card of the hand leans, and how far it rises, in a fan:
    // the outer cards stand on the strip's foot and those between rise in an arc above them. A
    // hand past the limit closes up into the same arc, so it rises no further over the board.
    const LEAN = 3.5
    const DROP = 2.2
    const FULL_HAND = 6

    // The hand's places, in order. The card played from the hand keeps its place while it is out,
    // so it rises from where it was and the hand does not close up under it until it is spent.
    // Where each card sat is remembered, so the place stays open while its powers are used.
    // Kept for each colour, so looking at another of the viewer's hands loses no place.
    const homes = $derived.by(() => {
        const id = faction?.id ?? -1
        let places = session.handHomes.get(id)
        if (!places) {
            places = new Map()
            session.handHomes.set(id, places)
        }
        return places
    })
    // The hand as the viewer has laid it out, and as it shows while a card is dragged along it,
    // the others parting where it would go.
    const laidOut = $derived(
        faction && !session.watching ? session.arrangedHand(faction.id, hand) : hand
    )
    type Dragged = { cardId: number; from: number; to: number; x: number; y: number; up: boolean }
    let dragged: Dragged | undefined = $state()
    const order = $derived(
        dragged && dragged.to !== dragged.from
            ? moved(laidOut, dragged.cardId, dragged.to)
            : laidOut
    )
    // Each card's place is its place in the fan as drawn, the card out included, so a card staged
    // in place of another takes its own place rather than one beside it.
    const slots = $derived.by(() => {
        const held = order.map((cardId) => ({ cardId, out: cardId === heldOut, away: false }))
        const { played, joined, cards } = shownInPlay
        const ours = game.turnFactionId === faction?.id
        const gone = (joined ? cards : played === undefined ? [] : [played])
            .filter((cardId) => ours && !order.includes(cardId))
            // A card played before the hand was shown, as after a page load, has no place known:
            // it takes the middle of the fan, and keeps it while it is out.
            .map((cardId) => ({ cardId, home: homes.get(cardId) ?? Math.floor(held.length / 2) }))
            .toSorted((a, b) => a.home - b.home)
        for (const { cardId, home } of gone) {
            const out = cardId === played
            held.splice(Math.min(home, held.length), 0, { cardId, out, away: !out })
        }
        held.forEach(({ cardId }, index) => homes.set(cardId, index))
        return held
    })
    // Two cards played together lie fanned across each other, the one from further left leaning
    // left, wide enough that both show and the coin laid on them lies on both.
    const JOINED_LEAN = 13
    const joinedLean = $derived.by(() => {
        if (!shownInPlay.joined) return 0
        const at = (cardId: number | undefined) => slots.findIndex((slot) => slot.cardId === cardId)
        const partner = shownInPlay.cards.find((cardId) => cardId !== shownInPlay.played)
        return at(shownInPlay.played) < at(partner) ? -JOINED_LEAN : JOINED_LEAN
    })
    const joined = $derived(shownInPlay.joined !== undefined)
    const closed = $derived(Math.min(1, (FULL_HAND - 1) / Math.max(slots.length - 1, 1)))
    const arcOf = (offset: number) =>
        (offset * offset - ((slots.length - 1) / 2) ** 2) * DROP * closed ** 2
    // Cards in play that did not come from the hand, turned over or copied. They lie upright on
    // the card played from the hand, the cards under them splayed out to the left, SPLAY degrees
    // apart; with no card out of the hand, as when the Fool is activated on the board, they show
    // centred over the hand.
    const SPLAY = 12
    const lifted = $derived(slots.some((slot) => slot.out && slot.cardId !== heldOut))
    const extras = $derived(
        shownInPlay.cards.filter(
            (cardId) => !slots.some((slot) => slot.out && slot.cardId === cardId)
        )
    )
    // Where a coin of a card lies from the middle one grown over it does.
    const WHOLE_CARD = { width: 140, height: cardRules.tallLong }
    const cornerHome = (spot: Point) => ({
        at: { x: spot.x, y: spot.y + (0.5 - COIN_DOWN) * (WHOLE_CARD.height + 4) },
        size: coinRadius() / FULL_COIN
    })
    // The card on top of those in play, if it is wild and its suit is being chosen or used: its
    // coin is drawn by WildCoin.
    const wildCard = $derived.by(() => {
        if (session.suitOptions.length === 0 || joined || !lifted) return undefined
        const top = extras.at(-1) ?? shownInPlay.played
        if (top === undefined) return undefined
        const slots = coinSlots(top, session.coinPlaceInHand(top, false))
        const spot = coinSpots(WHOLE_CARD, slots.length)[slots.indexOf('any')]
        return spot && { cardId: top, home: cornerHome(spot) }
    })
    const splayOf = (under: number) => -SPLAY * under

    // A card of the hand dragged along it takes the place it is let go at, the others parting
    // for it as it goes; dragged up until its middle is above the hand's top, it is let go as a
    // tap on it, staging it where a tap would, or else going back to its place. A drag begun
    // while a staged card is out puts that card back in the hand, as a tap on another card would,
    // the card dragged staged in its place if let go above the hand. Not while a card in play has
    // used a power, nor in History View.
    const playsOnDrop = (cardId: number) =>
        !session.lookingAtOtherHand && acting && session.playableCards.has(cardId)
    let measured:
        { from: number; centres: number[]; scale: number; middle: number; top: number } | undefined
    // One for each card, kept, so the slot keeps it while the hand is laid out afresh as the card
    // is dragged; a new one would let go of the drag.
    const dragAttachments = new Map<number, (slot: HTMLElement) => void>()
    function dragAlong(cardId: number) {
        let attachment = dragAttachments.get(cardId)
        if (!attachment) {
            attachment = dragCard(cardId)
            dragAttachments.set(cardId, attachment)
        }
        return attachment
    }
    const dragCard = (cardId: number) => (slot: HTMLElement) =>
        handDrag({
            may: () =>
                !session.isViewingHistory &&
                (lifted ? acting && session.canTakeBackPlay : extras.length === 0),
            taken: () => handLook.shown !== undefined,
            start: () => {
                // The press is a drag now, and no hold.
                handLook.close()
                const fan = slot.parentElement!
                const placed = [...fan.children].filter(
                    (node): node is HTMLElement =>
                        node instanceof HTMLElement && node.classList.contains('slot')
                )
                const from = placed.indexOf(slot)
                const box = slot.getBoundingClientRect()
                measured = {
                    from,
                    // Where each place's middle is along the fan, as laid out, untouched by
                    // the cards sliding to their places.
                    centres: placed.map((node) => node.offsetLeft + node.offsetWidth / 2),
                    scale: slot.offsetWidth > 0 ? box.width / slot.offsetWidth : 1,
                    middle: box.top + box.height / 2,
                    top: fan.getBoundingClientRect().top
                }
                if (lifted) session.putDownPlay()
                dragged = { cardId, from, to: from, x: 0, y: 0, up: false }
            },
            move: (dx, dy) => {
                if (!measured) return
                const { from, centres, scale, middle, top } = measured
                const at = centres[from] + dx / scale
                const up = middle + dy < top
                let to = from
                if (!up && !lifted) {
                    for (const [index, centre] of centres.entries()) {
                        if (Math.abs(centre - at) < Math.abs(centres[to] - at)) to = index
                    }
                }
                dragged = { cardId, from, to, x: at - centres[to], y: dy / scale, up }
            },
            end: (cancelled) => {
                const done = dragged
                dragged = undefined
                measured = undefined
                if (cancelled || !done || !faction) return
                if (done.up) {
                    if (playsOnDrop(cardId)) session.tapHandCard(cardId)
                } else if (done.to !== done.from) {
                    session.arrangeHand(faction.id, moved(laidOut, cardId, done.to))
                }
            }
        })(slot)

    // Hand cards offered for a use while the card played from the hand covers some of them, as
    // where the board leaves it no room to rise clear: it slides along the strip, over the piles
    // if need be, the hand parts round its place as far as the strip leaves room, and the
    // offered cards are drawn over it for anything still covered.
    const handOffering = $derived(lifted && acting && session.offeredHand.size > 0)
    let covers = $state(false)
    let parted = $state({ left: 0, right: 0 })
    let drawOver = $state(false)

    // A card in play rises above the hand only as far as the board leaves room: it never covers
    // the board drawn above, and shrinks to the room between the board and the table's foot when
    // it cannot rise at all, over the hand.
    const GAP = 6
    const EDGE = 4
    let fit: HTMLDivElement | undefined = $state()
    let sizer: HTMLDivElement | undefined = $state()
    let room = $state({ bottom: 0, scale: 1 })
    // How the card played from the hand moves from its place to where it shows in play.
    let lift: { cardId?: number; x: number; y: number; scale: number } = $state({
        x: 0,
        y: 0,
        scale: 1
    })

    // What the board shows that a card in play must not cover: its cards, pyramids, marks and
    // facing picker, not the empty wasteland round them.
    const BOARD_CONTENT = ['.card-shadow', '.pyramid', '.space-mark-band', '.picker']
        .map((part) => `svg.board ${part}`)
        .join(', ')

    // The controls laid over the board, which a card in play must not cover either: the zoom
    // buttons, the view menu and the Star Wheel.
    function overBoard(): Element[] {
        const table = tableOf()
        const zoom = table?.querySelector('button[aria-label="Zoom in"]')?.parentElement
        // Beside the board, the prompt stands over the hand.
        const over =
            table?.querySelectorAll('.view-menu, .wheel, .beside-board > .turn-panel') ?? []
        return [...(zoom ? [zoom] : []), ...over]
    }
    // The table this hand lies along, which holds the board: no element outside it is looked at.
    const tableOf = () => fit?.closest('.ct-table') ?? undefined

    // What a card in play must stay below, on screen: the board's content and the controls over
    // it, and the foot of the area the board scrolls in, below which the board shows nothing.
    type Blockers = { boxes: DOMRect[]; clip: number }
    function blockers(): Blockers | undefined {
        const board = tableOf()?.querySelector('svg.board')
        if (!board) return undefined
        // Measured as shown, under the zoom the board is drawn at.
        const boxes = [...(tableOf()?.querySelectorAll(BOARD_CONTENT) ?? []), ...overBoard()]
            .map((part) => visualClientRect(part))
            .filter((box) => box.width > 0 && box.height > 0)
        let clip = Infinity
        for (let node = board.parentElement; node; node = node.parentElement) {
            const { overflowX, overflowY } = getComputedStyle(node)
            if ([overflowX, overflowY].some((value) => value !== 'visible')) {
                clip = visualClientRect(node).bottom
                break
            }
        }
        return { boxes, clip }
    }

    // The lowest the board, or a control over it, shows anything between `left` and `right` on
    // screen; the board's content no lower than the foot of the area it scrolls in.
    function footBetween(found: Blockers | undefined, left: number, right: number): number {
        if (!found) return -Infinity
        let foot = -Infinity
        for (const box of found.boxes) {
            if (box.right > left && box.left < right) {
                foot = Math.max(foot, Math.min(box.bottom, found.clip))
            }
        }
        return foot
    }

    // How high above the strip's foot a card `height` tall, centred `centre` across the strip,
    // may stand, and how far it must shrink, to stay clear of the board.
    function roomAbove(
        centre: number,
        width: number,
        height: number,
        found: Blockers | undefined = blockers()
    ) {
        const strip = fit!.getBoundingClientRect()
        const middle = strip.left + centre
        const foot = footBetween(found, middle - width / 2, middle + width / 2)
        const free = strip.bottom - Math.max(foot, 0) - GAP
        return {
            bottom: Math.max(0, Math.min(strip.height - GAP, free - height)),
            scale: height > 0 ? Math.min(1, free / height) : 1
        }
    }

    function placeExtras(spot: HTMLDivElement) {
        if (!fit) return
        const next = roomAbove(fit.clientWidth / 2, spot.offsetWidth, spot.offsetHeight)
        if (room.bottom !== next.bottom || room.scale !== next.scale) room = next
    }

    // The card played from the hand, blown up to the size of a card in play, straight above its
    // place unless that would take it past the strip's side.
    function placeLift(cardId: number, slot: HTMLElement) {
        if (!fit || !sizer) return
        const width = sizer.offsetWidth
        const height = sizer.offsetHeight
        const from = slot.offsetLeft + slot.offsetWidth / 2
        // How far the cards splayed under the top one reach past its sides.
        const lean = shownInPlay.joined ? JOINED_LEAN : SPLAY * extras.length
        const spread = height * Math.sin((lean * Math.PI) / 180)
        // How far below its foot the corners of two cards leaning across each other dip, and how tall
        // the two stand together.
        const turn = shownInPlay.joined ? (JOINED_LEAN * Math.PI) / 180 : 0
        const dip = (width / 2) * Math.sin(turn)
        const tall = height * Math.cos(turn) + 2 * dip
        const half = width / 2 + spread + EDGE
        const across = fit.clientWidth
        // Two cards played together stand midway between their places.
        const other = fit.querySelector<HTMLElement>('.fan .slot.away')
        const over = other ? (from + other.offsetLeft + other.offsetWidth / 2) / 2 : from
        let centre = across < 2 * half ? across / 2 : Math.min(Math.max(over, half), across - half)
        const found = blockers()
        let { bottom, scale } = roomAbove(centre, width + 2 * spread, tall, found)
        const offered = [...fit.querySelectorAll<HTMLElement>('.fan .slot[data-offered]')]
        const shownBottom = (y: number) => slot.offsetTop + slot.offsetHeight + y
        const yOf = (at: number) => fit!.clientHeight - at - (slot.offsetTop + slot.offsetHeight)
        // Whether the card in play, where it shows, lies over the cards of the fan offered,
        // decided as it would show unhelped, so moving it clear does not undo it.
        const shownHalf = (width * scale) / 2
        const strip = fit.getBoundingClientRect()
        const overlaps = offered.some((other) => {
            const face = (other.querySelector('.face') ?? other).getBoundingClientRect()
            const span = faceSpan(other)
            return (
                shownBottom(yOf(bottom)) > face.top - strip.top + 3 &&
                span.right > centre - shownHalf + 3 &&
                span.left < centre + shownHalf - 3
            )
        })
        if (!covers && overlaps) covers = true
        if (!handOffering && covers) covers = false
        let nextParted = { left: 0, right: 0 }
        let nextOver = false
        if (handOffering && covers) {
            const clear = clearOfOffered(from, shownHalf, slot, offered, (at) =>
                roomAbove(at, width + 2 * spread, tall, found)
            )
            centre = clear.centre
            nextParted = { left: clear.left, right: clear.right }
            // Any corner left under it, as a leaning card reaches past what was measured, shows.
            nextOver = true
            ;({ bottom, scale } = roomAbove(centre, width + 2 * spread, tall, found))
        }
        if (nextParted.left !== parted.left || nextParted.right !== parted.right) {
            parted = nextParted
        }
        if (nextOver !== drawOver) drawOver = nextOver
        const next = {
            cardId,
            x: centre - from,
            y: yOf(bottom + dip * scale),
            scale: (width / slot.offsetWidth) * scale
        }
        if (
            lift.cardId !== next.cardId ||
            lift.x !== next.x ||
            lift.y !== next.y ||
            lift.scale !== next.scale
        ) {
            lift = next
        }
    }

    // Where the card in play stands clear of the offered cards: slid along the strip, over the
    // piles if need be, and the hand parted round its place as far as the strip
    // leaves room, the cards right of it no further than the piles. Of every place along the
    // strip, the one leaving least of an offered card under it, then moving least, sliding
    // before parting, and not shrinking it to keep it off the board or the controls over it.
    // Offered cards are drawn over the card in play, for what is still covered.
    function clearOfOffered(
        from: number,
        half: number,
        slot: HTMLElement,
        offered: HTMLElement[],
        room: (centre: number) => { scale: number }
    ): { centre: number; left: number; right: number; over: boolean } {
        const across = fit!.clientWidth
        const placed = [...fit!.querySelectorAll<HTMLElement>('.fan .slot')]
        const at = placed.indexOf(slot)
        const leftOf = offered.filter((other) => placed.indexOf(other) < at)
        const rightOf = offered.filter((other) => placed.indexOf(other) > at)
        // The card in play's centre must be at least `need` (less the part left) and at most
        // `allow` (plus the part right) to clear them.
        const need = leftOf.length
            ? Math.max(...leftOf.map((other) => faceSpan(other).right)) + half + EDGE
            : -Infinity
        const allow = rightOf.length
            ? Math.min(...rightOf.map((other) => faceSpan(other).left)) - half - EDGE
            : Infinity
        const others = placed.filter((other) => other !== slot).map(faceSpan)
        const leftmost = Math.min(...others.map((span) => span.left))
        const rightmost = Math.max(...others.map((span) => span.right))
        const piles = fit!.querySelector<HTMLElement>('.piles')
        const stop = piles
            ? piles.getBoundingClientRect().left - fit!.getBoundingClientRect().left - EDGE
            : across - EDGE
        const leftRoom = Math.max(0, leftmost - EDGE)
        const rightRoom = Math.max(0, stop - rightmost)
        let best = { centre: from, left: 0, right: 0, over: false }
        let bestCost = Infinity
        const lowest = Math.min(half + EDGE, from)
        const highest = Math.max(across - half - EDGE, from)
        for (let centre = lowest; centre <= highest + 0.5; centre += 2) {
            const left = Math.min(leftRoom, Math.max(0, need - centre))
            const right = Math.min(rightRoom, Math.max(0, centre - allow))
            const covered = Math.max(0, need - left - centre) + Math.max(0, centre - allow - right)
            // Shrinking to stay below the board or its controls costs as much as covering.
            const shrunk = (1 - room(centre).scale) * slot.offsetHeight * 2
            const cost = (covered + shrunk) * 1000 + (left + right) * 1.5 + Math.abs(centre - from)
            if (cost < bestCost) {
                bestCost = cost
                best = { centre, left, right, over: covered > 1 }
            }
        }
        return best
    }

    // Where a card of the fan shows across the strip, as it leans and rises in its place: its
    // face's reach past its place, laid on the place, so the hand parting does not move it.
    function faceSpan(slot: HTMLElement): { left: number; right: number } {
        const face = slot.querySelector('.face') ?? slot
        const shown = face.getBoundingClientRect()
        const place = slot.getBoundingClientRect()
        return {
            left: slot.offsetLeft + shown.left - place.left,
            right: slot.offsetLeft + shown.right - place.left
        }
    }

    // Measures again whenever the strip, the board or the card resizes, and whenever what it
    // stands clear of may have moved: a new state shown, the board's look, or the hand offered.
    // The attachments take these as arguments, so each change places them afresh.
    const placing = $derived({
        state: session.turnState,
        layout: session.layout,
        view: session.view,
        offering: handOffering,
        // A card held out keeps its place in the hand, which may be rearranged under it.
        outAt: slots.findIndex((slot) => slot.out),
        settled: session.handMotion.settled
    })
    function remeasure(place: () => void, ...observed: (Element | null | undefined)[]) {
        const observer = new ResizeObserver(place)
        for (const node of [fit, tableOf()?.querySelector('svg.board'), ...observed]) {
            if (node) observer.observe(node)
        }
        // Only the arguments it is attached with place it again, not what it reads as it does.
        untrack(place)
        return () => observer.disconnect()
    }

    const extrasSpot = (_when: object) => (spot: HTMLDivElement) =>
        remeasure(() => placeExtras(spot), spot)

    const lifting = (cardId: number, _when: object) => (node: HTMLElement) => {
        const slot = node.parentElement!
        const stop = remeasure(() => placeLift(cardId, slot), slot)
        return () => {
            stop()
            untrack(() => {
                if (lift.cardId === cardId) lift = { x: 0, y: 0, scale: 1 }
            })
        }
    }

    // A tap on the strip away from its cards lets go, as a tap off the board does; a tap in the
    // discard pile's view is no tap off.
    function tapOff(event: MouseEvent) {
        if (event.target instanceof Element && event.target.closest('button, .discard-view')) {
            return
        }
        session.letGo()
    }
    // The cards about to be drawn hang off the pile fanned to the left, the pile's top card
    // furthest and over the rest, `from` places from the fan's middle. They rise from the pile and
    // go back to it.
    const LIFT_FAN = { apart: 16, turn: 9, lean: -4 }
    // No more than the deck holds: the rest of a draw comes once the discards are shuffled.
    const liftCount = $derived(Math.min(session.liftedCards, game.deck.remaining))
    const liftFan = $derived(
        Array.from({ length: liftCount }, (_, index) => (liftCount - 1) / 2 - index)
    )
    // While the discards are shuffled into a new deck, the piles show how far that has come.
    const piles = $derived(
        session.handMotion.piles ?? {
            deck: game.deck.remaining,
            discard: discard.length,
            whole: true
        }
    )
    // Whether the deck's place lies empty, its last cards drawn, lifted off it or being shuffled.
    const bare = $derived(!piles.whole || piles.deck <= (instant ? 0 : liftCount))
    const liftTurn = (from: number) => LIFT_FAN.lean + from * LIFT_FAN.turn
    const liftPose = (from: number, up: number) =>
        `translate(${from * LIFT_FAN.apart * up}%, ` +
        `calc(var(--ct-deck-lift) * ${up})) ` +
        `rotate(${liftTurn(from) * up}deg)`
    function rise(_card: Element, from: number) {
        if (instant || prefersReducedMotion.current) return { duration: 0 }
        // Put back, a card is no longer chosen, so its amber edge goes as it leaves.
        if (session.liftedCards === 0) {
            return {
                duration: 140,
                easing: cubicOut,
                css: (up: number) => `transform: ${liftPose(from, up)}; --ring-color: transparent`
            }
        }
        return {
            duration: 220,
            easing: backOut,
            css: (up: number) => `transform: ${liftPose(from, up)}`
        }
    }
    // Whether a tap on the discard pile does something in the turn, rather than look through it.
    const pileOffers = $derived(offering || taking || session.discardLabel !== undefined)
    const pileLabel = $derived(
        session.discardLabel ??
            (pileOffers
                ? 'Choose a card from the discard pile'
                : `Look through the discard pile, ${discard.length} cards`)
    )
    function tapPile() {
        if (session.discardLabel === undefined) takeOpen = !takeOpen && taking
        else session.discardChosen()
    }
    // A back's frame laps it only enough to leave nothing showing between them (CardRing).
    const BACK_COVER = 0.002
    const deckLabel = $derived.by(() => {
        switch (session.deckAction) {
            case 'draw':
                return session.liftedCards > 0 ? 'Draw it' : `Draw ${session.drawRoom}`
            case 'turnOver':
                return 'Turn over the top card'
            case 'lay':
                return 'Lay the top card'
            default:
                return undefined
        }
    })
</script>

<div
    class="fit"
    class:instant
    style:--ct-place-long={cardRules.tallLong + 4}
    role="presentation"
    onclick={tapOff}
    bind:this={fit}
    {@attach noTextSelection}
    {@attach session.handMotion.attach}
>
    <div
        class="in-play"
        aria-label="Cards in play"
        style:bottom="{room.bottom}px"
        style:scale={room.scale}
        {@attach extrasSpot(placing)}
    >
        <div class="sizer" bind:this={sizer}></div>
        {#each lifted ? [] : extras as cardId (cardId)}
            <div class="played" {@attach session.handMotion.card(cardId, 'played')}>
                <HandCard
                    {cardId}
                    plain={session.plainFaces}
                    pipNames={session.pipNames}
                    indices={session.cornerNumbers}
                    place={session.coinPlaceInHand(cardId, true)}
                    choosable={offeredInPlay(cardId)}
                    offered={offeredInPlay(cardId)}
                    onclick={() => session.tapDiscard(cardId)}
                />
            </div>
        {/each}
    </div>
    {@render tray?.()}
    <div class="strip">
        {#if faction}
            <div
                class="hand"
                aria-label={session.watching
                    ? `${session.factionLabel(faction.id)}, ${hand.length} cards in hand`
                    : 'Your hand'}
            >
                {#if session.myFactions.length > 1}
                    <!-- A tab for each of the viewer's colours, all theirs, so named by colour alone:
                         the other's hand only to look at, marked with an eye. -->
                    <div class="owners" role="tablist" aria-label="Your hands">
                        {#each session.myFactions as mine (mine.id)}
                            {@const shown = mine.id === faction.id}
                            {@const inPlay = mine.id === session.handOfTurn?.id}
                            <button
                                type="button"
                                role="tab"
                                class="owner"
                                class:shown
                                aria-selected={shown}
                                style:--swatch={session.swatchOf(mine.color)}
                                aria-label={shown && !inPlay
                                    ? `${session.factionLabel(mine.id)}, only to look at`
                                    : session.factionLabel(mine.id)}
                                onclick={() => session.showHand(mine.id)}
                                >{mine.color}{#if shown && !inPlay}<svg
                                        class="looking"
                                        viewBox="0 0 16 16"
                                        width="14"
                                        height="14"
                                        aria-hidden="true"
                                        ><path
                                            d="M1.5 8 C4 3.5 12 3.5 14.5 8 C12 12.5 4 12.5 1.5 8 Z"
                                            fill="none"
                                            stroke="currentColor"
                                            stroke-width="1.4"
                                        ></path><circle cx="8" cy="8" r="2.2" fill="currentColor"
                                        ></circle></svg
                                    >{/if}</button
                            >
                        {/each}
                    </div>
                {/if}
                <div
                    class="cards fan"
                    class:holding-out={heldOut !== undefined}
                    style:--gaps={Math.max(slots.length - 1, 1)}
                    role="presentation"
                    {...handLook.handlers}
                    {@attach handLook.panel}
                >
                    {#each slots as { cardId, out, away }, index (cardId)}
                        {@const offset = index - (slots.length - 1) / 2}
                        {@const spread =
                            out || slots.findIndex((slot) => slot.out) < 0
                                ? 0
                                : index < slots.findIndex((slot) => slot.out)
                                  ? -parted.left
                                  : parted.right}
                        <div
                            class="slot"
                            class:out
                            class:away
                            class:parted={spread !== 0}
                            class:over={drawOver && session.offeredHand.has(cardId)}
                            class:dragged={dragged?.cardId === cardId}
                            data-card={out || isHiddenCard(cardId) ? undefined : cardId}
                            data-offered={!out && session.offeredHand.has(cardId) ? '' : undefined}
                            style:translate={spread === 0 ? undefined : `${spread}px 0`}
                            style:--tilt="{out
                                ? joinedLean || splayOf(extras.length)
                                : offset * LEAN * closed}deg"
                            style:--drop="{out ? 0 : arcOf(offset)}px"
                            animate:flip={{
                                duration:
                                    prefersReducedMotion.current ||
                                    instant ||
                                    !dragged ||
                                    dragged.cardId === cardId
                                        ? 0
                                        : 220
                            }}
                            {@attach out || away || session.watching
                                ? undefined
                                : dragAlong(cardId)}
                        >
                            {#if !away}
                                <div
                                    class="lift"
                                    class:held={dragged?.cardId === cardId}
                                    style:transform={lift.cardId === cardId
                                        ? `translate(${lift.x}px, ${lift.y}px) scale(${lift.scale})`
                                        : dragged?.cardId === cardId
                                          ? `translate(${dragged.x}px, ${dragged.y}px)`
                                          : undefined}
                                    {@attach out ? lifting(cardId, placing) : undefined}
                                    {@attach session.handMotion.card(cardId, 'fan')}
                                >
                                    <HandCard
                                        {cardId}
                                        plain={session.plainFaces}
                                        pipNames={session.pipNames}
                                        indices={session.cornerNumbers}
                                        place={session.coinPlaceInHand(cardId, false)}
                                        choosable={out
                                            ? offeredInPlay(cardId)
                                            : acting && session.playableCards.has(cardId)}
                                        chosen={out
                                            ? acting && cardId === heldOut && session.layingHeldOut
                                            : (acting &&
                                                  (session.picks.includes(cardId) ||
                                                      session.liftedBid === cardId ||
                                                      session.pickedCard === cardId)) ||
                                              (dragged?.cardId === cardId &&
                                                  dragged.up &&
                                                  playsOnDrop(cardId))}
                                        offered={out
                                            ? offeredInPlay(cardId)
                                            : acting && session.offeredHand.has(cardId)}
                                        dimmed={session.lookingAtOtherHand ||
                                            (!out &&
                                                acting &&
                                                session.offeredHand.size > 0 &&
                                                !session.offeredHand.has(cardId))}
                                        liftable={!dragged &&
                                            !isHiddenCard(cardId) &&
                                            (session.cardsInPlay.length === 0 ||
                                                session.offeredHand.has(cardId))}
                                        lifted={!out && acting && session.liftedBid === cardId}
                                        letter={out || !acting
                                            ? undefined
                                            : session.cardLetter(cardId)}
                                        coinless={out && (joined || wildCard?.cardId === cardId)}
                                        onclick={() => {
                                            if (session.lookingAtOtherHand) return
                                            if (out) session.tapDiscard(cardId)
                                            else session.tapHandCard(cardId)
                                        }}
                                    />
                                    {#if out}
                                        {#each extras as above, index (above)}
                                            <div
                                                class="above"
                                                style:--tilt="{-joinedLean ||
                                                    splayOf(extras.length - 1 - index)}deg"
                                                {@attach session.handMotion.card(above, 'above')}
                                            >
                                                <HandCard
                                                    cardId={above}
                                                    plain={session.plainFaces}
                                                    pipNames={session.pipNames}
                                                    indices={session.cornerNumbers}
                                                    place={session.coinPlaceInHand(above, true)}
                                                    choosable={offeredInPlay(above)}
                                                    offered={offeredInPlay(above)}
                                                    coinless={joined || wildCard?.cardId === above}
                                                    onclick={() => session.tapDiscard(above)}
                                                />
                                            </div>
                                        {/each}
                                        {#if wildCard}
                                            <WildCoin home={wildCard.home} />
                                        {/if}
                                        {#if shownInPlay.joined}
                                            <JoinedCoins
                                                kind={shownInPlay.joined}
                                                cards={[
                                                    {
                                                        cardId,
                                                        lean: joinedLean,
                                                        place: session.coinPlaceInHand(
                                                            cardId,
                                                            false
                                                        )
                                                    },
                                                    ...extras.map((above) => ({
                                                        cardId: above,
                                                        lean: -joinedLean,
                                                        place: 'hand' as const
                                                    }))
                                                ]}
                                            />
                                        {/if}
                                    {/if}
                                </div>
                            {/if}
                        </div>
                    {/each}
                </div>
            </div>
        {/if}
        {#if pool && pool.cards.length > 0}
            <div class="pool" aria-label={pool.label}>
                <span class="owner">{pool.label}</span>
                <div class="cards">
                    {#each pool.cards as cardId (cardId)}
                        <HandCard
                            {cardId}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            choosable={session.canTakePool}
                            chosen={session.picks.includes(cardId)}
                            onclick={() => session.tapPoolCard(cardId)}
                        />
                    {/each}
                </div>
            </div>
        {/if}
        <div class="piles">
            <div class="pile">
                <div class="empty-pile under" class:bare></div>
                <!-- Every draw is a tap here: a draw shows hidden cards and cannot be undone. -->
                <button
                    type="button"
                    class="back"
                    class:live={deckLabel !== undefined}
                    class:gone={bare}
                    class:chosen={session.liftedCards > 0 && liftCount === 0}
                    style:background={backs === 'tarot' ? tarotBackground() : undefined}
                    aria-disabled={deckLabel === undefined}
                    aria-label={deckLabel ?? `Deck, ${game.deck.remaining} cards`}
                    onclick={() => session.tapDeck()}
                    {@attach session.cardFlights.drawPile}
                    >{#if backs !== 'tarot'}<BackPicture
                            look={backs}
                        />{/if}{#if deckLabel !== undefined && !session.handMotion.piles}<CardRing
                            cover={BACK_COVER}
                        />{/if}</button
                >
                <!-- The cards about to be drawn, lifted off the pile until they fly from there. -->
                {#each liftFan as from, index (index)}
                    <div
                        class="lifted-back"
                        style:transform={liftPose(from, 1)}
                        style:--turn="{liftTurn(from)}deg"
                        style:background={backs === 'tarot' ? tarotBackground() : undefined}
                        aria-hidden="true"
                        transition:rise={from}
                        {@attach session.cardFlights.lifted(index)}
                    >
                        {#if backs !== 'tarot'}<BackPicture look={backs} />{/if}
                        <CardRing cover={BACK_COVER} />
                    </div>
                {/each}
                <span class="count"><PileCount count={piles.deck} /></span>
            </div>
            <div class="pile discard-pile" class:offering={pileOffers}>
                <div class="empty-pile" {@attach session.cardFlights.discardPile}></div>
                {#each pileTop as cardId (cardId)}
                    <div class="top" {@attach session.handMotion.card(cardId, 'pile')}>
                        <HandCard
                            {cardId}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                        />
                    </div>
                {/each}
                <!-- Over the pile's cards, which hold buttons of their own: a tap looks through it. -->
                <button
                    type="button"
                    id={discardOpener}
                    class="open-pile"
                    disabled={viewed.length === 0 && session.discardLabel === undefined}
                    aria-expanded={taking ? takeOpen : undefined}
                    onclick={tapPile}
                    aria-label={pileLabel}
                    >{#if pileOffers}<CardRing />{/if}</button
                >
                <span class="count"><PileCount count={piles.discard} /></span>
            </div>
            {#if takeOpen && recalling}{@render recall()}{:else if takeOpen}{@render takeBack()}{/if}
        </div>
    </div>
    {#if viewed.length > 0 && !taking && session.discardLabel === undefined}
        <Popover
            bind:isOpen={viewOpen}
            triggeredBy="#{discardOpener}"
            trigger="click"
            triggerDelay={0}
            placement="top-end"
            offset={10}
            arrow={false}
            class="discard-view"
            classes={{ content: 'p-0' }}
        >
            <div class="view-title">Discard pile · {viewed.length}{@render pileOrder()}</div>
            {@render pileCards()}
        </Popover>
    {/if}
</div>

{#if closeLook.shown}<CardCloseUp at={closeLook.shown} onclose={closeLook.close} />{/if}
{#if handLook.shown}<CardCloseUp at={handLook.shown} onclose={handLook.close} />{/if}

{#snippet newest()}<span class="newest">Newest</span>{/snippet}
{#snippet top()}<span class="newest">Top of the pile</span>{/snippet}
{#snippet oldest()}<span class="oldest">Oldest</span>{/snippet}

{#snippet pileOrder()}
    <span class="pile-order" role="group" aria-label="Order of the discard pile">
        <button
            type="button"
            aria-pressed={!session.discardsInOrder}
            onclick={() => orderPile(false)}>By suit</button
        >
        <button type="button" aria-pressed={session.discardsInOrder} onclick={() => orderPile(true)}
            >Newest first</button
        >
    </span>
{/snippet}

<!-- The discard pile, to look through or to choose from. In its own order, a line along the top says
     which way each row goes, and one beside the rows that they go down from there to the oldest,
     however far they are scrolled: a card covers half of the one before, coins showing, so the
     newest lies under the rest. -->
{#snippet pileCards()}
    <div
        class="pile-cards"
        class:in-order={orderedRows.length > 0}
        role="presentation"
        {...closeLook.handlers}
        {@attach closeLook.panel}
    >
        {#if orderedRows.length > 1}
            <div class="run-across"><RunRail start={newest} /></div>
            {@render orderedCards()}
            <div class="run-beside"><RunRail down /></div>
            <div class="run-end">{@render oldest()}</div>
        {:else if orderedRows.length === 1}
            {#if orderedRows[0].length > 1}
                <div class="run-across"><RunRail start={newest} end={oldest} /></div>
            {/if}
            {@render orderedCards()}
        {:else}
            {@render suitCards()}
        {/if}
    </div>
{/snippet}

{#snippet orderedCards()}
    <div class="view-groups" onscroll={closeLook.close}>
        <section class="view-group" aria-label="Discarded, newest first">
            {@render pileRows(orderedRows)}
        </section>
    </div>
{/snippet}

{#snippet suitCards()}
    <div class="view-groups" onscroll={closeLook.close}>
        {#each discardGroups as group (group.key)}
            <section class="view-group" aria-label="{group.label} discarded">
                <h3 class="group-label">
                    <svg viewBox="-13 -13 27 27" width="16" height="16" aria-hidden="true">
                        <PowerCoin kind={group.power} />
                    </svg>
                    {group.label}<span class="group-count">{group.cards.length}</span>
                </h3>
                {@render pileRows(evenRows(group.cards, perRow))}
            </section>
        {/each}
    </div>
{/snippet}

{#snippet pileRows(rows: readonly (readonly number[])[])}
    {#each rows as row, index (index)}
        <div class="view-row">
            {#each row as cardId (cardId)}
                <div class="view-card" data-card={cardId}>
                    <HandCard
                        {cardId}
                        plain={session.plainFaces}
                        pipNames={session.pipNames}
                        indices={session.cornerNumbers}
                        lifted={closeLook.shown?.cardId === cardId}
                        choosable={choosableInView(cardId)}
                        chosen={recalling && session.picks.includes(cardId)}
                        offered={offering && session.offeredDiscards.has(cardId)}
                        letter={offering ? session.cardLetter(cardId, true) : undefined}
                        onclick={() =>
                            recalling ? session.tapDiscard(cardId) : chooseFromView(cardId)}
                    />
                </div>
            {/each}
        </div>
    {/each}
{/snippet}

<!-- The discards to choose from, wherever in the pile they lie, any as many as may be taken. -->
{#snippet recall()}
    <div class="take-back" role="group" aria-label="Cards to take back">
        <div class="view-title">
            {TAKE_BACK.title(session.recallLimit)}{@render pileOrder()}
        </div>
        {@render pileCards()}
        <button
            type="button"
            class="take"
            disabled={session.picks.length === 0}
            onclick={() => session.recall()}
            >Take {session.picks.length} {session.picks.length === 1 ? 'card' : 'cards'}</button
        >
    </div>
{/snippet}

<!-- The top cards of the discard pile, the top one on the left: a tap on one chooses it and those
     over it, and the button takes them. None can be passed over, so one frame runs from the top card
     round all those chosen. -->
{#snippet takeBack()}
    <div class="take-back" role="group" aria-label="Cards to take back">
        <div class="view-title">{TAKE_BACK.title(takeBacks.length)}</div>
        <div class="take-run" role="presentation" {...closeLook.handlers} {@attach closeLook.panel}>
            {#if takeBacks.length > 1}<RunRail start={top} />{/if}
            <div class="take-row" style:--taken={takeCount}>
                <span class="taken" aria-hidden="true"></span>
                {#each takeBacks as { cardId }, index (cardId)}
                    <div class="take-card" class:in={index < takeCount} data-card={cardId}>
                        <HandCard
                            {cardId}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            liftable={false}
                            choosable
                            dimmed={index >= takeCount}
                            onclick={() => (takeCount = index + 1)}
                        />
                    </div>
                {/each}
            </div>
        </div>
        <button type="button" class="take" onclick={() => takeBacks[takeCount - 1]?.take()}
            >Take {takeCount} {takeCount === 1 ? 'card' : 'cards'}</button
        >
    </div>
{/snippet}

<style>
    .fit {
        /* Its tray lies behind its cards, and over the table. */
        isolation: isolate;
        container-type: inline-size;
        position: relative;
        /* Nothing in the hand is text to select: a press there is a tap or a drag. */
        user-select: none;
        -webkit-user-select: none;
    }

    .strip {
        /* Six cards fanned, half of each but the last covered, beside two piles a little smaller. */
        --ct-card-width: min(96px, calc((100cqi - 50px) / 5.8));
        --ct-pile-width: calc(var(--ct-card-width) * 0.78);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 6px;
        /* Below, room for the outer cards' lean. */
        padding: 10px 8px 9px;
    }

    .hand,
    .pool {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
    }

    .cards {
        display: flex;
        align-items: flex-end;
        gap: 5px;
        min-height: calc(var(--ct-card-width) * var(--ct-place-long, 244) / 144);
    }

    /* Each card covers the right half of the one before, leaning out from a point below. The
       fan keeps the width of a full hand, so the piles beside it stay put as cards come and go;
       a larger hand spreads into what room the strip has beside them, and then closes up. */
    .fan {
        --step: min(
            calc(var(--ct-card-width) * 0.52),
            calc((100cqi - 50px - var(--ct-card-width) * 3) / var(--gaps))
        );
        justify-content: center;
        gap: 0;
        /* Room for the outer cards' lean. */
        padding: 0 calc(var(--ct-card-width) * 0.22);
        min-width: calc(var(--ct-card-width) * (1 + 5 * 0.52 + 2 * 0.22));
        box-sizing: border-box;
    }

    .fan .slot + .slot {
        margin-left: calc(var(--step) - var(--ct-card-width));
    }

    /* The card played rises from its place, over the hand and the cards beside it; taps pass to
       the board under it. */
    .slot.out {
        position: relative;
        z-index: 20;
        pointer-events: none;
    }

    /* A card in play offered for a use takes taps, and is outlined but not raised: it is out
       already. */
    .out :global(.choosable .hit),
    .played :global(.choosable .hit) {
        pointer-events: auto;
    }

    .out :global(.offered .face),
    .out :global(.chosen .face),
    .played :global(.offered .face) {
        transform: translateY(var(--drop, 0px)) rotate(var(--tilt, 0deg));
    }

    /* A slot is translated only while the hand parts: any translate makes it a stacking
       context, which keeps its lifted face under the next card, and draws its tilted card
       blurred. Only a parted slot rises with its lifted face: raised where it sits, it would hold
       its tap area under those of the cards beside it, which would take its clicks. */
    .fan .slot {
        transition: translate 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
        /* A press on a card may drag it, which the browser must not take to scroll, zoom or
           select. */
        touch-action: none;
        user-select: none;
        -webkit-touch-callout: none;
    }

    /* The card dragged, over the rest, following the pointer as it goes. */
    .fan .slot.dragged {
        position: relative;
        z-index: 26;
    }

    .lift.held {
        transition: opacity 0.25s ease;
    }

    .fan .slot.parted:not(.out, .over):has(:global(.liftable.lifted)) {
        z-index: 5;
    }

    @media (hover: hover) {
        .fan .slot.parted:not(.out, .over):has(:global(.liftable .hit:hover)) {
            z-index: 5;
        }

        .fan .slot.parted:not(.out, .over):has(:global(.offered.liftable .hit:hover)) {
            z-index: 21;
        }

        /* A card of the hand looked at while another is held out comes over it to be read. */
        .fan.holding-out :global(.liftable:has(.hit:hover) .face) {
            z-index: 21;
        }
    }

    /* Offered cards drawn over the card in play. */
    .slot.over {
        position: relative;
        z-index: 25;
    }

    /* While a change is shown or put on screen, nothing here eases by its own transition: the
       change's motion moves it (animators/handMotion), or nothing should, as on a silent swap. A
       drag let go, or a card in play moved clear of the cards offered, still eases. */
    .instant .fan .slot,
    .instant .lift,
    .instant :global(.face) {
        transition: none;
    }

    .lift {
        position: relative;
        transform-origin: 50% 100%;
        transition:
            transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1),
            opacity 0.25s ease;
    }

    .out .lift {
        --ct-shadow-fall: 8px;
        --ct-shadow-shade: 14px -1px rgb(0 0 0 / 0.55);
    }

    .above {
        position: absolute;
        inset: 0;
    }

    /* The place in the fan of the second of two cards played together. */
    .slot.away {
        width: var(--ct-card-width);
        pointer-events: none;
    }

    /* A card in play, blown up over the hand; taps pass to the board under it. */
    .in-play {
        --ct-card-width: min(170px, calc(min(96px, calc((100cqi - 50px) / 5.8)) * 1.75));
        position: absolute;
        left: 50%;
        z-index: 20;
        display: flex;
        gap: 10px;
        transform: translateX(-50%);
        transform-origin: 50% 100%;
        pointer-events: none;
    }

    .played {
        --ct-shadow-fall: 8px;
        --ct-shadow-shade: 14px -1px rgb(0 0 0 / 0.55);
    }

    /* The size of a card in play, for the card played from the hand to grow to. */
    /* Stands up from the hand's foot: hanging below it, it would let the table scroll. */
    .sizer {
        position: absolute;
        bottom: 0;
        width: var(--ct-card-width);
        aspect-ratio: 144 / var(--ct-place-long, 244);
        visibility: hidden;
    }

    .owner {
        font-size: 11px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ct-table-ink-quiet);
    }

    /* Over a card lifted to be seen whole, so the viewer can always go back to the other hand. */
    .owners {
        position: relative;
        z-index: 30;
        display: flex;
        gap: 4px;
        justify-content: center;
    }
    .owners .owner {
        padding: 2px 8px;
        border: 1px solid transparent;
        border-radius: 6px;
        opacity: 0.7;
    }
    .owners .owner.shown {
        border-color: rgb(255 255 255 / 0.25);
        background: rgb(255 255 255 / 0.07);
        color: var(--ct-table-ink, white);
        opacity: 1;
    }
    @media (hover: hover) {
        .owners .owner:not(.shown):hover {
            opacity: 1;
        }
    }
    .looking {
        flex-shrink: 0;
        margin-left: 6px;
    }
    .owners .owner {
        display: inline-flex;
        align-items: center;
        flex-shrink: 0;
        white-space: nowrap;
    }

    .owner::before {
        content: '';
        display: inline-block;
        width: 8px;
        height: 8px;
        margin-right: 5px;
        border-radius: 2px;
        background: var(--swatch, transparent);
        vertical-align: 0;
    }

    /* The rule sits nearer the deck than the piles are to each other, leaving the hand
       the room. */
    .piles {
        --ct-deck-lift: -24%;
        position: relative;
        align-self: center;
        display: flex;
        gap: 10px;
        padding-left: 6px;
        border-left: 1px solid var(--ct-panel-rule);
    }

    .pile {
        --ct-card-width: var(--ct-pile-width);
        /* The card within its place, as HandCard draws the discards: 2 in from each side of 144. */
        --ct-pile-inset: calc(var(--ct-card-width) * 2 / 144);
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        width: var(--ct-card-width);
    }

    .top {
        position: absolute;
        top: 0;
        left: 0;
    }

    .count {
        position: absolute;
        right: -6px;
        top: -6px;
        /* Over the pile's tap area and its outline. */
        z-index: 8;
        pointer-events: none;
    }

    /* Over the cards drawn too, as they hang waiting to fly (CardFlights, z-index 60). */
    .instant .back ~ .count {
        z-index: 61;
    }

    .back,
    .empty-pile,
    .lifted-back,
    .open-pile {
        box-sizing: border-box;
        width: calc(var(--ct-card-width) * 140 / 144);
        aspect-ratio: 140 / calc(var(--ct-place-long, 244) - 4);
        /* The card's own corners (CardDrawing: 6% of its width). */
        border-radius: 6% / calc(840% / (var(--ct-place-long, 244) - 4));
    }

    .back,
    .empty-pile {
        margin: var(--ct-pile-inset);
    }

    .lifted-back,
    .open-pile {
        position: absolute;
        top: var(--ct-pile-inset);
        left: var(--ct-pile-inset);
    }

    /* The deck's roses-and-lilies back; the count sits on its corner. */
    .back {
        position: relative;
        padding: 0;
        transition: box-shadow 0.15s ease;
        background-position: center;
        background-size: cover;
        border: none;
        box-shadow: 0 3px 6px rgb(0 0 0 / 0.45);
    }

    .lifted-back {
        z-index: 8;
        background-position: center;
        background-size: cover;
        transform-origin: 50% 100%;
        pointer-events: none;
        --ring-color: var(--ct-target);
        --ring-width: 3px;
        /* Straight down the screen, however the card is turned. */
        box-shadow: calc(sin(var(--turn)) * 9px) calc(cos(var(--turn)) * 9px) 14px -1px
            rgb(0 0 0 / 0.55);
    }

    /* Clear of the zoom buttons just above it. */
    @media (max-width: 639px) {
        .piles {
            --ct-deck-lift: -13%;
        }
    }

    /* Drawn: each is a flying card by now (CardFlights). */
    .instant .lifted-back {
        visibility: hidden;
    }

    .empty-pile {
        border: 1.5px dashed rgb(214 181 104 / 0.55);
    }

    /* The deck's place, seen while no card lies there. */
    .under {
        position: absolute;
        top: 0;
        left: 0;
        visibility: hidden;
    }

    .under.bare {
        visibility: visible;
    }

    /* Its cards are out; a tap on it still draws. */
    .back.gone {
        background: none !important;
        box-shadow: none;
    }

    /* None to lift for the draw chosen. */
    .back.chosen {
        --ring-color: var(--ct-target);
    }

    .back.gone > :global(.back-picture) {
        visibility: hidden;
    }

    .discard-pile {
        isolation: isolate;
    }

    .open-pile {
        z-index: 7;
        padding: 0;
        border: none;
        background: none;
        cursor: pointer;
    }

    .open-pile:disabled {
        cursor: default;
    }

    .open-pile:focus-visible {
        outline: 2px solid white;
    }

    @media (hover: hover) {
        .open-pile:not(:disabled):hover {
            box-shadow: 0 0 0 2px var(--ct-gold);
        }
    }

    /* Holding cards a power may take: marked as an offered card is. */
    .offering .open-pile {
        box-shadow: 0 0 14px 2px rgb(94 240 255 / 0.4);
    }

    /* Its own width wherever it is first placed: shrunk to the room beside the pile before
       it moves left, it would wrap tall, then grow back over the next frames as it moved. */
    .fit :global(.discard-view) {
        width: max-content;
        background: var(--ct-panel) !important;
        border: none !important;
        border-radius: 10px !important;
        box-shadow:
            inset 0 0 0 1px var(--ct-panel-edge),
            0 8px 22px rgb(0 0 0 / 0.45) !important;
        color: var(--ct-ink);
    }

    .view-title {
        display: flex;
        text-wrap: balance;
        align-items: baseline;
        gap: 8px;
        padding: 9px 12px 0;
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ct-ink-quiet);
    }

    .pile-order {
        display: inline-flex;
        flex: none;
        margin-left: auto;
        padding: 2px;
        border-radius: 7px;
        background: rgb(0 0 0 / 0.28);
    }
    .pile-order button {
        padding: 4px 9px;
        border-radius: 5px;
        font-size: 12px;
        letter-spacing: 0.02em;
        text-transform: none;
        color: var(--ct-ink-quiet);
    }
    .pile-order button[aria-pressed='true'] {
        background: rgb(239 230 208 / 0.16);
        color: var(--ct-ink);
    }

    /* A group to each suit, side by side while they fit, a long one in rows of thirteen at
       most (ten on a phone); the groups scroll when the pile is deep. A card under the pointer
       comes to the front where it lies: rising, it would be cut off by the view's edge. */
    .view-groups {
        --ct-card-width: 66px;
        --ct-lift-rise: 0%;
        --ct-lift-scale: 1.04;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 10px 18px;
        /* What stands beside the cards, and over and under them, in the pile's own order. */
        --view-beside: 0px;
        --view-ends: 0px;
        max-width: min(
            calc(100vw - 32px - var(--view-beside)),
            calc(var(--ct-card-width) * (1 + 12 * 0.52) + 24px)
        );
        max-height: calc(min(56dvh, 480px) - var(--view-ends));
        overflow-y: auto;
        padding: 8px 12px 12px;
        box-sizing: border-box;
    }

    /* Above the piles, over the board and the card in play. */
    .take-back {
        position: absolute;
        z-index: 30;
        right: 0;
        bottom: calc(100% + 14px);
        width: max-content;
        border-radius: 10px;
        background: var(--ct-panel);
        box-shadow:
            inset 0 0 0 1px var(--ct-panel-edge),
            0 8px 22px rgb(0 0 0 / 0.45);
        color: var(--ct-ink);
    }
    /* Its title and button stand over and under the cards, between the hand and the table's top. */
    .take-back .view-groups {
        max-height: calc(min(calc(100dvh - 370px), 480px) - var(--view-ends));
    }
    .take-run {
        width: fit-content;
        margin: 0 auto;
        padding: 9px 14px 14px;
    }
    .take-row {
        --ct-card-width: 96px;
        --take-gap: 10px;
        position: relative;
        display: flex;
        gap: var(--take-gap);
        margin-top: 10px;
    }
    /* Round the cards to be taken, as one: from the top card to the last tapped. */
    .taken {
        position: absolute;
        inset: -5px auto -5px -5px;
        width: calc(
            var(--taken) * var(--ct-card-width) + (var(--taken) - 1) * var(--take-gap) + 10px
        );
        border-radius: 9px;
        background: rgb(255 179 71 / 0.22);
        box-shadow: inset 0 0 0 2.5px var(--ct-target);
        transition: width 0.18s ease;
    }
    .take-card.in :global(.face) {
        --ring-width: 0px;
    }
    @media (prefers-reduced-motion: reduce) {
        .taken {
            transition: none;
        }
    }
    /* Level with those left: its edge alone marks a card chosen. */
    .take-back :global(.chosen .face) {
        transform: none;
    }
    .take {
        display: block;
        margin: 0 auto 12px;
        padding: 4px 16px;
        border: 1px solid rgb(214 181 104 / 0.8);
        border-radius: 8px;
        font-size: 16px;
        font-weight: 600;
        color: var(--ct-ink);
    }
    @media (max-width: 639px) {
        /* Inside the screen from the piles' edge, its title over two lines if it must be. */
        .take-back {
            max-width: calc(100vw - 32px);
        }
        /* Nine to a row, with the line down beside them. */
        .in-order .view-groups {
            --ct-card-width: min(56px, calc((100vw - 91px) / 5.16));
        }
        .take-row {
            --ct-card-width: min(84px, calc((100vw - 72px) / 3));
        }
        .take-back .view-groups {
            max-height: calc(40dvh - var(--view-ends));
        }
    }
    /* Beside the board there is little height over the piles: the button stands by the cards. */
    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .take-back {
            display: flex;
            align-items: center;
            padding: 8px;
            gap: 8px;
        }
        .take-back .view-title {
            display: none;
        }
        /* The suits in one row, run along with a finger. */
        .take-back .view-groups {
            --ct-card-width: 44px;
            flex-wrap: nowrap;
            max-width: 62vw;
            max-height: 108px;
            padding: 0;
        }
        .take-back .view-group {
            flex-shrink: 0;
        }
        .take-back .view-card + .view-card {
            margin-left: calc(var(--ct-card-width) * -0.3);
        }
        .take-run {
            padding: 2px 6px 6px;
        }
        .take-row {
            --ct-card-width: 54px;
            --take-gap: 8px;
            margin-top: 7px;
        }
        .take {
            width: min-content;
            margin: 0;
            padding: 4px 10px;
            line-height: 1.2;
        }
    }
    /* On the narrowest, clear of the view menu's button in the board's corner. */
    @media (max-width: 700px) and (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .take-row {
            --ct-card-width: 48px;
        }
    }
    .take:disabled {
        opacity: 0.45;
    }
    @media (hover: hover) {
        .take:hover:not(:disabled) {
            background: rgb(239 230 208 / 0.1);
        }
    }

    .group-label {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0 0 5px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ct-ink);
    }

    .group-count {
        font-weight: 400;
        color: var(--ct-ink-quiet);
    }

    /* The line along the top is as long as the rows; the one down beside them starts where they
       end, and comes to the oldest, centred under it: there is room right of it for half the
       word. */
    .in-order {
        --beside: 41px;
        display: grid;
        grid-template-columns: minmax(0, max-content) var(--beside);
    }
    .run-across {
        padding: 9px 6px 0 12px;
    }
    .in-order .view-groups {
        --view-beside: var(--beside);
        --view-ends: 40px;
        grid-column: 1;
        padding: 2px 6px 4px 12px;
    }
    .run-beside {
        width: 12px;
        padding: 5px 0 3px 4px;
    }
    .run-end {
        grid-column: 2;
        display: flex;
        justify-content: center;
        width: 0;
        margin-left: 8px;
        padding-bottom: 9px;
        font-size: 11px;
        line-height: 1.3;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ct-ink-quiet);
    }
    /* Spaced after its last letter too, which would leave it off centre. */
    .run-end .oldest {
        margin-right: -0.1em;
    }
    .newest {
        color: var(--ct-ink);
    }

    /* Each card covers the right half of the one before, its coins still showing. */
    .view-row {
        display: flex;
        padding-top: 4px;
    }

    .view-card {
        -webkit-touch-callout: none;
    }
    /* One a press draws large to read. */
    .view-card :global(.hand-card:not(.choosable) .hit) {
        cursor: zoom-in;
    }

    .view-card + .view-card {
        margin-left: calc(var(--ct-card-width) * -0.48);
    }

    /* The pile to tap to draw or lay from: marked as a choosable card is, and level with the
       discards. */
    .back.live {
        cursor: pointer;
        box-shadow:
            0 3px 6px rgb(0 0 0 / 0.45),
            0 0 14px 2px rgb(94 240 255 / 0.45);
    }

    @media (hover: hover) {
        .back.live:hover {
            box-shadow:
                0 3px 6px rgb(0 0 0 / 0.45),
                0 0 18px 5px rgb(94 240 255 / 0.65);
        }
    }

    @media (max-width: 639px) {
        .view-groups {
            --ct-card-width: 56px;
            max-width: min(
                calc(100vw - 32px - var(--view-beside)),
                calc(var(--ct-card-width) * (1 + 9 * 0.52) + 24px)
            );
        }

        .strip {
            --ct-card-width: min(84px, calc((100cqi - 24px) / 6));
            gap: 4px;
            padding: 8px 4px 4px;
        }

        .in-play {
            --ct-card-width: min(140px, calc(min(84px, calc((100cqi - 24px) / 6)) * 1.6));
        }

        .piles {
            gap: 6px;
            padding-left: 4px;
        }

        .cards {
            gap: 3px;
        }
    }
</style>
