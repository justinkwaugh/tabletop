# Game Client UI Interaction Visual Contract

This contract records shared Game Client perspective and Acting Player presentation across the dev harness and Site Frontend. Use the repository [visual-contract authoring guide](../../../docs/ui-interaction-visual-contract.md) when changing it.

## Visual intents

| Intent                           | Trigger                                                 | Observable result                                                                                                                                                                                                             | Remains unaffected                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Active Player play               | Open a Local Hotseat Game in ordinary play              | The banner uses the current Player Perspective's colors, names that Player, and indicates that it is their turn                                                                                                               | Debug presentation remains independent                                                                                                                      |
| Non-active Player inspection     | Enable `Non-active view` when an inactive Player exists | The first inactive Player in game order becomes the Player Perspective; player-relative presentation follows that Player, the hotseat banner shows a waiting message in their colors, and action controls are unavailable     | Local persistence, action processing, networking behavior, and the Game's hotseat status remain unchanged                                                   |
| Admin Acting Player selection    | Enable Admin Mode                                       | With multiple active Players, the existing perspective remains until an active Acting Player is chosen; with one active Player, that Player is resolved synchronously                                                         | Debug presentation remains independent                                                                                                                      |
| Hosted Admin control             | Enable Admin Mode in a Networked Game                   | A hotseat-style banner, colored for the current perspective when one exists, presents the Acting Player control in the center and Undo at the right                                                                           | The Game remains hosted and uses its ordinary transport and authorization behavior                                                                          |
| Compact harness controls         | Reduce the dev harness below the medium viewport        | The persistent Options menu continues to contain Non-active view, Preferred colors, and Colorblind palette; Debug and Admin move from the inline navbar into that menu while retaining their current state and enabled status | The combined active-and-finished Games selector and adjacent new-game action, Player Perspective, actionability, and loaded Game remain unchanged           |
| Harness conversation preview     | Load any Game in the dev harness                        | The game UI's ordinary Chat tab renders representative in-memory messages, including one Administrative Message, and accepts locally composed messages so its conversation presentation can be inspected                      | The Local Game remains Hotseat Play; production hotseat visibility, persistence, transport, and author identity rules remain unchanged                      |
| Administrative Message           | Enable Admin Mode in a Hosted Game and send a message   | The composer is enabled for the Administrator; the sent message and any Administrative Message in history show a solid amber star in place of the Player initial, bold text, and an "Admin" toast label                       | Player Messages keep their Player initial, colors, and weight; the Administrator's own Read Position and unread presentation follow their Player membership |
| Harness color preference preview | Toggle Preferred colors or Colorblind palette           | The loaded Game renders through the ordinary player-color preference and colorblind presentation paths using deterministic mock preferences                                                                                   | The Local Game remains Hotseat Play; production preference, Admin suppression, persistence, and Game State colors remain unchanged                          |

The toggles and Acting Player chooser use semantic controls and retain their equivalent pointer, keyboard, focus, and touch paths.
Losing browser-window focus closes the harness Options menu, and returning to the tab does not reopen it through restored trigger focus.

## Coexistence and precedence

| Intents                                                            | Contract                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Non-active Player inspection with Admin Acting Player selection    | They are mutually exclusive in the dev harness. Enabling either disables the other, and disabling Admin clears its explicit Acting Player choice                                                                                                    |
| Debug with either perspective intent                               | They coexist; Debug does not change Player Perspective, Acting Player, actionability, or banner ownership                                                                                                                                           |
| Exploration with Admin Acting Player selection                     | Exploration wins perspective resolution and banner ownership. The Admin choice is dormant while Exploration uses ordinary Hotseat Play perspective rules and becomes relevant again only if still valid after returning to the Primary Game Context |
| Exploration with Non-active Player inspection                      | The non-active Player remains the Player Perspective and action controls remain unavailable; the Exploration panel retains banner ownership                                                                                                         |
| History View with either perspective intent                        | History View remains read-only. Perspective presentation follows the Displayed Game State, and no perspective intent makes historical state actionable                                                                                              |
| Compact harness controls with any perspective intent               | Responsive presentation changes only where the controls are rendered; toggle state, mutual exclusion, and perspective precedence remain unchanged                                                                                                   |
| Harness conversation preview with perspective or Admin intents     | They coexist. Locally composed mock messages are attributed to the current Player Perspective so each player-relative presentation can be inspected; production conversation author identity remains unchanged                                      |
| Harness color preference preview with perspective or Admin intents | Perspective does not change the mock preference owner. Admin retains its production suppression rules while the toggle intent remains enabled for inspection after Admin is disabled                                                                |

The Game Session owns Player Perspective, actionability, and mode precedence. For compatibility with independently deployed Game UI Artifacts, the shared Acting Player control projects its label and choices from the existing bridged perspective and active Players; other render layers do not reconstruct that presentation decision.

## Shared visual state

### Player Perspective

The Game Session supplies the Player Perspective used by player-relative labels, colors, information, and waiting presentation. Non-active Player inspection takes precedence, followed by Exploration's ordinary perspective, an explicit Admin Acting Player, ordinary Hotseat Play, and finally the Networked Play User association.

History navigation resolves the perspective against the Displayed Game State. Silent restoration and return to Live View expose only a perspective valid for the newly displayed state.

### Non-active Player inspection

The enabled preference is session-local. Its candidate is the first Player in game order absent from the Displayed Game State's active Players. The candidate is re-resolved when displayed state changes; the intent ends when no inactive candidate exists, when Admin Mode is enabled, when another Game Session is loaded, or when the client reloads.

While valid, the intent may drive Player Perspective, player-relative presentation, waiting state, banner colors, action availability, and Undo eligibility. It must not alter the Game or its persistence, processing, or transport behavior.

### Admin Acting Player choice

An explicit choice is valid only during one continuous Admin activation and while that Player remains active in the Displayed Game State. Leaving Admin Mode or publishing a state in which the Player is inactive clears it. With exactly one active Player, the effective choice is derived synchronously; with multiple active Players and no valid choice, the ordinary perspective remains and the control prompts the administrator to choose when that perspective is not active.

