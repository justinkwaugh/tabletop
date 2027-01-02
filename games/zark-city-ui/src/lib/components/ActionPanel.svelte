<script lang="ts">
    import HistoryLine from './HistoryLine.svelte'
    import { PyramidSize, sizeName } from '@tabletop/card-territory'
    import {
        asPyramidColor,
        GameEnd,
        NoUndo,
        PromptPanel,
        PromptWords,
        WaitingLine,
        PyramidGlyph
    } from '@tabletop/card-territory-ui'
    import { attackTotal, cardName, STOCK } from '@tabletop/zark-city'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const [picked] = $derived(session.picks)
    // The viewer's own colour, for the pyramids a choice adds.
    const ownColor = $derived(
        session.myFaction ? asPyramidColor(session.myFaction.color) : undefined
    )
    // The cards an attack spends draw one for each point over the pyramid's size.
    const overpowering = $derived(
        session.victim === undefined ? 0 : attackTotal(session.picks) - STOCK.sizeOf(session.victim)
    )
    const offer = $derived(session.attackOffer)
    // What the cards picked can attack: any pyramid in reach, or the sizes that need them all.
    const attackable = $derived(
        offer.all ? 'a pyramid' : `a ${offer.sizes.map((size) => sizeName(size)).join(' or ')}`
    )
    const attackLine = $derived.by(() => {
        const { strength, sizes, more, needs } = offer
        if (sizes.length === 0)
            return `Add ${more ?? 'face cards'} to attack (strength ${strength} of ${needs})`
        return `Attack ${attackable} (strength ${strength})${more ? `, or add ${more}` : ''}`
    })
    // What there is to do besides drawing, with nothing picked.
    const idleLine = $derived.by(() => {
        const playable = session.tappableHand.size > 0
        if (session.canHatch) return playable ? 'Choose a card to hatch a small,' : ''
        const usable = session.pieceTargets.size > 0
        if (playable) return usable ? 'Choose a card or a pyramid,' : 'Choose a card,'
        return usable ? 'Choose a pyramid,' : ''
    })
    // What the pyramid picked can do.
    const uses = $derived(
        [
            session.canMoveSelected && 'move',
            session.canGrowSelected && 'grow',
            session.canSpawnSelected && 'spawn'
        ].filter((use) => use !== false)
    )
    const joinedTo = (index: number, count: number) => {
        if (index === 0) return ''
        if (index < count - 1) return ', '
        return count === 2 ? ' or ' : ', or '
    }
    // What an ace can do.
    const aceUses = $derived([
        ...(session.canFly ? ['fly a card you occupy'] : []),
        ...(offer.sizes.length > 0 ? [`attack ${attackable}`] : []),
        ...(offer.more
            ? [`add ${offer.more} ${offer.sizes.length > 0 ? 'for strength' : 'to attack'}`]
            : [])
    ])
    const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
    const either = (words: readonly string[]) =>
        words.length > 2
            ? `${words.slice(0, -1).join(', ')}, or ${words.at(-1)}`
            : words.join(', or ')
    const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`
</script>

{#snippet button(label: string, onclick: () => void, quiet = false, disabled = false)}
    <button type="button" class="inline" class:quiet {disabled} {onclick}>{label}</button>
{/snippet}

<!-- A pyramid of the viewer's own colour, as a button: one an action adds. -->
{#snippet pyramidButton(size: PyramidSize, label: string, onclick: () => void, prefix = '')}
    <button type="button" class="inline pyramid" aria-label={label} title={label} {onclick}
        >{prefix}{#if ownColor}<span class="glyph"><PyramidGlyph color={ownColor} {size} /></span
            >{:else}{sizeName(size)}{/if}</button
    >
{/snippet}

<PromptPanel>
    {#if session.ended}
        <GameEnd>
            {#snippet detail()}By holding all three cards of a power block{/snippet}
        </GameEnd>
    {:else if !session.acting}
        <WaitingLine>
            {#snippet line(step)}<HistoryLine {step} />{/snippet}
        </WaitingLine>
    {:else if session.canBid}
        {@const lifted = session.liftedBid}
        {#if lifted !== undefined}
            <span
                >{@render button('Bid', () => session.bid(lifted))}
                <strong class="name">{cardName(lifted)}</strong></span
            >
        {:else}
            <PromptWords text={session.bidPrompt} />
        {/if}
    {:else if session.canPlaceStarter}
        <PromptWords text="Choose where to lay your starting card" />
    {:else if session.canDrawCard}
        <span
            >{@render button('Draw', () => session.drawCard())}
            <PromptWords text="a card to begin your turn" /></span
        >
    {:else if session.canDiscard}
        <span
            >{@render button(
                'Discard',
                () => session.discardChosen(),
                false,
                !session.readyToDiscard
            )}
            <PromptWords text={`${plural(session.excess, 'card')} down to six`} /></span
        >
    {:else if session.victim !== undefined}
        <span
            >{@render button('Demolish', () => session.attack())}
            {#if session.convertSizes.length > 0}<span class="piece"
                    >or convert to your
                    {#each session.convertSizes as size (size)}{@render pyramidButton(
                            size,
                            `Convert to your ${sizeName(size)}`,
                            () => session.attack(size)
                        )}{/each}</span
                >{/if}
            {#if overpowering > 0}<span class="piece"
                    >+{plural(overpowering, 'card')} for overpowering</span
                >
                <NoUndo />{/if}</span
        >
    {:else if session.pickedFor === 'build'}
        <span
            >Choose where to build <strong class="name">{cardName(picked ?? 0)}</strong>
            {#if session.canHatch}<PromptWords text="and hatch a small" />{/if}</span
        >
    {:else if session.pickedFor === 'fly'}
        <PromptWords
            text={session.selectedSpace === undefined
                ? capital(either(aceUses))
                : 'Choose where to fly it'}
        />
    {:else if session.pickedFor === 'attack'}
        <PromptWords text={attackLine} />
    {:else if session.selectedPiece !== undefined}
        <span
            >{#each uses as use, index (use)}{joinedTo(
                    index,
                    uses.length
                )}{#if use === 'move'}Move{:else if use === 'grow'}{@render button('Grow', () =>
                        session.grow()
                    )}{:else}{@render pyramidButton(
                        PyramidSize.Small,
                        'Spawn a small',
                        () => session.spawn(),
                        'Spawn a '
                    )}{/if}{/each}</span
        >
    {:else}
        <span
            ><PromptWords text={idleLine} />
            <span class="piece"
                >{idleLine ? 'or ' : ''}<button
                    type="button"
                    class="inline"
                    class:armed={session.liftedCards > 0}
                    aria-pressed={session.liftedCards > 0}
                    onclick={() => session.drawMore()}
                    >{session.drawRoom > 0 ? `Draw ${session.drawRoom}` : 'Pass'}</button
                ></span
            ></span
        >
    {/if}
</PromptPanel>

<style>
    .inline.pyramid {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        vertical-align: middle;
    }

    .glyph {
        display: block;
    }
</style>
