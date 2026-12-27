<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { tileOf, type PlaceId, type Transporter } from '@tabletop/roads-and-boats'
    import type { Passage } from '$lib/model/exchangeDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bankName, transporterWords } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'
    import Name from '../ui/Name.svelte'
    import Barter, { type Side } from './Barter.svelte'
    import Ground from './Ground.svelte'
    import Sign from './Sign.svelte'

    let { hand, partner }: { hand: Transporter; partner: Transporter } = $props()

    const session = getGameSession()
    const { exchange } = session

    const sides: Side[] = $derived(
        exchange.passages
            .map((passage) => ({ passage, stock: exchange.stockOf(passage) }))
            .filter(({ passage, stock }) => stock.length > 0 || !passage.ferried)
            .map(({ passage, stock }) => ({
                key: `${passage.from} ${passage.to}`,
                title: titleOf(passage),
                ...(passage.ferried ? {} : { from: passage.from }),
                stock,
                given: exchange.givenOn(passage),
                verb: verbOf(passage),
                add: (good) => exchange.add(passage, good),
                back: (good) => exchange.takeBack(passage, good)
            }))
    )

    function titleOf({ from, to, ferried }: Passage): string {
        if (ferried && from === hand.place) return `Ferry to the ${bankAt(to)}`
        if (ferried) return `Ferry from the ${bankAt(from)}`
        return from === hand.id ? 'You offer' : 'You ask for'
    }

    function bankAt(place: PlaceId): string {
        const name = bankName(session.land, tileOf(place), place)
        assertExists(name, 'A river has a bank on either side')
        return name.toLowerCase()
    }

    function verbOf({ from, ferried }: Passage): string {
        if (ferried) return 'Ferry'
        return from === hand.id ? 'Offer' : 'Ask for'
    }
</script>

<Ground tile={tileOf(hand.place)} label="Exchange with the {transporterWords(partner)}">
    {#snippet sky()}
        <Sign>Exchange with <Name playerId={partner.playerId} /></Sign>
        <button
            type="button"
            class="rb-button"
            aria-label="Close the exchange"
            onclick={() => exchange.turnTo(partner)}><Icon name="close" size={18} /></button
        >
    {/snippet}
    <Barter {sides} verb="Offer" can={exchange.canAsk} onpress={() => exchange.ask()} />
</Ground>

<style>
    .rb-button {
        min-width: 44px;
        margin-left: auto;
        padding: 0;
    }
</style>