Exploration ignores the Admin choice. History View may display the choice but remains read-only, and navigating to a state where the chosen Player is inactive invalidates it.

### Harness conversation preview

Conversation preview availability is reported by the harness chat service when the Game Session is created. Loading a Game seeds a fresh in-memory conversation attributed to valid Players from that Game; loading another Game, clearing the service, or reloading the client replaces it. A locally composed mock message uses the current Player Perspective as its visible Player author. The preview may drive Chat-tab visibility, representative message rendering, local composition, read state, and unread presentation, but it must not create a persisted Game Conversation or invoke remote transport.

### Harness color preference preview

The harness owns two session-local preference intents, both disabled by default. Preferred colors use a valid deterministic order that prioritizes a Game-supported color other than the harness Player's assigned color when one exists. Colorblind palette uses the ordinary colorblind colorizer and game-specific colorblind presentation. Switching Games retains the toggle intents and applies a fresh preview through the new Game Session; reloading the client clears them. The preview must not change canonical Player colors or production Local Hotseat Game behavior.

## Render ownership

| Visible result                                          | Owner and boundary                                                                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Harness perspective and Admin toggles                   | The harness navbar owns the controls, responsive inline/menu presentation, and mutual-exclusion transitions; it does not resolve Player identity                                              |
| Local Hotseat turn, waiting, and Admin-selection banner | The hotseat panel owns the banner; it consumes Game Session perspective and Acting Player results                                                                                             |
| Hosted Admin banner and right-aligned Undo              | The Admin panel owns the banner and Undo placement; it shares the Acting Player control with the hotseat panel                                                                                |
| Acting Player label and dropdown                        | The Acting Player control owns chooser presentation. It names a Player only when the current perspective is active; otherwise it prompts for a choice or reports that no active Player exists |
| Player-relative game presentation and action controls   | Game UI components consume Game Session perspective and actionability; they do not infer Admin or non-active precedence independently                                                         |
| Banner height budget                                    | The active shell measures the complete rendered banner region and publishes the shared banner-height value; individual game tables do not guess which banner is present                       |
| Harness conversation preview                            | The existing game-owned Chat tab and chat content own presentation; the harness chat service supplies fixture state and local behavior without introducing a second preview UI                |
| Harness color preference preview                        | `GameColors` owns preview preference resolution and color mapping; harness controls supply only the two preference intents                                                                    |

## Verification scenarios

The current visual verification method is manual exercise unless a focused automated test is added.

| Scenario                                                             | Expected while active                                                                                                                                                    | Expected on exit or replacement                                                                                                   | Method                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Enable Non-active view with one active and multiple inactive Players | The first inactive Player's colors and waiting message render; new-action controls are unavailable, while Undo eligibility follows the viewed Player                     | Disabling restores ordinary active-player presentation and controls                                                               | Manual                                           |
| Inspect a Player when no Players remain active                       | The waiting presentation remains non-actionable; Undo is available only when that Player owns an eligible prior User Action                                              | Undo or leaving Non-active view follows the ordinary player-relative history rules                                                | Manual                                           |
| Advance state while inspecting a Player who becomes active           | The perspective re-resolves to the next inactive Player                                                                                                                  | If every Player becomes active, the intent turns off and its toggle disables                                                      | Manual                                           |
| Enable Admin with multiple active Players                            | Existing perspective remains; an inactive hosted perspective displays `Choose player`, while an active perspective is named accurately                                   | Choosing an active Player updates perspective and actor; disabling Admin clears the choice                                        | Manual                                           |
| Enable Admin with exactly one active Player                          | The sole active Player appears immediately without a post-render identity change                                                                                         | Disabling Admin restores ordinary perspective                                                                                     | Manual                                           |
| Enable Admin in Hotseat Play with no active Players                  | A default-colored banner renders `No active player` instead of disappearing                                                                                              | Disabling Admin returns to the ordinary no-banner state                                                                           | Manual                                           |
| Make the chosen Admin Player inactive                                | The choice becomes invalid and no inactive Player is labelled as Acting Player                                                                                           | A sole remaining active Player resolves automatically; otherwise the chooser prompts for a Player                                 | Manual                                           |
| Enter Exploration after choosing an Admin Acting Player              | Exploration uses its ordinary Hotseat Play perspective and panel; the hidden Admin choice does not affect actions or player-relative presentation                        | Returning to the Primary Game Context restores visible Admin controls and any still-valid choice                                  | Manual                                           |
| Toggle Debug during either perspective intent                        | Debug presentation changes without changing perspective, actor, banner, or actionability                                                                                 | Turning Debug off leaves the perspective intent unchanged                                                                         | Manual                                           |
| Navigate History backward and forward                                | Displayed historical state is read-only and perspective validity follows that state                                                                                      | Returning to Live View exposes only state valid for the live context                                                              | Manual                                           |
| Load another Game or reload the client                               | No non-active preference or explicit Admin Acting Player choice carries into the new Game Session                                                                        | The new session starts from its ordinary perspective rules                                                                        | Manual                                           |
| Resize the dev harness across the medium breakpoint                  | The Options menu remains available while Debug and Admin move between the inline navbar and that menu without changing their values, disabled state, or mutual exclusion | Returning to the original width restores the original presentation with the same state                                            | Manual                                           |
| Switch away from and return to the harness browser tab               | A closed Options menu remains closed even when the browser restores focus to its trigger                                                                                 | The menu still opens through its ordinary pointer and keyboard interactions                                                       | Automated browser verification                   |
| Load a Game in the dev harness and open Chat                         | Representative Player avatars, timestamps, multiline and wrapping text, and emoji render through the game's ordinary chat styling                                        | Sending appends under the current Player Perspective; loading another Game replaces the fixtures and browser reload discards them | Automated service tests; manual presentation     |
| Open a production Local Hotseat Game                                 | Chat remains hidden because Local Hotseat Games have no persisted Game Conversation                                                                                      | Hosted Game chat remains available through its existing service and transport                                                     | Manual                                           |
| Open a Hosted Game as a spectator and view Chat                      | Messages render read-only with no unread badge or new-message indicator, and opening, scrolling, or receiving messages never advances a Read Position                    | Players in the same Game keep their own Read Positions and unread presentation                                                    | Automated session tests; manual presentation     |
| Toggle Preferred colors in the dev harness                           | The harness Player receives a different supported preferred color when available and any conflict is resolved through the ordinary swap behavior                         | Disabling restores canonical Player colors; switching Games reapplies a valid preview order                                       | Automated color-model tests; manual presentation |
| Toggle Colorblind palette in the dev harness                         | Shared and game-specific colorblind presentation responds through the ordinary `GameColors` paths                                                                        | Disabling restores the Game's normal palette                                                                                      | Automated color-model tests; manual presentation |

