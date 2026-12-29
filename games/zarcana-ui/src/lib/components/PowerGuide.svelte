<script lang="ts">
    import { Power } from '@tabletop/zarcana'
    import { PowerCoin } from '@tabletop/card-territory-ui'
    import { powerCoin } from '$lib/board/cardFaces.js'
    import { RESTRICTIONS, restrictionsOn, restrictionWords } from '$lib/model/names.js'
    import RestrictionIcon from './RestrictionIcon.svelte'

    // A player aid: what every suit, major arcana and extra card does, as the rulebook's power
    // reference words it, with the coins the cards show and the rulebook's icons for
    // each power's restrictions, which a key explains.
    type Entry = { power: Power; name: string; text: string }
    const SUITS: Entry[] = [
        {
            power: Power.Cup,
            name: 'Cups: grow or clone',
            text: 'Replace a pyramid with the next larger size, or duplicate it.'
        },
        {
            power: Power.Rod,
            name: 'Rods: move',
            text: 'Move a pyramid to the targeted space and stand it up.'
        },
        {
            power: Power.Disc,
            name: 'Discs: build territory',
            text: 'Draw a card and lay it in the targeted place, if no enemy stands there.'
        },
        {
            power: Power.Sword,
            name: 'Swords: attack',
            text: 'Shrink or destroy the targeted pyramid, or remove an empty territory.'
        }
    ]
    const MAJORS: Entry[] = [
        {
            power: Power.Fool,
            name: 'The Fool',
            text: 'Turn over the top card of the deck and play it, then do the same with the next card. You must play each one if any of your pyramids can. Royalty is not wild.'
        },
        {
            power: Power.Wild,
            name: 'The Magician',
            text: 'Counts as any one of cups, rods, discs or swords: choose which.'
        },
        {
            power: Power.HighPriestess,
            name: 'The High Priestess',
            text: 'Draw up to two cards, then take another turn.'
        },
        {
            power: Power.Empress,
            name: 'The Empress',
            text: 'Grow or clone, ignoring the population limit or in the wasteland.'
        },
        {
            power: Power.Emperor,
            name: 'The Emperor',
            text: 'Attack as with swords. When the attack hits another player’s pyramid, you may also demand up to three cards from their hand, however much damage it does; they choose which cards.'
        },
        {
            power: Power.Hierophant,
            name: 'The Hierophant',
            text: 'Attack as with swords, but replace the target with one of yours, standing.'
        },
        {
            power: Power.Lovers,
            name: 'The Lovers',
            text: 'Place a pyramid of any size in any empty wasteland space.'
        },
        {
            power: Power.Chariot,
            name: 'The Chariot',
            text: 'One pyramid moves once or twice, in any direction, however it points.'
        },
        {
            power: Power.Strength,
            name: 'Strength',
            text: 'One pyramid grows or is cloned, once or twice.'
        },
        {
            power: Power.Hermit,
            name: 'The Hermit',
            text: 'One pyramid moves one space, unlimited by facing or population.'
        },
        {
            power: Power.WheelOfFortune,
            name: 'Wheel of Fortune',
            text: 'Build a territory face down; only you may look at it.'
        },
        {
            power: Power.Justice,
            name: 'Justice',
            text: 'Trade your whole hand with another player’s.'
        },
        {
            power: Power.HangedMan,
            name: 'The Hanged Man',
            text: 'Destroy every pyramid in this territory and discard its top card.'
        },
        {
            power: Power.Death,
            name: 'Death',
            text: 'The attacking pyramid uses a sword once or twice.'
        },
        {
            power: Power.Temperance,
            name: 'Temperance',
            text: 'Build a territory, even in the wasteland or under enemy pyramids.'
        },
        {
            power: Power.Devil,
            name: 'The Devil',
            text: 'Turn any pyramids in this territory or the four beside it.'
        },
        {
            power: Power.Tower,
            name: 'The Tower',
            text: 'Attack as a sword does, or destroy the targeted territory even if it is occupied.'
        },
        { power: Power.Star, name: 'The Star', text: 'Draw four cards, ignoring the hand limit.' },
        {
            power: Power.Moon,
            name: 'The Moon',
            text: 'Move the top card your pyramid stands on, with every pyramid there, to any empty space.'
        },
        {
            power: Power.Sun,
            name: 'The Sun',
            text: 'Build as with discs, or with a card from your hand.'
        },
        {
            power: Power.Judgement,
            name: 'Judgement',
            text: 'Take up to three cards from the top of the discard pile.'
        },
        {
            power: Power.World,
            name: 'The World',
            text: 'Has the power of any major arcana face up on the board.'
        }
    ]
    const EXTRAS: Entry[] = [
        {
            power: Power.Gateway,
            name: 'The Gateway',
            text: 'Move a pyramid to any other territory, arriving standing.'
        },
        {
            power: Power.Doppelganger,
            name: 'The Doppelganger',
            text: 'Has the power and value of the most recently discarded card.'
        }
    ]
