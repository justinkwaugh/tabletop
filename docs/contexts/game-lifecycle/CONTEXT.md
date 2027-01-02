# Game Lifecycle

Game Lifecycle governs a Game Instance from creation through participation, play, completion, Fork, and deletion. It owns canonical Action history, distinguishes Local authority from Hosted authority, and defines the stats a User accumulates over Finished games.

## Game instances

**Game Instance**:
One configured play of exactly one Game Title. Its association with that Game Title never changes.
_Avoid_: Game

**Local Game**:
A Game Instance for which the Game Client owns the Canonical Action History.
_Avoid_: Offline Game

**Hosted Game**:
A Game Instance for which a host owns the Canonical Action History and authorizes lifecycle operations.
_Avoid_: Remote Game

**Tournament Game**:
A Hosted Game assigned to a Table in a Tournament. Enrollment supplies consent for its assigned Joined Players; the Tournament governs its setup and lifecycle. Its completed result is final for Players, while an Administrator may make an explicitly attributed correction.

**Transient Game Instance**:
A Game Instance that exists only for the current Game Session unless saved.

**Saved Game Instance**:
A Game Instance that persists beyond the current Game Session.

**Game Owner**:
The User responsible for managing a Game Instance. A Game Owner need not be a Player and receives no special authority over play history. In a Tournament Game, the organizer retains ownership for attribution while the Tournament governs lifecycle decisions.

**Game Configuration**:
The pre-play choices that determine how a Game Instance is set up. Configuration is validated against its Game Title, may change while Recruiting or Ready, and is frozen once play begins.

**Solo Game**:
A Game Instance with one Player. Nobody else can join it or waits in it: one its Game Owner plays starts as soon as it is created, or as soon as an edit leaves the Game Owner alone, and is Invite-Only when created; it has no pace, sends no turn reminders or start and end emails, is never shown as waiting for the User, never stalls, and stays out of the stats of its Player.
_Avoid_: One-player hotseat game

## Participation

**Player**:
A participant position within one Game Instance. A Player may be associated with a User, but Player and User are distinct concepts.

**Open Player**:
A Player not associated with a User and available to claim.

**Reserved Player**:
A Player offered to a specific User who has not accepted.

**Joined Player**:
A Player accepted by its associated User.

**Declined Player**:
A Reserved Player whose associated User declined. In a Public Game the position returns to Open; in an Invite-Only Game the declined association remains until the Owner changes it.

**Banned Player**:
A Player whose User Account an Administrator has Banned. The Ban stops them holding others up: they concede a two-Player Game, their seat in a Game yet to start returns to Open, in an Invite-Only Game too, and any such Game they own is deleted. A Game with more Players goes on and stops on their turn, so the others are emailed that they can call it, and a Tournament Game stays with the tournament's withdrawal tools. Their finished Games keep their results.

**Seat Handover**:
An Administrator moving a Player of an In Progress Hosted Game from its User to another User who is not in the Game. The Player keeps its place, history and hidden information; Game Owner passes with it; any open Player Vote is cancelled; both Users are notified and the Game Conversation is told. Hotseat Games have none, and a Tournament Game takes a Substitute instead.
_Avoid_: Replacing a player, swapping players

**Public Game**:
A Game Instance with Open Players that eligible Users may claim. It is listed for public discovery unless it is an Unlisted Game.

**Unlisted Game**:
A Public Game absent from public discovery, whose Open Players any User holding its link may claim. Any User may create one, for a Game Title of any catalog visibility.
_Avoid_: Hidden public game, private game

**Followed Game**:
A Game Instance a User keeps in their own games list without holding a seat in it. Any hosted Game Instance other than a Hotseat Game or an Exploration can be followed, finished ones included, including a Tournament or League table by the Administrator who organises it. It stays listed until the User unfollows it, and leaves the list when the User takes a seat or the Game Instance is deleted. A follow the User can no longer keep, such as one of an archived Game Instance, is removed the next time the User's list loads or the User reaches the limit of 50. Following is private to the User. The list updates live, but following sends no turn reminders, emails or push notifications.
_Avoid_: Watched game (Watch opens a Game Instance as a spectator), subscribed game

**Offensive Game Name**:
A name containing a slur or offensive language, by the word list in `libs/backend-services/src/moderation/offensiveLanguage.ts`, which a Public Game listed for public discovery may not take. Unlisted and Invite-Only Games are not checked. The check runs when a Player or owner creates or forks a Game Instance, or changes its name or Public setting, so a game already named is not caught by a later change to the list. An Administrator is exempt, which is how a false match gets resolved, and Tournament and League tables are named after their Administrator-created competitions, so they are not checked.
_Avoid_: Bad name, banned name

**Invite-Only Game**:
A Game Instance absent from public discovery, with Players offered to specific Users. Invite-only governs discovery and participation, not confidentiality.
_Avoid_: Private Game