## Maintenance

Update this contract whenever perspective intent, Acting Player precedence, shared-state lifecycle, History or Exploration behavior, render ownership, or banner composition changes. Keep Game UI artifact isolation and cross-version bridge compatibility in [ADR 0004](../../../docs/adr/0004-game-ui-host-bridge-contract.md).

## Exploration and recorded History

Ordinary projected Exploration is available when the title supplies state population. Its control is disabled with an explanatory title when that capability is absent. Authorized Debug/Admin Host View retains Exploration availability independently of projected-state population. An Acting Player inspection uses that Player's projected capability.

Starting Exploration from inside a cascade advances only a copied context through its remaining recorded System Actions, stopping before the next User Action. The displayed source does not advance or animate. Its exact return snapshot is retained across new/saved branch switches and restored with `silent-swap` on closing; failed creation leaves the source view unchanged.

Compatible source History is read-only and remains navigable in both directions through the selected source position. At that position it displays the original permitted source state. Continuing into simulated Actions uses the populated Exploration checkpoint; returning to Live restores the same hypothetical world. Existing `state-only`, `full-action`, and silent restoration intents retain their animation lifecycle and ownership.

Playable inherited Undo stops at a redacted cascade or where reconstruction and authoritative execution against the hypothetical world cannot be verified. Recorded forward patches and optimistic-execution flags do not determine that eligibility. That barrier does not disable recorded History. Exploration-generated Actions retain local Undo. Saving/loading and switching Explorations preserve each branch's sampled information, History source, and Undo eligibility.

A primary representation refresh while Exploration is open updates the primary context without replacing the Exploration's History or displayed state. Ending Exploration restores the exact original History snapshot/index when entered from History, or the latest primary state when entered from Live. A changed primary Perspective invalidates the old return snapshot, so closing uses the current permitted representation. Transient action selections continue to reset through the existing visible-state transition lifecycle.

A Game Session owns its notification subscription. Repeated listen/stop calls do not duplicate subscriptions, and disposing the Game Session stops listening even when its host has not explicitly stopped it.

Primary recovery continues during Exploration without changing the sample or its History source. A notification arriving during a representation load retains a recovery request after that representation replaces the old context. Both legacy and projected Undo wait for processing/presentation to settle before publication.

A Game UI requests hosted canonical inspection only when the injected API explicitly advertises Host View support. An older Site Frontend keeps ordinary play available and reports that a site reload is needed for Host View; a projected response cannot become the retained Host Context.

## Unavailable historical schemas

A supported current position remains playable when older projected History cannot be reconstructed. Unavailable Action records retain their public identities and indexes but have no title payload or patches. History controls stop at the newest such record; beginning, previous-turn navigation, and animated ranges cannot cross it. With no compatible recent Actions, backward navigation and playback are unavailable. New Actions extend the navigable suffix normally.

Undo cannot cross an unavailable record, including during Exploration. The backend enforces the same limit for projected Games before persistence. A replacement requiring unavailable replay uses current-state reload recovery. Existing transition animation intents and publication ownership remain unchanged.

A projected Exploration population hook receives only available source knowledge. If unavailable historical records remove facts required to construct a valid sample, the title must decline population; it must not use canonical secrets or silently ignore missing constraints. Authorized Host View can still explore its complete current state.

## Canonical Fork

No shared control offers a Fork: the first of the history controls opens the history instead. A Game UI published before that change still has one, and `GameService.forkGame` stays for it. It requests a real continuation from the selected primary History position. A position inside an automatic Action sequence includes its remaining consequences through the next player decision. Fork is unavailable while exploring; saved local Forks appear as Games, separately from saved Explorations.

The host resolves Hosted Fork positions from canonical history independently of the client's projected History or Undo restrictions. Hotseat resolves from full local state and history. An unsupported position reports `This game cannot be forked from that position.` through the shared toast after the name dialog closes. The source position remains displayed. Hosted Forks enter the existing player-reservation lobby; local Forks are saved as playable Games.

## Protected harness perspectives

Protected mode is opt-in for runtimes with visibility. The navbar identifies the selected Player, Spectator, or Host View. Player views show only that Player's permitted information and allow actions only for that Player; the banner distinguishes their turn from waiting. Spectator has no player actions. Host View retains ordinary hotseat/Admin Acting Player controls.

Switching mode or perspective replaces the table and session, clears staged selections and animations through teardown, and reconstructs history from the new representation. The old table is removed while loading. The same historical index is selected where the new representation permits it; no old-perspective snapshot is restored. A failed load shows its error and offers ordinary hotseat recovery.

Protected Player/Spectator views suppress Admin authority and Non-active view. Debug remains available on projected data and cannot implicitly request Host View. Host View is an explicit selector choice. Color preferences continue to apply after replacement.

The mode and perspective selectors are unavailable while processing or exploring. Projected Exploration uses hypothetical population; Host View Exploration uses complete state. Closing Exploration restores the selected representation and its source history according to the existing Exploration contract. Canonical local persistence belongs to the harness host, while branch persistence belongs to Exploration.

## Optimistic Undo

