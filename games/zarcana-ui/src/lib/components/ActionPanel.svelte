<script lang="ts">
    import { attackOutcome, cardName, drawLimit, Power, STOCK, UseKind } from '@tabletop/zarcana'
    import { PyramidSize, sizeName } from '@tabletop/card-territory'
    import {
        ASK,
        asPyramidColor,
        boardPrompt,
        type ChoicePicture,
        ChoiceButtons,
        CardBackFan,
        GameEnd,
        NoUndo,
        PowerCoin,
        PromptPanel,
        PromptWords,
        SuitCoins,
        TAKE_BACK,
        uncapitalized
    } from '@tabletop/card-territory-ui'
    import RestrictionIcon from './RestrictionIcon.svelte'
    import { restrictionsOn } from '$lib/model/names.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { powerCoin } from '$lib/board/cardFaces.js'
    import { howPrompt, promptsFor } from '$lib/model/powerPrompts.js'
    import type { UseChoice } from '$lib/model/useChoices.js'

    const session = getGameSession()
    // The turn as the player decides it: with a card staged to play, its power's prompts.
    const state = $derived(session.turnState)
    const frame = $derived(state.currentFrame())
    const nameOf = (factionId: number) => session.factionLabel(factionId)
    // The final scores, the winners' first.
    const scores = $derived(
        state.factions
            .toSorted((a, b) => state.scoreOf(b.id) - state.scoreOf(a.id))
            .map((faction) => `${nameOf(faction.id)} ${state.scoreOf(faction.id)}`)
            .join(', ')
    )

    // The pyramid a choice leaves, pictured on a phone in place of its words:
    // what a sword leaves of the pyramid it attacks, the one a cup or the Lovers add,
    // or the player's own the Hierophant leaves in its place.
    // One on its own has room for its words.
    function pictureOf(choice: UseChoice): { picture: ChoicePicture } | undefined {
        if (session.listedChoices.length === 1) return undefined
        const use = choice.use
        const power = session.powerInUse
        // Not where cards are demanded besides, which a picture leaves out.
        if (use.kind === UseKind.Attack && use.demand === undefined && power !== undefined) {
            const outcome = attackOutcome(state, power, use.pieceId)
            return {
                picture: {
                    color: session.pieceColorOf(state, use.pieceId),
                    size: STOCK.sizeOf(outcome.destroyed ? use.pieceId : outcome.to),
                    destroyed: outcome.destroyed
                }
            }
        }
        if (
            use.kind === UseKind.Clone ||
            use.kind === UseKind.PlaceInWasteland ||
            use.kind === UseKind.Convert
        ) {
            const faction = state.faction(STOCK.factionOf(use.minionId))
            return {
                picture: {
                    color: asPyramidColor(faction.color),
                    size: use.size,
                    destroyed: false,
                    // Only ever the player's own colour: its size tells them apart.
                    words: sizeName(use.size)
                }
            }
        }
        return undefined
    }

    // What is said once before several pyramids, only their sizes on the buttons:
    // add a [Small] [Medium] [Large].
    const lead = $derived.by(() => {
        const kinds = session.listedChoices.map((choice) => choice.use.kind)
        if (kinds.length < 2) return undefined
        if (kinds.every((kind) => kind === UseKind.Convert)) return 'replace it with your'
        return kinds.every((kind) => kind === UseKind.Clone || kind === UseKind.PlaceInWasteland)
            ? 'add a'
            : undefined
    })

    // What the board marks, before a target is tapped: pyramids, and territories; a sword's
    // pyramids said as destroyed where every blow destroys.
    const marked = $derived.by(() => {
        const pieces = [...session.pieceTargets]
        const attacks = session.choices.filter((choice) => choice.use.kind === UseKind.Attack)
        return {
            pyramids: pieces.length > 0,
            territories: session.spaceTargets.size > 0,
            lowestPyramids:
                pieces.length > 0 &&
                (pieces.every((pieceId) => STOCK.sizeOf(pieceId) === PyramidSize.Small) ||
                    (attacks.length > 0 &&
                        attacks.every((choice) => choice.label.startsWith('Destroy'))))
        }
    })
</script>

