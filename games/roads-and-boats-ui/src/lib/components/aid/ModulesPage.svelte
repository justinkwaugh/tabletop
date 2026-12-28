<script lang="ts">
    import type { ExtraRules } from '$lib/aid/rulesInPlay.js'

    let { extras }: { extras: readonly ExtraRules[] } = $props()
</script>

<div>
    {#each extras as { name, rules } (name)}
        <section>
            <h3>{name}</h3>
            {#each rules as rule (rule)}<p>{rule}</p>{/each}
        </section>
    {/each}
</div>

<style>
    div {
        columns: 2 320px;
        column-gap: 34px;
    }

    section {
        padding-bottom: 18px;
        break-inside: avoid;
    }

    h3 {
        margin: 0 0 6px;
        font: 900 20px/1 var(--rb-cut);
    }

    p {
        margin: 0 0 6px;
        font-size: 16px;
        line-height: 1.2;
    }
</style>