An eligible live Undo immediately attempts reversal and simultaneous-action replay from the client's available state. The attempt is built separately and published only if it can be hydrated. Host View uses its complete displayed state; an acting-player view retains its projection. Existing reveal and Exploration Undo boundaries still determine eligibility.

A retained Action is played again by the rules, and the host's answer is awaited if they refuse it. Another Player's Action can hide part of what it was, such as a bid, with or without saying so. It is played by the rules only if they reproduce its recorded result from the State it was recorded in. Otherwise its recorded change is made again: the States just before and just after it are compared, and what it changed is changed in the State after the Undo, a list entry wherever that entry is now. Its `forwardPatch` is not applied as it stands, since its positions count from a State that no longer exists. The host's answer is awaited where such an Action ended a phase, set off a System Action, or changed something the Undo changed too.

The session keeps action controls blocked until the host request and visible transition settle. Undo and authoritative correction use actionless state transitions through the existing animation lifecycle, with the existing 200ms limit. Acceptance and rejection wait for an in-flight optimistic transition to settle before publishing their result. The server response is replayed from the saved pre-Undo context even when the speculative checksum matches; it replaces speculative state and history together. Host View reloads its canonical representation after acceptance. A perspective change during the request reloads the selected representation instead of applying an obsolete response.

An Undo may keep later Actions of its Player (`undoCommittedAction(target, kept)`). The same Undo takes Planned Actions out of the Player's plan, all of them or those not in `kept`, and they are off the screen with the attempt. `canKeepOnUndo` is false under a Site Frontend that cannot ask the host for it; a title offers no such Undo then.

If local replay fails, the displayed state stays unchanged while the host processes Undo. Rejection restores the prior state and invokes synchronization. A concurrent representation replacement must never be overwritten by that rollback.

Browser regression scenarios in `tests/privateHandSession.spec.ts` hold acceptance pending and verify visible reversal, retained-action ordering, equal-checksum state correction, a retained Action left to the host, rejection, canonical Admin Undo of a reveal, acting-player privacy, perspective changes, queued notifications, subsequent history navigation, v2 public games, and a response arriving during an optimistic animation.

## Redo

