<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import {
        BoardOrMap,
        NoTab,
        RoundKinds,
        roundTabChoice,
        roundTabChoices,
        type RoundKind
    } from './roundTabs.js'
    let {
        session,
        hasBoard,
        leavesTabs
    }: { session: EighteenXXSessionView; hasBoard: boolean; leavesTabs: boolean } = $props()
    const id = $props.id()
    const choices = $derived(session.preferences.values.roundTabs)
    function label(choice: string) {
        if (choice === NoTab) return 'Leave as is'
        return choice === BoardOrMap ? (hasBoard ? 'Board or Map' : 'Map') : choice
    }
    function choose(kind: RoundKind, tab: string) {
        session.preferences.set({ roundTabs: { ...choices, [kind]: tab } }, 'family')
    }
</script>

<p>Applies to every 18xx game.</p>
<section aria-labelledby="{id}-title">
    <h3 id="{id}-title">Round focused tab</h3>
    <div class="rounds">
        {#each RoundKinds as { kind, name } (kind)}
            {@const choice = roundTabChoice(choices, kind, leavesTabs)}
            <div class="round">
                <label for="{id}-{kind}">{name}</label>
                <select
                    id="{id}-{kind}"
                    value={choice}
                    onchange={(event) => choose(kind, event.currentTarget.value)}
                >
                    {#each roundTabChoices(kind) as option (option)}
                        <option value={option}>{label(option)}</option>
                    {/each}
                </select>
            </div>
        {/each}
    </div>
    <p>In every layout that has the tab open.</p>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 0 12px;
    }
    h3 {
        margin: 0;
        font-size: 12px;
        font-weight: 650;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }
    .rounds {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }
    .round {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }
    select {
        width: 100%;
        padding: 4px 24px 4px 8px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 4px;
        background-color: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #5e4937);
        font: inherit;
    }
    select:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 1px;
    }
    option {
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #5e4937);
    }
    p {
        margin: 0;
        color: var(--rail-muted, #786550);
        font-size: 12px;
    }
</style>
