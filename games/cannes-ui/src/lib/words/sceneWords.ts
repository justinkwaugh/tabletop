import { Scene } from '$lib/model/session.svelte.js'

export const SCENE_NAMES: Record<Scene, string> = {
    [Scene.Tiles]: 'Tiles',
    [Scene.Network]: 'Network',
    [Scene.Produce]: 'Produce'
}
