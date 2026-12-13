<script lang="ts">
    import { JOINT_STYLES } from '$lib/board/looks.js'
    import { lookTrials } from '$lib/board/lookTrials.svelte.js'

    // The dev harness's panel for looks still being chosen between: the throne room's joints.
    let open = $state(true)
</script>

<aside class="trials" aria-label="Look trials">
    <button type="button" class="title" aria-expanded={open} onclick={() => (open = !open)}>
        Look trials
    </button>
    {#if open}
        <fieldset>
            <legend>Throne room joints</legend>
            {#each JOINT_STYLES as joints (joints)}
                <label>
                    <input
                        type="radio"
                        name="throne-joints"
                        value={joints}
                        bind:group={lookTrials.throneJoints}
                    />
                    {joints}
                </label>
            {/each}
        </fieldset>
    {/if}
</aside>

<style>
    .trials {
        position: fixed;
        left: 12px;
        bottom: 12px;
        z-index: 50;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgb(20 16 12 / 0.88);
        color: #f2ead8;
        font:
            13px/1.4 system-ui,
            sans-serif;
        box-shadow: 0 4px 16px rgb(0 0 0 / 0.4);
    }

    .title {
        font-weight: 600;
    }

    fieldset {
        margin-top: 6px;
        display: grid;
        gap: 2px;
    }

    legend {
        opacity: 0.75;
        margin-bottom: 2px;
    }

    label {
        display: flex;
        gap: 6px;
        align-items: center;
        cursor: pointer;
    }
</style>