{#snippet skip()}
    {@render button('Skip', () => session.skipPower(), true)}
{/snippet}

{#snippet button(label: string, onclick: () => void, quiet = false, disabled = false)}
    <button type="button" class="inline" class:quiet {disabled} {onclick}>{label}</button>
{/snippet}

<PromptPanel>
    {#if session.ended}
        {@const wipedOut = state.hasNoTerritories()}
        <GameEnd headline={wipedOut ? 'Everyone is lost to the void' : undefined}>
            {#snippet detail()}{wipedOut
                    ? 'No territories are left, so the game is a draw'
                    : `Final scores: ${scores}`}{/snippet}
        </GameEnd>
    {:else if !session.acting}
        <PromptWords text={session.waitingLine} />
    {:else if session.canBid}
        {@const lifted = session.liftedBid}
        <span
            >{#if lifted !== undefined}{@render button('Bid', () => session.bid(lifted))}
                <strong class="name">{cardName(lifted)}</strong
                >{#if !state.mandatoryBids},{/if}{:else}<PromptWords
                    text={state.mandatoryBids ? session.bidPrompt : `${session.bidPrompt},`}
                />{/if}
            {#if !state.mandatoryBids}<span class="piece"
                    >or {@render button('Hold back', () => session.bid(), true)}</span
                >{/if}</span
        >
    {:else if session.canPayTribute}
        <span
            ><PromptWords text={`The Emperor demands ${session.pickCount} of your cards.`} />
            {@render button(
                'Hand them over',
                () => session.payTribute(),
                false,
                session.picks.length !== session.pickCount
            )}</span
        >
    {:else if session.pickMode === 'wild'}
        <span
            ><PromptWords text="Discard any 2 cards for a wild power" />
            {@render button('Cancel', () => session.cancelMode(), true)}</span
        >
    {:else if session.reorienting}
        {@const count = session.newFacings.length}
        <span
            ><PromptWords
                text={session.facingFor
                    ? 'Choose which way it points'
                    : count > 0
                      ? 'Turn more pyramids,'
                      : 'Choose a pyramid to turn'}
            />
            {#if count > 0}<span class="piece"
                    >{session.facingFor ? '' : 'or '}{@render button('End turn', () =>
                        session.sendReorient()
                    )}</span
                >{/if}
            {@render button('Cancel', () => session.cancelMode(), true)}</span
        >
    {:else if session.isChoosingOption}
        <span
            ><PromptWords
                text={session.canStart
                    ? 'Place a small pyramid on any territory,'
                    : 'Play or activate a card,'}
            />
            <span class="piece"
                >or {#if session.canDraw}
                    <button
                        type="button"
                        class="inline"
                        class:armed={session.liftedCards > 0}
                        aria-pressed={session.liftedCards > 0}
                        onclick={() => session.draw()}>Draw</button
                    >{/if}</span
            >
            {#if session.canReorient}{@render button('Turn pyramids', () =>
                    session.startReorient()
                )}{/if}
            {#if session.canWild}{@render button('Discard 2 for wild', () =>
                    session.startWild()
                )}{/if}
            {#if session.canCallEnd}{@render button('Call the end', () => session.callEnd())}{/if}
            {@render button('Pass', () => session.pass(), true)}
            {#if state.turn && state.turn.extraTurns > 0}<em class="note">(another turn to come)</em
                >{/if}</span
        >
    {:else if session.isDrawing}
        <!-- After the High Priestess's cards comes the turn she grants, so not End turn. -->
        <span
            >You may {@render button('Draw', () => session.draw())}
            {session.drawRoom === 1 ? 'one' : 'two'} more
            {@render button(
                state.turn?.drawing?.priestess ? 'Done' : 'End turn',
                () => session.endTurn(),
                true
            )}</span
        >
    {:else if frame}
        {@const coin = session.usingWildPair ? 'any' : powerCoin(frame.power)}
        {@const power = session.powerInUse ?? frame.power}
        {@const limits = restrictionsOn(power)}
        {@const asks = promptsFor(power, !session.targetFirst)}
        <span class="step">
            <span class="use"
                ><strong class="name"
                    >{session.usingWildPair ? 'Wild power' : cardName(frame.cardId)}</strong
                >
                {#if session.usableSuits.size > 0}
                    {#if frame.copied !== undefined}as {cardName(frame.copied)}{/if}
                    <SuitCoins suits={session.suitOptions} />
                {:else if coin}<svg class="coin" viewBox="-13 -13 26 26" aria-hidden="true"
                        ><PowerCoin kind={coin} /></svg
                    >{/if}</span
            >
            {#if frame.copied !== undefined && session.usableSuits.size === 0}<span class="piece"
                    >as {cardName(frame.copied)}:</span
                >{/if}
            <!-- What the power asks of the minion using it; on a phone, where they would wrap the
                 prompt, only as the reason it can do nothing. -->
            {#if limits.length > 0}<span
                    class="limits"
                    class:reason={session.choices.length === 0 &&
                        !session.canTurnOver &&
                        !session.choosingSuit}
                    >{#each limits as kind (kind)}<RestrictionIcon {kind} size={17} />{/each}</span
                >{/if}
            <!-- While a choice made is sent and plays out, and taps go unheard, only the power's
                 name: its prompt and choices would flash up and go again. -->
            {#if !session.choosing}
                <!-- Nothing to ask. -->
            {:else if session.canTurnOver}
                <!-- A tap on the deck turns the card over too. -->
                <PromptWords text={ASK.turnOver} />
                <NoUndo />
            {:else if session.choosingSuit}
                <PromptWords text={ASK.suit} />
            {:else if session.choices.length === 0}
                <PromptWords text={ASK.nothing} />
            {:else if session.selectedMinion === undefined && session.minionChoices.length > 0}
                <PromptWords text={asks.minion} />
            {:else if session.actorChoices.size > 0}
                <PromptWords text={ASK.standUp} />
            {:else if session.chosenBlow}
                <PromptWords text={`${uncapitalized(session.chosenBlow.label)}; ${asks.how}`} />
            {:else if session.facingFor}
                <PromptWords text={ASK.facing} />
            {:else if session.devilTurning}
                <PromptWords text={session.newFacings.length > 0 ? 'turn more, or' : asks.target} />
            {:else if session.takeBacks.length > 0}
                <PromptWords text={TAKE_BACK.fromTop(session.takeBacks.length)} />
            {:else if session.selectedTarget === undefined}
                <PromptWords
                    text={session.listedChoices.length > 0 &&
                    !marked.pyramids &&
                    !marked.territories
                        ? asks.target
                        : boardPrompt(asks, marked)}
                />
            {:else if session.sentTerritory}
                <PromptWords text={`choose where to send ${session.sentTerritory}`} />
            {:else if session.layPrompt}
                {#if session.layPrompt.fromPile}<PromptWords
                        text="lay a card from hand, or from the deck"
                    />
                    <NoUndo />{:else}<PromptWords text="lay a card from hand" />{/if}
            {:else if session.listedChoices.length !== 1}
                <PromptWords
                    text={howPrompt(
                        asks,
                        session.listedChoices.map((choice) => choice.use)
                    )}
                />
            {/if}
        </span>
        <!-- The choices and the button to pass on share a line, after the prompt and beside it
             where there is room. -->
        {@const listing =
            !session.facingFor &&
            !session.devilTurning &&
            session.takeBacks.length === 0 &&
            session.listedChoices.length > 0}
        {@const demanding = session.demandChoices.length > 0}
        {#if session.choosing && (listing || demanding || session.canSkip)}
            <span class="choices">
                {#if demanding}
                    <!-- The cards demanded, as many face down as asked for. -->
                    {#each session.demandChoices as choice (choice.key)}
                        {@const count =
                            choice.use.kind === UseKind.Attack ? choice.use.demand : undefined}
                        <button
                            type="button"
                            class="inline"
                            class:fanned={count !== undefined}
                            aria-label={choice.label}
                            title={choice.label}
                            onclick={() => session.chooseUse(choice)}
                            >{#if count === undefined}None{:else}<CardBackFan
                                    {count}
                                />{/if}</button
                        >
                    {/each}
                {/if}
                {#if listing}
                    <ChoiceButtons
                        choices={session.listedChoices.map((choice) => ({
                            key: choice.key,
                            label: choice.label,
                            // Of a plain draw it goes without saying.
                            final: choice.use.kind !== UseKind.Draw && session.reveals(choice),
                            ...pictureOf(choice)
                        }))}
                        {lead}
                        onchoose={(key) => {
                            const choice = session.listedChoices.find((each) => each.key === key)
                            if (choice) session.chooseUse(choice)
                        }}
                    />
                    {#if frame.power === Power.HighPriestess && session.listedChoices.some((choice) => choice.use.kind === UseKind.Draw && choice.use.count > 0)}up
                        to {drawLimit(state, Power.HighPriestess)}{/if}
                {/if}
                {#if session.devilTurning && session.newFacings.length > 0}
                    {@render button('Done', () => session.turnAround())}
                {:else if session.canSkip}
                    {@render skip()}
                {/if}
            </span>
        {/if}
    {/if}
</PromptPanel>

<style>
    /* Quieter than the coin and the prompt they stand between. */
    .limits {
        display: inline-flex;
        align-items: flex-end;
        gap: 4px;
        margin: 0 3px;
        vertical-align: -0.2em;
        opacity: 0.72;
    }

    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .limits:not(.reason) {
            display: none;
        }
    }

    /* A button of cards face down: as tall as one of words, the cards within its padding. */
    .fanned {
        display: inline-flex;
        align-items: center;
        vertical-align: middle;
        padding-top: 1px;
        padding-bottom: 1px;
    }
</style>