[User interaction patterns](../../../docs/user-interactions.md#redo) state when Redo is offered and what a press does. This section records the state a turn header renders it from.

`redoableAction` is the Action the next Redo press would submit, unset when there is none. The Game Session produces it and a title's turn header is its only consumer; it may drive nothing but whether Redo is enabled. It is set by the player's own Undo and follows the Action History of the Game Context being played, so it needs no clearing by a title. It is unset in History View and returns with the live game, an Exploration holds its own, and it is unset in the Host View. A list the host keeps ([host-side Redo and Replay](../../../docs/host-side-replay.md)) comes back with a reload; a list the session keeps for itself, as in a local or hotseat game or an Exploration, starts a reload with none.

A Redo press is presented as the player's own Action (`own-action`), so it animates as that Action first did and clears the staged selections the title does not keep. Undo and Redo keep their places in the header while either is available, the unavailable one disabled.

When a player diverges after undoing more than one Action, linear `redoableAction` clears and `GameSession` exposes `replayPlan` (with `replayThrough`, `dismissReplayAction`, and `clearReplay`), derived from simulating the remaining undone Actions from the first one accepted in the current `machineState`. Like `redoableAction`, `replayPlan` is per-game (separate for Explorations), unset in History View and Host View, and unset while `redoableAction` is active. It outlasts other players' Actions, reveals and the player's own different moves; [User interaction patterns](../../../docs/user-interactions.md#redo) lists what ends it. A queue the host keeps comes back with a reload, and a session-kept one does not. Multi-step `replayThrough` keeps the session `busy` across its sequence and stops if a step is rejected or blocked.

A Redo of several Actions can be listed before the player diverges. `redoPlan` is that list, present while the Redo holds more than one Action its player may redo: one runnable step per recorded Action, in order, built without simulating anything, because a Redo plays its Actions as they were recorded from the position they were played in. A header draws one button for Redo and Replay with `createReplayListTrigger` (a press redoes one Action or opens the Replay list; a long press, right-click or ArrowDown opens the list of a Redo), which sets `replayListShown`, the one open state of the Redo and Replay list: a writable value the session resets when there is no longer any list to show and on entering or leaving History View, and keeps when a Redo list turns into a Replay queue. `replayThrough` acts on whichever of the two plans there is. On a `redoPlan` it submits the Redo's head as a redo, once per step, so it does what that many presses of Redo do and leaves the rest to redo; no step resolver or bridge runs. `dismissReplayAction` on a step of a Redo turns what is left into the Replay queue, whose steps are then planned against the position as any queue's are.

`GameSession` also exposes `undoableTargets`: up to 10 recent undoable committed Actions in newest-first order, following the same Player, reveal, hotseat, Exploration, Administrator, and History View rules as `undoableAction` (which is `undoableTargets[0]`). Titles may present it in an Undo picker to call `undoCommittedAction(target)` directly. Adding `undoableTargets` and `undoCommittedAction` to `GameSessionView` requires no host-bridge change; each consuming Game UI Artifact adopts them on republish.

`gameRedo.spec.ts` covers which Actions an Undo leaves to redo, what ends Redo, and diverged replay queue settling and simulation. `redo.client.svelte.spec.ts` covers a hosted Player: redoing in order after several Undos and after one Undo of several Actions, another Player's standing and replaced declarations, a sequenced Action that is later undone, history undone below the Undo, a rejected Redo, the undo-vote hold, an Administrator's seat, History View, and diverged multi-step replay (including step dismissal, misclick undo recovery, waiting disabled state, and host rejection), a listed Redo (its steps, skipping a step, redoing through a step by naming each undone Action, closing on History View, and a skip on the host), plus `undoableTargets` (stopping at another Player, stopping at a reveal, and capping at 10 for both hosted Players and Administrators). Browser scenarios in `tests/privateHandSession.spec.ts` cover an Action arriving in the same simultaneous group, a Redo the game rejects, Exploration beside the live game, a dropped draft and the Host View. `redo.client.svelte.spec.ts` covers a session that plays every seat through an Administrator: one Undo through several players' Actions redone one press at a time, through the list, and replayed after a skip; a different move for the first seat or for a seat that is not next; and the queue waiting for the seat whose step was skipped. `gameRedo.spec.ts` covers a queue that spans several seats, and the rule spec the run such an Undo captures. Instructed turns and local hotseat play are covered by the rule spec only.

## Local hotseat Undo after the last decision

Local hotseat Undo remains available when a terminal Game State has no active
players. The local hotseat authorization rule applies before the spectator check
as well as when selecting the latest User Action. No active-player identity is
invented for a terminal state. History, information-reveal barriers, unavailable
records, and non-active-player views retain their existing restrictions. Hosted
execution and networked spectator authorization are unchanged.

The paired 18xx bankruptcy browser cases exercise this through the real Game
Session, including reload, the final System Action, and restoration of the prior
state. The fix is bundled with each newly published UI Artifact; existing UI
Artifacts retain their previous Game Session implementation. No host bridge fields
or injected capabilities change.

## Title preference controls

Game Sessions may create a typed TitlePreferences model using their injected API.
Controls optimistically update it without creating game actions. The model owns
explicit overrides, inheritance, save serialization, conflict retry, error
reporting, account changes, and disposal. Host API methods are optional so older
hosts continue to support session-local presentation choices. The ordinary dev
harness supplies localStorage persistence through the same preference contract.

## Manual camera movement

ScalingWrapper's optional `onManualViewChange` callback reports effective wheel,
zoom-button, touch-pan, pinch, and gesture changes. Programmatic focus, viewport
restoration, and resize adjustments do not report manual movement. Inspection
views can use this distinction to relinquish a saved viewport when the user takes
control of the camera.

Desktop wheel pan, wheel pinch, and Safari gesture zoom retain every input delta
and clamp the logical camera immediately, but coalesce transform writes into one
animation-frame update. Outside full screen, ancestor scroll handoff still
receives each residual delta, including momentum. Immediate camera changes supersede a pending render;
destruction cancels it. Touch pinch and inertia retain their existing frame loops.
This changes bundled rendering only, with no host-bridge interface change; each
consuming Game UI Artifact must be republished to adopt it, including TOP and 1889.

The camera uses a `translate3d` transform so browsers can composite the board during movement. This preserves its two-dimensional coordinates and clipping while avoiding repeated painting of masked SVG artwork during pan and zoom, especially in WebKit.

## Camera overpan

A host may let zoomed content travel past its edges far enough to bring any edge
point to the viewport centre, so an edge target can be centred like any other.
The allowance eases in over the first 5% of zoom beyond fit, so a fitted view
never moves and zooming back to fit glides home. `overpan` selects who may use it:
`none` keeps hard edges; any other value lets programmatic focus, fit, and view
restoration use it; `x`, `y`, or `both` also let drag, wheel, pinch, gesture, and
zoom-button changes use it on those axes, as does full screen on every axis, which
never hands movement to the table or page behind it. On the other axes a gesture may shrink an existing
overpan but never grow it, so movement it cannot consume still reaches the
enclosing scroll area at the edge. Zoom keeps the point under the cursor fixed even
over blank margins.

A host that lays something over the bottom of the view for a while, such as a sheet, gives its
height as `coveredBottom`. The content keeps its fit, and at every scale, the fitted one too,
gestures and programmatic focus may move it up until its lower edge is clear of the cover. When
the cover grows nothing moves; as it goes, content that would be left too high comes down with it.

Verification (automated in `tests/scalingWrapper.spec.ts`):

- Dragging a fitted view with any setting does not move it.
- With `coveredBottom`, dragging a fitted view up stops where its lower edge is clear of the
  cover, and it glides back to the fitted view when the cover goes.
- After a small zoom, dragging far brings the edge exactly to the centre on overpanning
  axes and to the hard edge elsewhere; zooming back to fit restores the fitted view.
- Focusing a corner target centres it with `focus` and pins it to the corner with `none`.
- After a focus overpan, outward trackpad movement scrolls the enclosing table while the
  view holds; inward movement shrinks the overpan and later outward movement cannot regrow it.
- In full screen, a `focus` host drags to the centre on both axes; a `none` host stops at the edge.
- In full screen, panning past the edge and turning the wheel over the controls scroll neither
  the enclosing table nor the page; after exit the handoff to the table resumes.

- Inside a vertically scrolling body nested in a horizontally scrolling table, a touch drag on a
  fitted board scrolls the table sideways and the body vertically.
- A touch drag on a zoomed board that has scrolled the table scrolls it back when it reverses,
  leaving the board still.

Touch movement the wrapper does not consume goes, on each axis, to the ancestors that scroll
along that axis, nearest first, each taking what it can before its edge, then the window
(`scrollAncestorsWithFinger`). A scroller that falls short by less than a pixel has not reached
its edge, since WebKit rounds scroll positions to whole pixels, and the window takes only what it
has room for, since iOS lets a script push the page past its edges. Wheel and trackpad movement it does not consume goes only to the
nearest ancestor that scrolls along that axis, or the window when there is none
(`scrollNearestAncestorWithFinger`). A phone layout's vertical body therefore cannot swallow a sideways drag meant for the table, and
a body that stops overscroll should do so only vertically (`overscroll-behavior-y`), so native
sideways swipes over it also reach the table.
Once a touch drag has scrolled the scrollers around the board along an axis, the rest of that
drag moves only them along that axis, even if the finger reverses, so the board does not pan
back; the next touch starts afresh.

A lifted finger flings the board, or the scrollers it handed off to, at its speed, slowing each
frame (`fling` in `utils/touchFling.ts`). A finger that rested for more than 100ms before lifting
does not fling, a cancelled touch never flings, and a new touch anywhere, or a wheel, stops a
fling of the scrollers around the board.

A native sideways scroller inside the table, such as a wide spreadsheet, takes the
`chainSidewaysScroll` attachment, because native touch scrolling latches to the scroller a swipe
starts in and iOS Safari does not chain it to the table. While the scroller's content is wider
than its box, a mostly sideways swipe over it is scrolled by script and moves one scroller from
start to lift, fling included: the scroller itself, unless the swipe starts with it at its edge in
the swipe's direction, in which case the nearest scroller around it that can move that way. A
swipe that reaches the scroller's edge therefore stops there, and one that starts at the edge
keeps moving the table even if the finger reverses. The fling follows the same rules as the
board's: none after a rest or a cancelled touch, and a touch or wheel on the flung scroller stops
it. While the content fits, touch over it is entirely native; the check follows the scroller's
size, its children's sizes and its DOM, so content that widens as a web font loads counts. Vertical swipes and pinches always stay native, and a nested scroller with the
attachment handles the touch alone. `TabWorkspace`'s tab strips take it.
The per-axis handoff is bundled rendering with no host-bridge change; every Game UI Artifact
bundles `ScalingWrapper` (the 18xx titles through `@tabletop/18xx-ui`) and adopts it when next
republished.

Manual: touch drag, inertia, and pinch on a phone in a horizontally scrolling layout.

This changes bundled rendering only, with no host-bridge change. Hosts that opt in
must republish their Game UI Artifacts; other artifacts pick up only the blank-margin
zoom anchor when next republished.

## Chat messages

`GameChat` shows each message as a `ChatLine` where there is a fine pointer that hovers: its
time, a dot in the player's color (a star for an Administrative Message), the name, and the
text. Touch screens keep the large messages and composer. `ChatComposer` is the message box of
either. Every title that renders `GameChat` takes these up with its next UI Artifact; the host API and
stored messages are unchanged. Report shows on a message's hover, or after a tap on the message.

## Tab workspace

`TabWorkspace` takes stable tab definitions (`id`, `label`, optional `shortLabel`),
a content snippet receiving the tab ID, whether it is active in its own pane, and whether that
pane is a strip, and an optional bound selected tab ID.
An optional `initialSplit` supplies an axis and the tab IDs for the first pane;
remaining tabs start in the second pane, with a 50/50 divider. Without it the
workspace starts as one pane.
It owns a local binary split tree, permitting repeated splits in either direction
with a global limit of sixteen panes, and none made under 100px wide or high. A control that
cannot add a pane is disabled and says why. Deleting a pane restores split capacity. Splits start at 50%, have draggable
dividers that keep each side at least 100px (5–95% for restored or keyboard ratios), and create empty drop targets. Each tab belongs to exactly one
pane and each nonempty pane has an active tab. Drag/drop or Alt+Shift+Left/Right
moves tabs; standard tab arrow/Home/End navigation selects within a pane. Splitter
arrow/Home/End controls resize, and cancelled pointer drags restore their ratio.

Content snippets are mounted once per stable tab ID, outside the changing split
tree; only their absolute rectangles and visibility change. This preserves DOM,
focusable content state, and embedded scaling wrappers. Inactive panels are inert.
The component exposes workspace color variables, falling back to railway theme
variables and light defaults. Tab definitions must remain stable for its lifetime.
Workspace layout survives responsive resizing; optional savedLayout restores it on remount; callers may
activate a tab by updating the bound selection. No host contract changes.

Dropping on a tab inserts before it, including reordering within the same pane;
dropping on remaining pane space appends. While more than one pane exists, every split-tree pane menu ends with a red
Delete pane item after a divider; the fixed pane is deletable only when `fixedPane.deletable` is set, and pane headers never show a delete button. Deletion appends its
tabs to its sibling (the first surviving leaf if that sibling is split), then
collapses the split. The selected tab remains visible.
The surviving subtree retains its contents and divider positions, and split-button
availability follows the total pane count. The last pane cannot be deleted. Pane headers are 35px high.

A pane can be put in whole along a divider or an outer edge, taking its room from both sides:
by the + beside a divider's Swap sides, or by dropping a tab on the divider or edge, which
previews the room. A pane whose only tab is moved this way closes; other drops leave an emptied
pane. A divider along a strip puts the pane on the side that is not the strip, and dividers
between strips take none. A drop area is live only where the pane would fit. `insertPane`
changes the tree, and `workspaceGeometry` decides what fits and where drops land.

A tab with `strip` alone in a pane above or below another can be shown as a strip: no tab row,
as tall as its content, with its menu offering Show as pane and Close strip. Being a strip is
the pane's own state in the tree, and ends when the pane gains a tab or stands above and below
no other. Switching between a strip and a pane mounts the content anew. Strips take their
pixels from the panes beside them, refuse dropped tabs, and have a divider that swaps sides but
does not resize. `tabOptions` supplies choices about a tab's content, shown at the top of its
pane's menu while it is the active tab.

Native tab drops record a pending move and commit it at `dragend`, keeping the
source tab mounted through the browser's drag lifecycle. Removing it during `drop`
can suppress WebKit's drag completion and interfere with subsequent pointer input.
Mouse divider resizing uses mouse down with window-level move/up listeners;
WebKit can omit the next pointerdown after native drag/drop while still delivering
mousedown. Touch and pen resizing use pointer capture. Blur cancels resizing.

Setting `splittable={false}` keeps the workspace at its unsplit initial layout:
no split or delete-pane controls and no tab dragging between panes. Each pane
still has its options menu to close and add tabs, so a tab moves between panes by
closing it in one and adding it in the other. With more than one tab, each Current
tabs row starts with a grip. Dragging a grip up or down by pointer (finger, pen or
mouse, via pointer capture) slides the other rows aside by whole rows and reorders
the pane's tabs on release. Arrow Up/Down on a focused grip moves its tab one
place and keeps focus on the grip. Closing the menu, a cancelled pointer, or lost
capture abandons a drag without reordering. An empty pane reads "Add a tab from the
pane menu" instead of "Drag a tab here".

An optional `fixedPane` supplies a target element, label, and allowed initial tab
IDs. Its header and panels render into that target, outside the split tree; it
cannot split and does not consume main-pane capacity. With `deletable`, its menu
ends with Delete pane, which appends its tabs to the first main pane; the caller
binds `fixedPaneDeleted` to hide the target. While it is deleted, the menu of each
main pane starts with a left / right split icon, in the place of split buttons,
that brings it back with its initial tabs (`initialLayout.sidebar`, else its
allowed tabs) that are in the main panes, moved out of them. Its parts mount
outside the workspace element, so they carry their own header height. Only its allowed
tabs can enter, while they may leave for any main pane. Empty fixed panes remain
drop targets. Content nodes stay mounted across transfers. The optional
`tabTitle` snippet adds icons or indicators before a tab label.

`onLayoutChange` emits compact v1 arrangements only when tab order, ownership,
splits or committed divider percentages change. Active-tab changes do not emit.
`workspacePersistence` bounds and normalizes untrusted layouts; unknown versions
fall back without an implicit save. `DebouncedLayout` owns five-second idle saves,
account-scoped recovery and status; `TitlePreferences.save` resolves true only on
an acknowledged persisted write, false on failure, account change or a local-only
host. The existing set/unset API and injected host interfaces remain unchanged.

Each divider offers Swap sides, exchanging whole branches (including nested
panes) while preserving their sizes. The resulting layout is saved normally.

Swap sides is hidden and does not intercept clicks until its divider is hovered
or focused. It stays visible while hovering the button and is keyboard focusable.

Pane content has an explicit stacking level above pane header/drop-target shells,
with dividers and swap controls above both. Newly inserted pane shells must never
intercept clicks intended for content moved into them.

Pane headers offer Add tab or widget. The catalog moves existing tabs without
duplicating them, and adds absent optional tabs. Fixed-pane restrictions apply.
Optional tabs are excluded from defaults and missing-tab recovery, but retained
when present in saved layouts. Operating Order is the first optional widget; in
the wide layout it replaces the Actions footer and is absent until added. The
original narrow layout retains its operating-order strip.

Pane headers consolidate splitting and adding/moving tabs into a compact options
popover anchored below an ellipsis button. Delete remains the far-right control.
The fixed pane exposes only allowed tab choices; it cannot split, and offers
Delete pane only when deletable. Without splitting, the fixed pane's tab bar uses
the narrow tab spacing at every width.

The options popup uses a consistent compact width, with split icons followed by
Current tabs and Add tabs sections. Add tabs is always visible when tabs can be added;
there is no separate plus button.

The Add list contains only tabs absent from every pane. Already placed tabs move
via dragging in a splittable workspace, and by closing and re-adding without
splitting. Hide Add tabs when no allowed absent tabs remain; the fixed pane needs no
options button when it has no current or available tabs and cannot be deleted.

The options dropdown lists the pane’s current tabs with individual close buttons.
Actions is protected and never closeable. Closed tabs become available in Add.
An optional `closed` list in saved layouts distinguishes deliberate closures from
missing newly introduced tabs; protected tabs ignore entries in that list.

TabWorkspace is game-independent base frontend functionality. Its public catalog,
fixed-pane, initial-split, and saved-layout types are exported from the package.
Neutral workspace theme variables control all chrome, including popovers and
swap buttons; game-specific theme names never enter the base module. See
[the usage contract](tab-workspace.md). A standalone browser fixture verifies
splitting, transfer without remounting, resizing, optional tabs, and pane merging.

Callers may supply a nested initialLayout. A valid saved layout takes precedence;
invalid saved data restores this caller-defined default. DefaultTableLayout can
omit its fixed sidebar so one workspace can occupy the full available width.

A pane with exactly one tab renders its label at regular weight with no selection
underline. When another tab enters, normal selected-tab emphasis returns.

ScalingWrapper callers may gate the F shortcut with allowFullscreenShortcut,
evaluated at keypress time. isVisible reports current rendered visibility. This
does not disable fullscreen buttons or Escape handling.

ScalingWrapper's `expanded` prop is bindable: it follows every way in and out of full
screen, setting it enters or leaves, and it turns false when the wrapper is taken away.
The game's panels go in `toolbar` (above, across the whole width), `below` (under, across
the whole width) and `beside` (at the right of the board). They are laid out the same on the
page and in full screen, and the view fits the room they leave from the first painted frame.
The zoom controls lie in the chosen corner of the board's own room, never over a panel, except
under a toolbar as tall as the screen, where they stay in sight over it. `controls="none"`
draws none; the F key, double tap and `expand()` still work.

The controls take their look from `--zoom-controls-background`, `-border`, `-radius`,
`-shadow`, `-padding`, `-margin`, `-color` and `-off-color`, and full screen from
`--full-screen-background` and `--full-screen-padding`, the margin from the edges of the screen
for the board and a `beside` panel alike. Unset, they look as before. The view's box, its corners
included, is set inline, so a rule a game writes for the dialogs of its table (Food Chain Magnate
has one) does not reach it; a rule for their `::backdrop` still shows behind the view. The styles
are the component's own, so a UI Artifact no longer borrows them from the site's stylesheet;
artifacts published earlier do, so `apps/frontend/src/app.css` keeps those utilities.

Entering full screen leaves the keyboard focus on the control that had it, or else on the
board's surface, and focuses nothing on the way: no control is under a stray Space, and a
board that reveals what has focus stays where it was.

Verification (automated in `tests/scalingWrapper.spec.ts`):

- Setting `expanded` enters full screen, Escape clears it, and taking the wrapper away while in
  full screen clears it.
- With panels in all three places, on the page and in full screen, the board fits the room they
  leave and the controls stand in the corner of that room. In full screen a `beside` panel keeps
  the board's margin from the edges, and a `beside` that draws nothing takes no room.
- With every custom property set, the controls and full screen take each one, the controls at the
  set distance from the corner on the page and in full screen.
- The board takes a press right under or over the controls, along the whole side they stand at.
- With `controls="none"` no control is drawn, and F still enters full screen.
- Under a toolbar as tall as the screen the exit stays wholly in view and works, in a top and a
  bottom corner, whatever the controls' padding and margin.
- A game's rule for its own dialogs changes neither the view's box nor its colors, on the page or
  in full screen.
- Entering full screen by keyboard with nothing focused focuses the board's surface, so Space
  presses nothing; with a board control focused, that control keeps the focus.

This changes bundled rendering only, with no host-bridge interface change. A game adopts it when
its UI Artifact is next republished; Mexica, Amazons, King's Valley and Prairie Railroads, which
use the settings, must be republished to show them.

ScalingWrapper fullscreen uses a modal dialog in the browser top layer, escaping
ancestor stacking contexts and overflow. The same wrapper/content stay mounted;
Escape or the fullscreen control returns it to normal flow. Pane shells, content,
and dividers must never intercept pointer input intended for the expanded view.
Background content is inert while expanded, focus stays within the modal, and
keyboard events from fullscreen do not trigger background table shortcuts.
Nothing behind it scrolls: the wrapper hands no residual pan to its ancestors or
the window, and the dialog contains its overscroll, so native scrolling from its
controls stops at the dialog. The Site Frontend also locks the document under any
modal dialog. This changes bundled rendering only,
with no host-bridge interface change; each consuming Game UI Artifact must be
republished to adopt it, including TOP and 1889.

Fullscreen centers content on both axes when it fits within the viewport. Content larger than an axis retains its pan range. Embedded views retain their configured horizontal alignment and top alignment.

Dimension changes and fullscreen alignment are fitted before paint as soon as the measured dimensions publish. Modal mounts honor pending focus targets on that first fitted frame, without exposing an unscaled or stale-position frame.

The Site Frontend header uses compact chrome below 640px while a Game Session is active: a 28px BT app icon replaces the wordmark, social links are hidden, and a three-bar account-menu button replaces the avatar. The game title fills the space between the icon and controls in a single row, truncating when necessary. The icon has an additional 8px left inset, and My Games reads Games. Vertical padding is 4px, giving a 48px header while preserving the 40px menu touch target. The existing account dropdown remains available; desktop and non-game headers retain their usual presentation.

When the Site Frontend detects a minor-version upgrade, an installed PWA shows a refresh icon in the header between Games and the account menu while the persistent informational toast is active. On narrow screens this state uses the same compact header chrome as an active Game Session so the new control does not crowd the header. Activating it reloads the page immediately. Browser-tab sessions continue to receive only the toast, and major upgrades or rollbacks retain their automatic reload behavior.

When the browser reports that the site is installable, the header shows a 40px Install BoardTogether control with a 24px download icon. It appears before the account menu for signed-in users and before Sign in for visitors; narrow screens use the compact app icon while it is present. GitHub and Discord remain visible on non-game pages and are hidden only while a Game Session is active. Activating the install control opens the browser-owned installation confirmation exactly once. The control disappears after the user responds or installation completes, never appears merely from user-agent detection, and is absent when the browser does not offer installation or the PWA is already installed.

## Optimistic submission acceptance

A newly submitted Action may publish its predicted state before host acceptance. If applying the accepted transitions to the confirmed starting state produces that same prediction, acceptance retains the displayed state and replaces the speculative records with authoritative records. Receiving forward patches alone must not reset selection, republish the board, or replay its transition. If the accepted result differs, reconciliation publishes the corrected state through the existing state-change lifecycle. The host remains authoritative for Hosted Game consequences.

Browser coverage holds acceptance pending, verifies immediate play, preserves the displayed-state identity for matching patches, and checks that a differing patched result is applied once. Recorded History and Undo retain the accepted patches.

## Deferred history loading

### Visual intents

A Hosted Game may open in Live View from a current State before earlier Actions are available. The board and ordinary play controls operate from that State. The entire history control area stays blank while history is incomplete, preserving its configured height. After 300 ms it shows only “Loading history...” and a spinner, both in the configured enabled color. Fast loads never show the indicator; completion restores controls immediately. The loading timer is canceled on unmount, and the spinner respects reduced-motion preferences. History navigation and exploration stay disabled until full history is attached. Undo eligibility considers only retained Actions. Descriptions derived from older Actions may remain incomplete. A history-download failure leaves play available and exposes a retry button in the history controls. Failed synchronization instead pauses play and exposes synchronization retry.

### Coexistence and precedence

An unchanged synchronization check does not disable history navigation or dim its
arrows, including checks after returning to the browser tab. History navigation
remains usable against its current snapshot while the check is pending. If the
check discovers changes or requires recovery, navigation disables for applying
those changes or replacing State, and remains disabled during visible transitions.
Action submission retains the session's synchronization guard.

History loading coexists with live Action submission, notification delivery, and visible transitions. History attachment waits until the session is idle and never replaces the displayed State or initiates historical animation. Actions received after the initial checkpoint retain normal per-Action transition presentation. If downloaded history belongs to another branch, full synchronization takes precedence. History View and exploration cannot begin while history is incomplete.

### Shared visual state

The Game Session owns history availability, download status, and synchronization failure. History controls render those values; game-specific descriptions consume the retained Actions. A completed history download must match the initial checkpoint and retained Actions. Disposal or a perspective change invalidates pending attachment. Synchronization may replace the checkpoint and supply complete history.

### Render ownership

The existing game table owns State presentation. Shared history controls own loading, failure, and retry presentation. Downloading historical Actions alone does not change the displayed Game State, clear local selections, or trigger a board transition.

## Session interface for shared controls

The shared session context exposes `GameSessionView`: displayed state, player/chat
controls, history navigation, Undo and exploration entry points. The concrete session
retains its title-specific State, renderer and runtime, and owns context replacement.
The view is a type-level interface to the same object, so it introduces no second state
store, lifecycle or event subscription. Host bridge messages and mixed-artifact
compatibility are unchanged; see ADR 0004.
