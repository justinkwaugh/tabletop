<script lang="ts" module>
    // TRIAL ONLY: remove with images/trial once a background is chosen.
    import darkSlate from '$lib/images/trial/dark-slate.webp'
    import darkNavy from '$lib/images/trial/dark-navy.webp'
    import darkLamplit from '$lib/images/trial/dark-lamplit.webp'
    import zoningDark from '$lib/images/trial/zoning-dark.webp'

    const shade = (dark: number, from = 35) =>
        `radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / 0) ${from}%, rgb(0 0 0 / ${dark}) 100%)`
    type Choice = { name: string; table?: string; ink?: string }
    const CHOICES: Record<string, Choice> = {
        now: { name: 'Green (original)' },
        dark: {
            name: 'Zoning (first)',
            table: `${shade(0.35, 45)}, url(${zoningDark}) 50% 50% / cover, #25282b`
        },
        slate: {
            name: 'Zoning slate',
            table: `${shade(0.4, 45)}, url(${darkSlate}) 50% 50% / cover, #1f2326`
        },
        navy: {
            name: 'Zoning navy',
            table: `${shade(0.4, 45)}, url(${darkNavy}) 50% 50% / cover, #132845`
        },
        lamplit: {
            name: 'Zoning lamplit',
            table: `${shade(0.4, 45)}, url(${darkLamplit}) 50% 50% / cover, #43403a`
        }
    }
    const KEY = 'streetcar-background-trial'
    function saved(): string {
        try {
            return localStorage.getItem(KEY) ?? 'now'
        } catch {
            return 'now'
        }
    }
    let chosen = $state(saved())
    export const trial = {
        get choice(): Choice {
            return CHOICES[chosen] ?? CHOICES.now
        }
    }
</script>

<div class="trial">
    <select
        aria-label="Background trial"
        value={chosen}
        onchange={(event) => {
            chosen = event.currentTarget.value
            try {
                localStorage.setItem(KEY, chosen)
            } catch {
                // Only a trial: the choice then lasts until a reload.
            }
        }}
    >
        {#each Object.entries(CHOICES) as [key, choice] (key)}
            <option value={key}>{choice.name}</option>
        {/each}
    </select>
</div>

<style>
    .trial {
        position: absolute;
        bottom: calc(100% + 4px);
        left: 6px;
        z-index: 40;
    }

    select {
        width: 92px;
        padding: 3px 20px 3px 7px;
        border: 0;
        border-radius: 6px;
        background-color: #fffe;
        color: #222;
        font-size: 12px;
        line-height: 1.3;
    }
</style>
