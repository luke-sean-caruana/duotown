# Baitroo story guide

Spoilers for everything. This is the plan; most of it is not in the game yet.

## The premise

You inherit your grandfather's fishing shack and boat. You can't afford the property tax or the harbour fees. Harbormaster Vane gives you ten days to settle up or lose both.

## The truth

Duotown is being fished.

| Fishing | Duotown |
|---|---|
| The angler | The Angler Below, in the Midnight Trench |
| The lure | Being paid up and free |
| The line | What you owe |
| Keeping the line slack | Making your payments |
| The tackle box | The Ledger, which lists everyone who is hooked |

- **Paying never unhooks anyone.** It keeps the line slack, so they stop feeling it.
- **Your grandfather paid everything off.** He reached zero and believed he was free. His account was then reopened in your name. The shack was never a gift. It was bait.
- **The player should work this out** by noticing that the tricks they use on fish are being used on them.

## Losing and trying again

You are the same person every time. Lose, and the sea throws you back: you wake on day 1, a little damp, with your journal. You were too small to keep.

The town half remembers. Mags has kept your mug. Vane denies everything, and bills you for re-entry.

## Tone

The town is a comedy. The story underneath is horror.

1. **The townsfolk are funny because they treat awful things as normal.** They never wink at the player.
2. **The Ink never jokes.** It is kind, patient and brief. Any scene it enters goes quiet.
3. **Each side story is funny until its last scene,** which shows a piece of the truth.
4. **The jokes thin out.** Days 1 to 4 are mostly comedy, 5 to 7 mixed, 8 to 10 mostly dread, with one good laugh left for day 10.
5. **Keep lines to about 18 words.** One joke or one scare per line.

### The running joke: the bill

Vane's nightly bill lists what you are paying for. It starts silly and ends frightening. The totals stay as they are now.

| Day | On the bill |
|---|---|
| 1 | Docking. Undocking. |
| 2 | Fog, use of. |
| 3 | Gull levy (per gull). |
| 4 | Property tax. Tax on the property tax. |
| 5 | Scenic view. Scenic view, obstructed by fog. |
| 6 | Being weighed. |
| 7 | Depth. |
| 8 | Sleep, partial. |
| 9 | Use of your name. |
| 10 | Remainder. |

## The cast

| Who | Plays as | Wants | Hides |
|---|---|---|---|
| **Vane** | A bureaucrat who is polite as a receipt | To keep the book balanced | He was the first one caught. He is reeled in the day he stops collecting. |
| **Mags** | A dry, tired, kind landlady | To keep you fed and out of trouble | Her brother Tam was weighed and never came back. Your grandfather tried to help him. |
| **Marrow** | A salesman with no refunds | To sell you one more thing | He sold your grandfather his tackle, and has page two. |
| **Finch** | A liar with a map for everything | Out of Duotown | Every escape route he has tried leads back to the pier. |
| **Oona** | A serene, damp choir leader | One more voice for the Choir | The Choir is the people already reeled in. She thinks it is an honour. |
| **The Ink** | A gentle voice in the margins | For you to reach zero | It speaks for the Angler Below. |

## Day by day

| Day | Water opening | Main story |
|---|---|---|
| 1 | Freshwater Creek | You arrive at the shack. Vane explains the fees. Mags tells you not to read the margins. That night, the Ink says hello. |
| 2 | Coral Atoll | Everyone in town is one good season from being free. They have been for years. **Page one:** the tagged catch. |
| 3 | Tradewind Blue | Marrow's drawer hums. The Ink congratulates you on how well you are doing. |
| 4 | | Finch says the Ledger is missing pages. Vane says they are overdue. **Page two:** Marrow's drawer. |
| 5 | Misty Bayou | Vane brings out the brass scale. Mags tells you about Tam. |
| 6 | | You are weighed. Vane writes down a length as well. |
| 7 | Midnight Trench | The Mouth opens. Finch says something down there has been fishing for us. |
| 8 | | Half the town has stopped sleeping. Your line comes up wet with ink. **Page three:** the Trench. |
| 9 | | The Ledger floats up. Vane admits he has written "zero" once before, for your grandfather. |
| 10 | | The last payment, and your choice. |

## The three pages

Each page is an optional choice in a fixed evening scene. Taking it costs something, so it competes with the easy money. All three must be found in the same run.

1. **The tag.** The brass tag on your catch has a person's name on it. *People are the catch.*
2. **The old account.** Your grandfather's page, stamped paid in full. *He got out. Did he?*
3. **The new account.** The same page, reopened the next morning in your name. *Nobody gets out by paying.*

## Side stories

Three short scenes each. You can't see them all in one run.

- **Mags: the pelican's tab.** A golden pelican opens a tab at the pub. It pays on time. By the second scene it has better credit than you. In the last, it coughs up a brass tag with Tam's name on it.
- **Marrow: the return.** A customer keeps returning the same cursed lure, and Marrow keeps refusing. He has never seen their face, only the wet receipt on the counter. In the last scene the receipt is dated forty years ago, and the signature is your grandfather's.
- **Finch: the vault.** He sells you a map to the Syndicate vault, then a better map, then a ladder. Inside there is no gold, only filing. Finch finds his own folder. It lists everyone he ever talked into staying, including you.
- **Oona: choir practice.** The Choir needs a tenor. You are terrible. She is encouraging, and there is a bake sale. In the last scene you count six singers and hear nine voices.
- **Vane: the complaint.** You ask to dispute a fee. There is a form, and a fee for the form. The complaints office is Vane in a different hat. In the last scene your complaint comes back approved, in crimson.

## Endings

**Boat Impounded.** You miss too many payments. The line goes tight, then the sea throws you back.

**Paid in Full.** You pay the last bill. Mags pours you a drink, Vane shakes your hand, and the shack is yours. It plays as a real win. The last shot is the next morning: a new envelope under the door.

**The New Harbormaster.** Offered on day 10 if you have been useful to Vane. He hands you the pen with visible relief. You are safe for as long as everyone else is hooked. The last shot is you explaining the fog charge to a newcomer.

**Cut the Line (secret).** Needs all three pages and enough money for the last payment. You refuse to pay, and cut the line with the same action you use on a fish. You lose the shack, the boat and the money. Everyone's name leaves the Ledger. Vane, free for the first time: "...What do I do now?" Mags: "You could start with your tab."

## Building it

1. **Story memory.** Add pages, story choices and side story progress to `RunState` in `src/run/run.ts`. Let `getBeat` in `story.ts` pick lines from them.
2. **Main script.** Rewrite the ten days to match this guide. Remove lines about Last Light, rival boats and finding pages that can't be found. Show the night's scene even when a payment is missed.
3. **The bill.** Add the nightly items to the dusk screen.
4. **Pages.** Fixed evening scenes on days 2, 4 and 8.
5. **Side stories.** Evenings on the other days. Events now run only on even days, so this needs one every night.
6. **Day 10 and the endings.** The choice at the last payment, and a last shot for each ending.
7. **Trying again.** Remember past runs outside the save, as the journal does, and use it for greetings.

Steps 1 to 3 make the main story work. Each later step can ship by itself.
