# 18xx Game Family

Shared company, ownership, railway map, and tile concepts used across 18xx titles.

## Language

**Company**:
A business represented in the game, with an identity separate from its owners.
The umbrella term for majors, minors, and privates.

**Major**:
A company classified as a major by the title's rules.
Its share structure, capitalization, and operating rules depend on the title.
_Avoid_: Corporation as the name for this category

**Minor**:
A company classified as a minor by the title's rules, typically a smaller operating
railway. Being a minor does not prescribe a particular ownership or share structure.

**Private**:
A company owned as a whole rather than through separately held shares.
Its income, abilities, assets, and permitted owners depend on the title.

**Private Exchange**:
Surrendering a private company in return for a share or other entitlement specified
by that private's rules, consuming its exchange right.

**Private Power Window**:
A pause before the Operating Turn of a company a player does not control, in which the game waits on that player because they made a Private Power Request, so they may use a private power allowed only between other companies' turns.
_Avoid_: Interrupt, Between-companies pause

**Private Power Request**:
A player's standing declaration, recorded as an Out-of-Turn Action, asking for a Private Power Window before the next Operating Turn of a company they do not control. A player holds at most one, and it ends when they use the power, when their window closes, or when it is dropped with a recorded reason.
_Avoid_: Pause request, Hold

**Bank**:
The game's central source and recipient of money, governed by the title's banking rules.

**Owner**:
The player, company, or bank to which an asset belongs.

**President**:
The player or company holding a company's presidency under the title's rules.

**Controlling Owner**:
The player who ultimately controls a company through ownership or presidency,
directly or through other companies. A company may have no controlling owner.
_Avoid_: Controller

**Preprinted Tile**:
Railway content printed directly on a map hex before any tile is placed there.
It belongs to that location and does not enter the tile supply when covered.
_Avoid_: Printed Face, Preprinted Face

**Tile Face**:
The track, stops, revenues, and markings on one side of a tile, whether that tile
is preprinted on the map or is a movable piece from the supply.

**Map Location**:
A named or numbered place on the map, identified independently of its coordinates.
Its preprinted tile and persistent geography remain available when a placed tile
covers it.

**Share**:
A unit of ownership in a company, carrying the rights specified by the title.
_Avoid_: Numbered Right for a PEIR share

**Certificate**:
An individually identifiable ownership instrument representing one or more shares,
or ownership of a private.

**President's Certificate**:
A share certificate that carries the presidency under the title's rules.

**Certificate Limit**:
The maximum permitted total of certificates counted under the title's rules.

**Cash**:
Money owned by a player, company, or bank.

**Treasury**:
The cash and other assets belonging to a company.

**Portfolio**:
The certificates owned by a player or company.

**Certificate Pool**:
A named group of certificates within an owner's holdings, governed by common rules
for their availability or treatment. Pool membership is separate from ownership.
_Avoid_: Holder

**Decision Authority**:
The right to make a particular decision under the title's rules.
It is separate from asset ownership and responsibility for paying an obligation.

**Ownership Limit**:
The maximum permitted shareholding by one owner in a particular company, subject
to the title's exemptions and rules for counting interests.

**Stock Round**:
A round in which participants conduct stock transactions and may form companies
under the title's rules.

**Stock Turn**:
One participant's opportunity to perform the permitted stock actions within a
stock round.

**Stock Market**:
The system of share prices and positions used to track company values under the
title's rules.

**Stock Market Space**:
A distinct position in the stock market, with a price and any rules associated
with occupying that position.

**Stock Market Marker**:
A token identifying a company's current stock-market position.

**Marker Stack**:
The ordered markers sharing one stock-market space, whose relative order may
determine company priority.

**Company Formation**:
The process that establishes a company under the title's rules, including its
initial ownership and any required starting price or rights.

**Company Auction**:
A Company Formation by bidding during a Stock Turn: the opener names an unstarted
company, its home and an opening bid, players raise or withdraw in seat order, and the
last bidder forms the company under the title's settlement terms.
_Avoid_: par auction

**Capitalization**:
The rules and payments through which a company receives its capital.

**Flotation**:
The event that makes a started company eligible to operate under the title's rules.

**Company Tranche**:
A group of spaces for starting companies, released in a prescribed order under
the title's rules.

**Station**:
A company's token that establishes the location-based rights specified by the title.

**Track Network**:
The track reachable by a company from its placed stations, subject to connections
and station blocking under the title's rules.

**Station Reservation**:
A company's entitlement to a station location, independently of placing its token.

**Ownership Limit Exemption**:
Permission to retain specified shares above the ordinary ownership limit.

