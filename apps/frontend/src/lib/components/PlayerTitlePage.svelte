<script lang="ts">
    import type { GameUiDefinition } from '@tabletop/frontend-components'
    import type { GameState, HydratedGameState } from '@tabletop/common'
    import GameTitlePage from '$lib/components/GameTitlePage.svelte'
    import TitleGames from '$lib/components/TitleGames.svelte'
    import TitleCompetitions from '$lib/components/TitleCompetitions.svelte'
    import CreateGameModal from '$lib/components/CreateGameModal.svelte'
    import { m } from '$lib/paraglide/messages'

    let { title }: { title: GameUiDefinition<GameState, HydratedGameState> } = $props()
    let creating = $state(false)
    let created = $state(false)
    let gamesSection: ReturnType<typeof TitleGames> | undefined = $state()

    async function onGameCreated() {
        created = true
        await gamesSection?.refresh()
    }
</script>

<GameTitlePage
    title={title.info}
    actionLabel={m.library_start_game()}
    onaction={() => (creating = true)}
>
    {#if created}<p class="created" role="status">
            {m.library_title_game_created()}
        </p>{/if}
    <div class="activity">
        <TitleGames
            bind:this={gamesSection}
            titleId={title.info.id}
            oncreate={() => (creating = true)}
        />
        <TitleCompetitions titleId={title.info.id} />
    </div>
</GameTitlePage>

<CreateGameModal
    bind:open={creating}
    titles={[title]}
    initialTitleId={title.info.id}
    oncreated={onGameCreated}
/>

<style>
    .activity {
        display: grid;
        gap: 44px;
        padding-top: 36px;
    }
    .created {
        margin-top: 24px;
        color: var(--color-blue-300);
        font-size: 14px;
    }
</style>