**Game Invitation**:
An offer to a User to occupy a Reserved Player position.

**Invitation Credential**:
A temporary credential proving that its recipient may inspect and accept a Game Invitation. Its expiration does not release the Reserved Player.

## Lifecycle

**Recruiting**:
The pre-play state in which at least one configured Player is not Joined.

**Ready**:
The pre-play state in which every configured Player is Joined. Readiness is derived from Player participation.

**Automatic Start**:
A Game Instance starts one minute after it becomes Ready. The countdown is cancelled if the game first stops being Ready, and restarts in full if it becomes Ready again. The Game Owner may start it sooner. Changing Game Configuration does not affect the countdown. A Solo Game its Game Owner plays starts without waiting for one.

**Listed Player Counts**:
The several player counts a Game Owner lists for a Hosted Game when creating or editing it, such as 3 or 5. They are for display: the Game has as many Players as the largest count, becomes Ready and starts automatically only when that many have Joined, and the Game Owner is notified once, the first time the smallest count has Joined while seats remain. A Game with one count lists none. Hotseat and Tournament Games list none. The Game can only be set to choices, such as a map, that suit every listed count.
_Avoid_: Player range, min/max players

**Early Start**:
The Game Owner, or an Administrator, starting a Recruiting Game that has Listed Player Counts once at least the Game Title's minimum number of Players have Joined, at any count, listed or not, except that the Game Owner can start alone only when 1 is a listed count. The Players who have not Joined are removed, and a User whose Game Invitation was still unanswered is told the Game started without them. A Game without Listed Player Counts cannot start early, nor can one set to a choice, such as a map, that is not for the number who have Joined.

**In Progress**:
The lifecycle state of a Game Instance after it starts and before its Game State contains a result.

**Game Progress**:
How far an In Progress Game has come, as its Game Title reports it from public information: a rough share of the game played, a short description in the title's own terms, and whether the game's end has begun. It is recorded with every change to Game State. A Game Title that does not report it leaves its games without one.
_Avoid_: Completion, percent done

**Finished**:
The lifecycle state derived from a Game State containing a result. Authorized Undo may return a Finished Game to In Progress, except that Players cannot reopen a Finished Tournament Game.

**Delete Game**:
Permanently remove a Game Instance, its Game State, and its Canonical Action History. A Game Owner may delete a Hosted Game only if it has never been Finished; once it has been Finished, even if an Authorized Undo later returns it to In Progress, deleting it requires an Administrator.
_Avoid_: Archive, soft delete

## Action history and synchronization

**Canonical Action History**:
The authoritative ordered Processed Actions for a Game Instance. The Game Client owns it for a Local Game; the host owns it for a Hosted Game.

**Action History Checksum**:
A synchronization fingerprint calculated from the identities and positions of ordered Processed Actions. It verifies Canonical Action History alignment rather than directly verifying Game State.
_Avoid_: Timeline Checksum, State Checksum

**Synchronized Game Context**:
A Primary Game Context whose Canonical Action History agrees with the host.

**Out-of-Sync Game Context**:
A Primary Game Context whose Action history requires repair before it agrees with the host.

**Action Relation**:
What one recorded Action is to a Player's own Action, such as a move of the same Simultaneous Action Group or a declaration that still only stands. Undo, Redo and late Actions all follow from it by one table ([ADR 0014](../../adr/0014-actions-relate-by-one-table.md)).

**Late Action**:
A User Action that reaches the host after others were recorded behind the position its Player chose it on.

**Commutation Proof**:
A host replay that lets a late User Action be recorded after the Processed Actions it raced, where only their order could stand in its way: always when a Sequenced Out-of-Turn Action is involved on either side, and for other Actions that do not simply land ([ADR 0014](../../adr/0014-actions-relate-by-one-table.md)). It requires every raced Action to belong to another Player and none to reveal information, and each Action's System Action cascade and the final Game State to match in either order, compared by content without regard to Action counts, the Action History Checksum, Action positions, or System Action Identities.
_Avoid_: Rebase, Merge

**Seen Position**:
The place in the Canonical Action History a Player chose an Action on, which their client sends along with it. The host takes the Action only while that place is still part of the history, so an Action never lands on a position that took its place after an Undo its Player had not heard of. The place counts as the same while the Action still follows the same move: replacing a declaration only renumbers the history, and what the others do within an Action's own Simultaneous Action Group changes nothing for it. A declaration names none, for it stands either way.

**Last Move**:
The latest Action in a Game Instance's Canonical Action History that moved play on: any Action other than an out-of-turn declaration that still only stands, such as a waiting Player's Autopass or Autobuy. A declaration that acts at once is a move. The games list shows its time as "Last action", and a Stalled Game counts from it (`Game.lastActionAt`, `lastActionPlayerId`).

