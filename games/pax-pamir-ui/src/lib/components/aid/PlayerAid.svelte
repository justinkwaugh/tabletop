<script lang="ts">
    import {
        CapabilityKind,
        Impact,
        MODES,
        MODE_OF_ACTION,
        Mode,
        REGIME_NAMES,
        SPECIAL_ACTION_NAMES,
        SpecialAction,
        UNIT_OF_MODE
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { favorArt, modeArt } from '$lib/utils/art.js'
    import { EMPIRES } from '@tabletop/pax-pamir'
    import {
        IMPACT_NAMES,
        MODE_NAMES,
        STAR_USE,
        UNIT_NAMES,
        actionText,
        impactText
    } from '$lib/utils/cardText.js'
    import { KIND_NAMES, KIND_USE } from '$lib/utils/khyberText.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Sheet from '../Sheet.svelte'

    const session = getGameSession()

    // What each regime does besides making its own actions free and counting its own units.
    const REGIME_EXTRA: Partial<Record<Mode, string>> = {
        [Mode.Military]: 'Cards in the market cost double.'
    }
    // By kind, and those only a Wazir has where there are Wazirs.
    const WAZIR_ACTIONS: readonly SpecialAction[] = [
        SpecialAction.Consolidate,
        SpecialAction.RegimeChange
    ]
    const actions = $derived(
        Object.values(SpecialAction)
            .filter((action) => session.rules.wazirs || !WAZIR_ACTIONS.includes(action))
            .toSorted((a, b) => MODE_OF_ACTION[a].localeCompare(MODE_OF_ACTION[b]))
    )
</script>

{#if session.aidOpen}
    <Sheet title="Player aid" width={980} testid="pp-aid" onclose={() => (session.aidOpen = false)}>
        <div class="aid">
            <section>
                <h3>Your turn</h3>
                <ol>
                    <li>
                        Take two actions. You can <b>buy</b> a card, putting a rupee on each cheaper
                        card in its row; <b>play</b> a card from your hand to either end of your
                        tableau, paying the other players a rupee for each tribe they have in its
                        region; <b>discard</b> a card; or use a <b>special action</b> of a card in your
                        tableau. Each card can act once a turn.
                    </li>
                    <li>
                        Special actions of the regime’s kind are free: they do not use up your two
                        actions. If you have nothing else to do, they count towards the two you must
                        take.
                    </li>
                    <li>
                        At the end of your turn, discard down to your tableau size: three, plus one
                        for each political star. Patriots and Topples still in the Free column are
                        discarded, and the market refills. If your hand is over its size you keep
                        it, but cannot buy.
                    </li>
                </ol>
                <h3>Winning</h3>
                <p>
                    Buying a Topple checks for supremacy: more units of the regime’s kind than the
                    other two empires together, and at least one unit of every kind.
                    {#if session.rules.nationBuilding}
                        If an empire is supreme, each influence in it scores a victory point, plus
                        two for a player who is its only loyalist. The game ends when an empire is
                        supreme twice running, or after the fourth Topple.
                    {:else}
                        If an empire is supreme, whoever has the most influence in it wins. If none
                        is, there is a purge: units are thinned out, each player keeps one card of
                        each kind, and play goes on. If the last Topple fails, the game ends and the
                        most military stars win.
                    {/if}
                </p>
                <p>
                    Influence comes from your Loyalty card, Patriots, Loyalty Prizes and gifts in
                    the empire you are loyal to, and from spies on Patriot and Prize bands of any
                    empire.
                </p>
                <p>
                    A ring in a player’s color on the map marks the ruler of a region: a tribe
                    there, and more tribes and loyal armies than anyone else.
                </p>
                {#if session.rules.wazirs}
                    <p>
                        The ruler also has the Wazir of the region. Once a turn a card in the
                        ruler’s tableau can take one of the Wazir’s two actions instead of its own.
                    </p>
                {/if}
                {#if session.rules.badal}
                    <p>
                        If you lose a cube or a tableau card in another player’s turn, you take a
                        Badal token, one a turn at most. A bribe, a purge or a honeymoon earns none.
                        Spend tokens on a special action to give it one more star each, up to three
                        in all.
                    </p>
                {/if}
            </section>
            <section>
                <h3>The four kinds</h3>
                <dl>
                    {#each MODES as mode (mode)}
                        <div>
                            <dt><img src={modeArt(mode)} alt="" />{MODE_NAMES[mode]}</dt>
                            <dd>
                                When you play one, place {UNIT_NAMES[UNIT_OF_MODE[mode]].many}, one
                                for each star. In your tableau, each star {STAR_USE[mode]}.
                                <br />Under {REGIME_NAMES[mode]}, supremacy is decided by {UNIT_NAMES[
                                    UNIT_OF_MODE[mode]
                                ].many}. {REGIME_EXTRA[mode] ?? ''}
                            </dd>
                        </div>
                    {/each}
                </dl>
            </section>
            <section>
                <h3>Actions</h3>
                <dl>
                    {#each actions as action (action)}
                        <div>
                            <dt>
                                <ActionPlate {action} height={22} />{SPECIAL_ACTION_NAMES[action]}
                            </dt>
                            <dd>{actionText(action)}</dd>
                        </div>
                    {/each}
                </dl>
                <h3>Impacts</h3>
                <dl>
                    {#each Object.values(Impact) as impact (impact)}
                        <div>
                            <dt>
                                <span class="paper"><ActionPlate {impact} height={22} /></span
                                >{IMPACT_NAMES[impact]}
                            </dt>
                            <dd>{impactText(impact)}</dd>
                        </div>
                    {/each}
                </dl>
            </section>
            {#if session.rules.expanded}
                <section class="news">
                    <h3>Headlines and Capabilities</h3>
                    <div>
                        <p>
                            Neither goes to your hand. A <b>Headline</b> happens as soon as you buy it,
                            unless you buy it to sabotage it. One still in the Free column at the end
                            of a turn happens too, and nobody can stop it.
                        </p>
                        <p>
                            Keep a <b>Capability</b> beside your tableau, where it takes no room, or give
                            it to a card there: one more star, up to three, and a unit of its kind at
                            once. One you keep becomes active as soon as you meet what it asks for, in
                            anyone’s turn, and stays active. Those still inactive when a Topple is bought
                            are discarded.
                        </p>
                        <p>
                            Each empire has a reserve of cylinders for its armies and roads. When it
                            is empty, one on the map has to move. Headlines add to it and take from
                            it.
                        </p>
                        <dl>
                            {#each Object.values(CapabilityKind) as kind (kind)}
                                <div>
                                    <dt>{KIND_NAMES[kind]}</dt>
                                    <dd>{KIND_USE[kind]}</dd>
                                </div>
                            {/each}
                        </dl>
                    </div>
                </section>
            {/if}
            {#if session.rules.favors}
                <section class="favors">
                    <h3>Favors, for the most influence in each empire</h3>
                    <div>
                        {#each EMPIRES as empire (empire)}<img
                                src={favorArt(empire)}
                                alt="{empire} Favor"
                            />{/each}
                    </div>
                </section>
            {/if}
        </div>
    </Sheet>
{/if}

<style>
    .aid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px 26px;
        font-size: 14.5px;
        line-height: 1.42;
    }
    h3 {
        margin: 0 0 6px;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--pp-edge);
        font-family: var(--pp-display);
        font-size: 17px;
        font-weight: 400;
    }
    section > :global(* + h3) {
        margin-top: 14px;
    }
    ol {
        margin: 0;
        padding-left: 1.2em;
        list-style: decimal;
    }
    p {
        margin: 0 0 7px;
    }
    dl {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 0;
    }
    dt {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 700;
    }
    .paper {
        display: inline-flex;
        border-radius: 3px;
        background: var(--pp-paper);
    }
    dt img {
        width: 24px;
        height: 24px;
    }
    dd {
        margin: 1px 0 0;
        color: var(--pp-dim);
    }
    .favors,
    .news {
        grid-column: 1 / -1;
    }
    .news > div {
        columns: 3 240px;
        column-gap: 26px;
    }
    .news p,
    .news dl > div {
        break-inside: avoid;
    }
    .news dl {
        display: block;
    }
    .news dl > div {
        margin-bottom: 7px;
    }
    .favors div {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 250px));
        justify-content: center;
        gap: 12px;
    }
    .favors img {
        width: 100%;
        border-radius: 6px;
    }
    @media (max-width: 899px) {
        .aid {
            grid-template-columns: minmax(0, 1fr);
        }
        .favors div {
            gap: 6px;
        }
    }
</style>
