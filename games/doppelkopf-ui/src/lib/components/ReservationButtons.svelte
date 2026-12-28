<script lang="ts">
    import { GameKind, isSolo, Suit, type Solo } from '@tabletop/doppelkopf'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindName } from '$lib/utils/contractText.js'
    import { isRed, SuitSymbols } from '$lib/utils/cardText.js'

    const gameSession = getGameSession()
    const reservations = $derived(gameSession.availableReservations)
    const solos = $derived(reservations.filter(isSolo))
    const forced = $derived(gameSession.mustPlaySolo)
    // Closed again for each new hand, but not when someone else answers.
    const deal = $derived(gameSession.gameState.dealNumber())
    let opened = $derived.by(() => {
        void deal
        return false
    })
    const showsSolos = $derived(forced || opened)

    const SoloLabels: Readonly<Record<Solo, { text: string; red?: boolean }>> = {
        [GameKind.Queens]: { text: 'Queens' },
        [GameKind.Jacks]: { text: 'Jacks' },
        [GameKind.Clubs]: suitLabel(Suit.Clubs),
        [GameKind.Spades]: suitLabel(Suit.Spades),
        [GameKind.Hearts]: suitLabel(Suit.Hearts),
        [GameKind.Diamonds]: suitLabel(Suit.Diamonds),
        [GameKind.Fleischlos]: { text: 'Aces' }
    }

    const SoloTitles: Readonly<Record<Solo, string>> = {
        [GameKind.Queens]: 'Only Queens are trumps',
        [GameKind.Jacks]: 'Only Jacks are trumps',
        [GameKind.Clubs]: 'Clubs are trumps in place of diamonds',
        [GameKind.Spades]: 'Spades are trumps in place of diamonds',
        [GameKind.Hearts]: 'Hearts are trumps in place of diamonds',
        [GameKind.Diamonds]: 'Diamonds are trumps, as in a normal game',
        [GameKind.Fleischlos]: 'Fleischloser: no trumps'
    }

    const Others = [GameKind.Hochzeit, GameKind.Armut, GameKind.NeuGeben] as const

    const OtherTitles: Readonly<Record<(typeof Others)[number], string>> = {
        [GameKind.Hochzeit]: 'Play with whoever first wins a trick from you',
        [GameKind.Armut]: 'Pass your trumps to whoever takes them',
        [GameKind.NeuGeben]: 'Have the hand dealt again for your five nines'
    }

    function suitLabel(suit: Suit) {
        return { text: SuitSymbols[suit], red: isRed(suit) }
    }
</script>

{#if reservations.length > 0}
    <div class="reservations" role="group" aria-label="Reservation">
        {#if !forced}
            <button type="button" class="choice" onclick={() => gameSession.reserve()}>Gesund</button>
            {#each Others as kind (kind)}
                {#if reservations.includes(kind)}
                    <button
                        type="button"
                        class="choice"
                        title={OtherTitles[kind]}
                        onclick={() => gameSession.reserve(kind)}>{kindName(kind)}</button
                    >
                {/if}
            {/each}
            <button
                type="button"
                class="choice quiet"
                aria-expanded={showsSolos}
                onclick={() => (opened = !opened)}>{showsSolos ? 'Solo:' : 'Solo…'}</button
            >
        {/if}
        {#if showsSolos}
            {#each solos as solo (solo)}
                <button
                    type="button"
                    class="choice"
                    class:red={SoloLabels[solo].red}
                    aria-label={kindName(solo)}
                    title={SoloTitles[solo]}
                    onclick={() => gameSession.reserve(solo)}>{SoloLabels[solo].text}</button
                >
            {/each}
        {/if}
    </div>
{/if}

<style>
    .reservations {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }

    .quiet {
        border-style: dashed;
    }

    .red {
        color: #ff8f80;
    }
</style>
