# 1846: setup and private distribution

This first slice implements GMT second-printing rules §§2–3 for 3–5 players,
ending at an explicit first-stock-round handoff. It is not a complete game.
The two-player draft/operating alternation, map/tile construction, stock trading,
private powers, and operating rounds are later slices.

## Evidence and boundaries

Surveyed every assignment of allocation-method (160), allocation-information
(160), actor-order (388), and setup-variation (207) in the full researched catalog,
plus the domain study's allocation section and the existing opening-contract and
opening-auction design notes. Of allocation assignments, 46 are waterfalls, 20
open drafts, seven snake drafts, and only one hidden sampled draft. Ten have no
initial allocation. 1846's two-player option is an open procedure; 18India's
private-hand selection and 18Mag's rotating draft are further counterexamples to
any universal draft order, offer size, payment timing, or information boundary.
1846's draft_distribution and setup in the pinned research snapshot establish
reference behavior; the primary baseline is the [GMT 2021 rulebook](https://gmtwebsiteassets.s3.us-west-2.amazonaws.com/1846/1846-RULES-2021.pdf).

A title-local distribution procedure composes Common's engine, strict schemas,
protected randomness, Owner/Actor visibility, turns, and recorded transitions.
It reuses family financial owners, certificates, cash settlement, stations and
train inventory. No new optional properties enter another title's state. The
full railway runtime is deliberately not used yet: it requires operating and
stock policies outside this slice. This is a bounded opening runtime, extendable
with the remaining feature state and handlers when those features exist. (Since
2026-10-19 the opening is a `createOpening` of the shared runtime, whose `begin`
seats the table and deals the first packet; see
[title-owned state](title-state-design.md).)

Blank player cards are draft cards, never companies or financial certificates.
Cards selected during the draft are commitments, not transferred certificates;
public finances stay unchanged until a separate reveal/settlement System Action.
Independent railroads are companies with a single wholly owning certificate,
company cash, a train, and a station, rather than duplicate private/minor entities.
Removed corporations remain closed companies with their blocking home station;
none of their shares or spare stations enter play.

Public setup uses public entropy; hidden initial ordering and recycled packets
use protected entropy. An active offer is stored only in that player's protected
packet, separate from the host-only undealt deck. Selections are owner-private;
Action card IDs are actor-private. The lone final company and its discounted
price are public; their controls coexist with owner-only viewing of earlier
commitments. Public offer visibility must not suppress that private inspection.
Its price cannot fall below the independent's debt; at that
floor the next player takes it automatically. Revealing the next packet or all
purchases is an information barrier.

Projected Exploration replays the draft from the viewer's recorded history. Each
deal is taken from the top of a hypothetical deck and each other player's pick is
random. Cards the viewer has never seen form one group; each packet the viewer
passes forms another, appended to the bottom, because the viewer never sees the
order of returned cards. Cards stay unnamed within their group until a packet
the viewer is dealt names them. A replay is kept only if every packet the viewer
saw matches, the final offer is the public card, every deck dealt from held a
company, and every player could afford their picks. The viewer's earlier packets
come from the undo patches of their projected history; without them Exploration
refuses rather than guess.

Exploration Undo (2026-12-08). Once the draft is revealed nothing in 1846 is
protected, so `canonicalState.isCompleteProjection` reports the view complete and
inherited Undo runs back to the reveal as in a full-information title; inside the
draft every Action declares `revealsInfo` and none is taken back
([rule](../../docs/hidden-information-exploration.md#inherited-undo-limit)). The
allocation survey above is the evidence for the hook's shape: of the researched
titles only 1846 hides its initial allocation, and that hiding ends at a public
reveal, so a predicate over the projected state is enough and needs no notion of
phase in the family. 18India's private-hand selection and 1822's unbuilt
hidden-stack variants are the counterexamples: their hidden information lasts
into ordinary play, so such a title would leave the hook unset, or answer per
position, and keep the shared replay rule. The Perspective argument is for those
cases, where one player may see what another cannot; 1846 ignores it because its
draft is hidden from everyone. No other 18xx title registers a canonical state, so
none is affected.

The handoff records ordinary cash/ownership, independent capital and assets,
public removals and initial clockwise stock priority. Remaining railway features
will compose their own state; this slice does not populate fake operating rules.
A standalone development harness exercises real Game Session actions. It does
not require the existing full-railway scenario harness to accept partial rules.

## Verification

Exercise setup at every supported count; reverse draft order; packet recycling;
blank choices; last-card discounts and mandatory debt payment; full reveal,
independent funding despite discount, money conservation and stock priority.
Reject wrong actors, forged system actions and unavailable cards. Verify strict
canonical and projected hydration, owner/opponent/spectator state and Action
history, protected entropy, deterministic replay and mechanical reversal. UI
must conceal hotseat packets until requested and close them after every action
or history position change. Public completion must not report a finished game.

Verification results: 20 title tests (including 36 complete seeded drafts), plus
20 Common visibility and family cash-settlement tests pass. Logic and UI type
checks, lint, playground checks, and both artifact bundles pass. Browser checks
confirmed creation, private reveal, turn handoff, and read-only History with
packet invalidation. The collaborative preview disconnected during the final
full-draft browser run; protected-view switching and narrow-screen checks remain
unverified in the browser. Their state projection and replay rules have automated
coverage. No publication was performed.