## Undo and derivation

**Undo Request**:
A request to remove an eligible User Action and its resulting Action-history suffix from a Game Instance.

**Authorized Undo**:
An approved Undo that reverses the affected Processed Actions, reapplies the User Actions of the same Simultaneous Action Group made by Players other than the target Action's and those later Actions of the target Action's own Player that the Undo Request says to keep, and establishes a new Canonical Action History. Across an Action that revealed information nobody's Actions are reapplied but standing declarations. An Undo Vote or an administrator also takes back a reapplied Action that is no longer possible, with that Player's later ones; a Player's own Undo is refused instead.

A Game Owner has no elevated Undo authority. An administrator may bypass Player ownership and information-revelation restrictions, but still targets a User Action.

**Player Vote**:
A request by a Joined Player of a Hosted Game that the Players decide a lifecycle question together. It is recorded on the Game Instance, not in Game State. At most one is open at a time, and it stays open until it passes, fails, or the Player who asked withdraws it. Hotseat and Tournament Games have none, and neither does a Called Game.

**Undo Vote**:
A Player Vote for an Authorized Undo that the asking Player's own Undo cannot reach, because it would cross an Action that revealed information or another Player's Action, or cost another Player a move. It passes when every Player with an account agrees and fails when any Player declines. Play continues while it is open; Actions taken meanwhile are undone with the rest. It lifts the same restrictions an administrator may bypass.
_Avoid_: Undo request vote, rollback vote

**Call Request**:
A Player Vote to end an In Progress Game before its rules end it, naming one winner or no winner. It passes when a strict majority of Players with an account agree and fails once that majority is out of reach. Play continues while it is open.
_Avoid_: Forfeit vote, end-game vote

**Concede**:
A Player's ending of a two-Player Game in the other Player's favour. It is a Call Request that passes on the conceding Player's own agreement.
_Avoid_: Resign, forfeit, surrender

**Called Game**:
A Finished Game ended by a Call Request or a Concede rather than by its rules. Its result is a Win for the declared winner, or Abandoned when none was named, and it carries no final scores. Players cannot undo it; an administrator can.
_Avoid_: Forfeited game, aborted game

**Stalled Game**:
An In Progress Hosted Game that nobody has moved in for a week, counted from its start when nobody has moved at all. The dashboard shows it as at risk after a week and with its end date after two. After thirty days the host ends it as an Abandoned Called Game. Hotseat, Solo and Tournament Games never stall.
_Avoid_: Inactive game, expired game, timed-out game

**Fork**:
A new Game Instance derived from a selected position in another Game Instance’s Canonical Action History. It has its own identity, Owner, history, and lifecycle while retaining the source Game Title and Game Configuration. A Fork of a Tournament Game does not inherit its Tournament participation.
_Avoid_: Exploration

**Continuation**:
A new Game Instance whose initial Game State is built from the final Game State of a Finished Game, for Game Titles whose play carries over from one game to the next. Any Player of the Finished Game may start one when its Game State offers continuation. It is created like any other Game Instance: the source's Game Title is fixed, while its Players, Game Configuration and name start as the source's and can be changed. One Finished Game may have many Continuations. Its setup is captured when it is created, so later Undo or deletion of the source cannot change it.
_Avoid_: Fork, resumed game, sequel

## Conditional moves (proposed)

Proposed in [Variations and Conditional Moves](../../variations-and-conditional-moves.md); not yet built.

**Conditional Move Tree**:
A Player's private tree of replies to possible Actions of the other Player in one Hosted Game, rooted at the position where it was submitted. The host keeps it until it runs out or the other Player's Actions leave it.
_Avoid_: Premove, Programmed Action

**Conditional Reply**:
The User Actions a Conditional Move Tree plays for its Player when the other Player's Actions match one of its branches.

## Stats

**Counted Game**:
A Finished Hosted Game, other than a Fork or an Abandoned Game, that contributes to the stats of the site and, unless it is a Solo Game, to those of each User with a Player in it. Tournament Games are Counted Games.

**Abandoned Game**:
A Finished Game Instance whose result records that play was given up, with no winners.

**Outcome**:
A Player's result in one Counted Game: won as its only winner, tied as one of several winners, or lost.
_Avoid_: Shared win, Draw

**Win Rate**:
The share of a User's Counted Games that they won, counting a tied Outcome as an equal fraction of a win among its winners.

**Even Odds**:
The Win Rate a User would have if every Player in each of their Counted Games were equally likely to win.

**Opponent**:
Another Player in one of a User's Counted Games. Opponents are told apart across games by their associated User.

**Finish**:
A Player's position in a Counted Game that recorded final scores: first for every recorded winner, then the remaining Players in order of final score, with equal scores sharing a position.
_Avoid_: Rank, Placement