</script>

{#snippet row(entry: Entry)}
    {@const coin = powerCoin(entry.power)}
    {@const limits = restrictionsOn(entry.power)}
    <div class="row">
        <svg class="coins" viewBox="-13 -13 26 26" aria-hidden="true">
            {#if coin}<PowerCoin kind={coin} />{/if}
        </svg>
        <div>
            <strong>{entry.name}.</strong>
            {entry.text}
        </div>
        <span class="limits">
            {#each limits as kind (kind)}<RestrictionIcon {kind} size={22} />{/each}
        </span>
    </div>
{/snippet}

<div class="guide">
    <h3>Restrictions</h3>
    <dl class="key">
        {#each RESTRICTIONS as kind (kind)}
            <dt><RestrictionIcon {kind} size={22} /></dt>
            <dd>{restrictionWords([kind])[0]}</dd>
        {/each}
    </dl>
    <h3>Suits</h3>
    {#each SUITS as entry (entry.power)}{@render row(entry)}{/each}
    <p class="note">
        Royalty played from the hand is wild: choose which suit to use it as, cups, rods, discs or
        swords, on the coins beside its name. On the board it has only its suit’s power. Discarding
        two cards of one suit, the major arcana counting as one, also gives a wild power.
    </p>
    <h3>Major arcana</h3>
    {#each MAJORS as entry (entry.power)}{@render row(entry)}{/each}
    <h3>Extra cards</h3>
    {#each EXTRAS as entry (entry.power)}{@render row(entry)}{/each}
    <h3>Choosing minions</h3>
    <p class="note">
        Your pyramids are your minions; a card on the table is a territory, and the empty spaces
        round them the wasteland. By default a power asks which minion uses it, then marks what that
        minion targets. With <strong>Auto-pick minions</strong> on (in the view menu), it marks everything
        any of your minions can reach instead: select the target and the minion is picked for you, the
        target itself if it is your minion, else the largest that reaches it. Where the power will stand
        its minion up, and it matters which, it asks last. A move still asks which minion moves.
    </p>
</div>

<style>
    .guide {
        width: min(460px, 92vw);
        max-height: 70dvh;
        overflow-y: auto;
        padding: 10px 14px 12px;
        background: var(--ct-panel);
        color: var(--ct-ink);
        font-size: 13px;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
    }

    h3 {
        margin: 6px 0 4px;
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ct-gold);
    }

    .row {
        display: grid;
        grid-template-columns: 26px 1fr auto;
        align-items: center;
        gap: 8px;
        padding: 3px 0;
        border-bottom: 1px solid var(--ct-panel-rule);
    }

    .coins {
        width: 26px;
        height: 26px;
    }

    .limits {
        display: flex;
        align-items: center;
        gap: 4px;
    }

    .key {
        display: grid;
        grid-template-columns: 28px 1fr;
        align-items: center;
        gap: 4px 8px;
        margin: 0 0 8px;
        color: var(--ct-ink-quiet);
        font-size: 12px;
    }

    .key dt {
        display: flex;
        justify-content: center;
    }

    .key dd {
        margin: 0;
    }

    .note {
        margin: 6px 0;
        color: var(--ct-ink-quiet);
    }
</style>