**Standing Instruction**:
A player's declared intent, recorded in Game State as an Out-of-Turn Action, that the runtime should act for them when their Stock Turn arrives: pass for the rest of the stock round, or buy shares of one company, preferring one Certificate Pool, until a goal is met. The runtime performs the resulting pass or purchase as a System Action and stops the instruction, recording why, when the player's position has changed in a way the declaration did not anticipate. The player may tell an instruction to ignore some of those changes (a company started, a president changed, shares sold to the bank, a presidency threatened by a rival who has gained shares and could pass the player on their next Stock Turn), when declaring it, while it stands, or after it stops, which resumes it against the position it was declared in; stock limits and an unreachable goal always stop it. A player holds at most one, stopped or not, and it ends with the stock round. Undoing a turn it played stops it.
_Avoid_: Auto-pass, Program, Programmed Action

**Run Instruction**:
A company president's declared intent, recorded in Game State as an Out-of-Turn Action, that the runtime should operate the company for them: build nothing, run its Instructed Run, distribute earnings by the declared choice, and buy no train. It stops, recording why, when the company loses a train or its run earns less than the run the president declared (stops the president may choose to ignore, per company), when no proven run is available, or when the turn needs a decision such as a forced train purchase, and when its president undoes a turn it played. It ends when its player no longer presides. A company has at most one.
_Avoid_: Auto-run, Program

**Instructed Run**:
The best run of a company holding a Run Instruction, as found by a client's exhaustive route solve and carried by the Action whose effects could change it. The runtime applies it without solving; a client that cannot prove a run records that instead.

**Compelled Run**:
A company's best run where the rules demand it and leave nobody a decision, as in receivership. A client finds it and the Action that leads to the turn carries it, as with an Instructed Run, but no president declares it. Game State holds the runs the last User Action brought. A president's standing Run Instruction comes first. Without a legal Compelled Run the company waits for its director or receiver to run it.

**Pass**:
A decision to take no stock action on a turn, contributing to round completion
under the title's rules.

**Pass Order**:
The order of players' retained passes used to establish their next stock-round positions.

**Priority Deal**:
The right to act first in the next stock round.

**Operating Round**:
A round in which eligible companies perform their operating turns.

**Operating Turn**:
One company’s turn to perform its operating steps in the order required by the title.

**Operating Set**:
A scheduled sequence of operating rounds with a count established by the title's rules.

**Operating Order**:
The order in which companies take their turns in an operating round.

**Revenue Center**:
A city, town, or offboard location whose revenue can contribute to a train's run.
_Avoid_: Stop as a general name for the map feature

**Visit**:
A train's passage through or termination at a revenue center along its route.
Whether that visit counts toward distance or earns revenue depends on the rules.

**Train**:
An individually identified railway asset with a defined operating capability.
Ownership, permission to run, and inclusion in a train limit are separate questions.

**Rusting**:
Permanent removal of a train from service when it becomes obsolete under the title’s rules.
_Avoid_: Retirement for this process

**Phase**:
One stage of the game's progression, identified independently of any train. It sets the
tile colours that may be laid, the operating rounds in an operating set and the train
limit, and is started by the first purchase of a train its title names.

**Phase Table**:
A title's ordered declaration of its phases and of the trains that start them.

**Depot**:
The supply of new trains available for purchase under the title's ordering and
availability rules.

**Route**:
The connected sequence of track traversed by a train during a run, including its
visits to revenue centers.

**Selection Auction**:
An opening in which players in turn nominate any remaining lot with an opening bid or
pass; bidding on the nominated lot runs in seat order until one bidder remains, and
once every player has passed in succession the unsold lots close.

**Seed Money**:
A bank subsidy that lowers a lot's opening bid below its face value and pays the
difference when the lot sells, until the subsidy is spent.

**Operating Result**:
The itemized revenue earned by a company's submitted train runs in an operating turn.

**Purchase Offer**:
A proposed asset purchase identifying the buyer, seller, asset, and price, awaiting
the agreement required by the title's rules.

**Sized Company**:
A company of the 1817 family started at one of several sizes (2, 5 or 10 shares), which
grows by conversion or merger, borrows up to a limit, can be shorted, and is sold to
another company or liquidated through the closing zones.

**Closing Zone**:
The acquisition or liquidation zone of a sized-company market: a company priced there
cannot have its shares bought or sold, and it is sold in the next acquisition round.

**Conversion Round**:
The 1817 family's merger and conversion round after each operating round, in which each
sized company in turn may convert to its next size or merge another of its size into it.
Its stored record and Actions keep the published names `mergerRound`, `StartMergerRound`,
`PassMerger` and `EndMergerRound`.
_Avoid_: merger round (the 1861 family's minor-to-major round)

**Acquisition Round**:
The round after a conversion round in which companies in the closing zones are auctioned
and presidents may offer the rest, each to another company bid for by its president.

**Company Excess**:
The stations over the station limit, duplicate stations in one hex and trains over the
train limit that a merged or acquiring company gives up before its round goes on.

**Acting Company Action**:
A title's own Action that a company may take within a family step that lets it act, as
18USA's Pullman scrapping, offered beside the step's Actions without replacing any.
