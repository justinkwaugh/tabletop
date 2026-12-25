<script lang="ts" module>
    // TRIAL ONLY: remove with images/trial once a background is chosen.
    import blueprint from '$lib/images/trial/blueprint.webp'
    import darkSlate from '$lib/images/trial/dark-slate.webp'
    import darkNavy from '$lib/images/trial/dark-navy.webp'
    import darkLamplit from '$lib/images/trial/dark-lamplit.webp'
    import zoningDark from '$lib/images/trial/zoning-dark.webp'
    import moquette from '$lib/images/trial/moquette.webp'
    import walnut from '$lib/images/trial/walnut.webp'
    import fields from '$lib/images/trial/fields.webp'
    import sky from '$lib/images/trial/sky.webp'

    import { sheet as fTilt } from '$lib/images/trial/blocks-f-tilt.js'
    import { sheet as fTop } from '$lib/images/trial/blocks-f-top.js'
    import { sheet as gTilt } from '$lib/images/trial/blocks-g-tilt.js'
    import { sheet as gTop } from '$lib/images/trial/blocks-g-top.js'
    import { sheet as bTilt } from '$lib/images/trial/blocks-b-tilt.js'
    import { sheet as bTop } from '$lib/images/trial/blocks-b-top.js'

    import { sheet as signTilt } from '$lib/images/trial/lots-sign-tilt.js'
    import { sheet as signTop } from '$lib/images/trial/lots-sign-top.js'
    import { decodeImage } from '$lib/board/decodedImages.svelte.js'

    const shade = (dark: number, from = 35) =>
        `radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / 0) ${from}%, rgb(0 0 0 / ${dark}) 100%)`
    type Choice = { name: string; table?: string; ink?: string }
    const CHOICES: Record<string, Choice> = {
        now: { name: 'Now' },
        blueprint: {
            name: 'Blueprint',
            table: `${shade(0.42)}, url(${blueprint}) 50% 0 / 640px, #1f4266`
        },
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
        },
        moquette: {
            name: 'Seat cloth',
            table: `${shade(0.5)}, url(${moquette}) 50% 0 / 240px, #4a2028`
        },
        walnut: {
            name: 'Walnut desk',
            table: `${shade(0.5)}, url(${walnut}) 50% 0 / 720px, #5a3d2a`
        },
        fields: {
            name: 'Farmland',
            table: `${shade(0.45)}, linear-gradient(rgb(20 34 24 / 0.32), rgb(20 34 24 / 0.32)), url(${fields}) 50% 0 / 760px, #5b7a45`
        },
        sky: {
            name: 'Sky',
            table: `url(${sky}) 50% 0 / 100% 100%, #7fb0d2`,
            ink: '#14283a'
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
    const BLOCKS: Record<string, { name: string; tilt?: typeof bTilt; top?: typeof bTilt }> = {
        now: { name: 'Blocks: now' },
        f: { name: 'F lower', tilt: fTilt, top: fTop },
        g: { name: 'G lowest', tilt: gTilt, top: gTop },
        b: { name: 'B narrow (last)', tilt: bTilt, top: bTop }
    }
    let blocks = $state('f')
    const LOTS: Record<string, { name: string; tilt?: typeof bTilt; top?: typeof bTilt }> = {
        now: { name: 'Lots: house (now)' },
        sign: { name: '1 Sign', tilt: signTilt, top: signTop }
    }
    let lots = $state('sign')
    if (typeof Image !== 'undefined') {
        for (const { tilt, top } of [...Object.values(LOTS), ...Object.values(BLOCKS)]) {
            if (tilt) void decodeImage(tilt.url, 'low')
            if (top) void decodeImage(top.url, 'low')
        }
    }
    export const trial = {
        get choice(): Choice {
            return CHOICES[chosen] ?? CHOICES.now
        },
        sheet(name: string) {
            const picked = BLOCKS[blocks]
            return name === 'tilt' ? picked.tilt : name === 'top' ? picked.top : undefined
        },
        houseSheet(name: string, settled: boolean) {
            const lot = settled ? LOTS.now : LOTS[lots]
            const picked = lot.tilt ? lot : BLOCKS.now
            return name === 'tilt' ? picked.tilt : name === 'top' ? picked.top : undefined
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
    <select aria-label="Blocks trial" bind:value={blocks}>
        {#each Object.entries(BLOCKS) as [key, choice] (key)}
            <option value={key}>{choice.name}</option>
        {/each}
    </select>
    <select aria-label="Lots trial" bind:value={lots}>
        {#each Object.entries(LOTS) as [key, choice] (key)}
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
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 6px;
        width: 340px;
        color: #fff;
        font-size: 12px;
    }

    @media (width < 40rem) {
        .trial {
            width: 134px;
        }

        .trial select {
            width: 64px;
        }
    }

    select {
        width: 104px;
        padding: 3px 20px 3px 7px;
        border: 0;
        border-radius: 6px;
        background-color: #fffe;
        color: #222;
        font-size: 12px;
        line-height: 1.3;
    }
</style>
