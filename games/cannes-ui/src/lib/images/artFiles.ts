// Written by scripts/import-art.mjs.
import tilesBeer1 from './tiles/beer-1.webp'
import tilesBeer2 from './tiles/beer-2.webp'
import tilesChip1 from './tiles/chip-1.webp'
import tilesChip2 from './tiles/chip-2.webp'
import tilesComputer from './tiles/computer.webp'
import tilesContract from './tiles/contract.webp'
import tilesForSale from './tiles/for-sale.webp'
import tilesGolfLeft from './tiles/golf-left.webp'
import tilesGolfRight from './tiles/golf-right.webp'
import tilesParty0Invites from './tiles/party-0-invites.webp'
import tilesParty1InviteA from './tiles/party-1-invite-a.webp'
import tilesParty1InviteB from './tiles/party-1-invite-b.webp'
import tilesParty2InvitesA from './tiles/party-2-invites-a.webp'
import tilesParty2InvitesB from './tiles/party-2-invites-b.webp'
import tilesParty2InvitesC from './tiles/party-2-invites-c.webp'
import tilesParty2InvitesD from './tiles/party-2-invites-d.webp'
import tilesParty2InvitesE from './tiles/party-2-invites-e.webp'
import tilesParty2InvitesF from './tiles/party-2-invites-f.webp'
import tilesPartyBeer from './tiles/party-beer.webp'
import tilesPartyChip from './tiles/party-chip.webp'
import tilesPartyPeople from './tiles/party-people.webp'
import tilesPeople1 from './tiles/people-1.webp'
import tilesPeople2 from './tiles/people-2.webp'
import tilesPromenade from './tiles/promenade.webp'
import tilesScript from './tiles/script.webp'
import tilesSpecialEffects from './tiles/special-effects.webp'
import tilesStar from './tiles/star.webp'
import tilesStudioAction from './tiles/studio-action.webp'
import tilesStudioGirlie from './tiles/studio-girlie.webp'
import tilesStudioScifi from './tiles/studio-scifi.webp'
import itemsAction from './items/action.webp'
import itemsBeer from './items/beer.webp'
import itemsChip from './items/chip.webp'
import itemsComputer from './items/computer.webp'
import itemsEffects from './items/effects.webp'
import itemsGirlie from './items/girlie.webp'
import itemsPeople from './items/people.webp'
import itemsSciFi from './items/sci-fi.webp'
import itemsScript from './items/script.webp'
import itemsStar from './items/star.webp'
import stillsAction from './stills/action.webp'
import stillsGirlie from './stills/girlie.webp'
import stillsSciFi from './stills/sci-fi.webp'

export const TILES: ReadonlyMap<string, string> = new Map([
    ['beer-1', tilesBeer1],
    ['beer-2', tilesBeer2],
    ['chip-1', tilesChip1],
    ['chip-2', tilesChip2],
    ['computer', tilesComputer],
    ['contract', tilesContract],
    ['for-sale', tilesForSale],
    ['golf-left', tilesGolfLeft],
    ['golf-right', tilesGolfRight],
    ['party-0-invites', tilesParty0Invites],
    ['party-1-invite-a', tilesParty1InviteA],
    ['party-1-invite-b', tilesParty1InviteB],
    ['party-2-invites-a', tilesParty2InvitesA],
    ['party-2-invites-b', tilesParty2InvitesB],
    ['party-2-invites-c', tilesParty2InvitesC],
    ['party-2-invites-d', tilesParty2InvitesD],
    ['party-2-invites-e', tilesParty2InvitesE],
    ['party-2-invites-f', tilesParty2InvitesF],
    ['party-beer', tilesPartyBeer],
    ['party-chip', tilesPartyChip],
    ['party-people', tilesPartyPeople],
    ['people-1', tilesPeople1],
    ['people-2', tilesPeople2],
    ['promenade', tilesPromenade],
    ['script', tilesScript],
    ['special-effects', tilesSpecialEffects],
    ['star', tilesStar],
    ['studio-action', tilesStudioAction],
    ['studio-girlie', tilesStudioGirlie],
    ['studio-scifi', tilesStudioScifi]
])

export const ITEMS: ReadonlyMap<string, string> = new Map([
    ['action', itemsAction],
    ['beer', itemsBeer],
    ['chip', itemsChip],
    ['computer', itemsComputer],
    ['effects', itemsEffects],
    ['girlie', itemsGirlie],
    ['people', itemsPeople],
    ['sci-fi', itemsSciFi],
    ['script', itemsScript],
    ['star', itemsStar]
])

export const STILLS: ReadonlyMap<string, string> = new Map([
    ['action', stillsAction],
    ['girlie', stillsGirlie],
    ['sci-fi', stillsSciFi]
])
