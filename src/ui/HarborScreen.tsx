import { useEffect, useRef, type ReactNode } from 'react';
import { FISH, type FishId } from '../fishing/fish';
import type { WaterId } from '../fishing/waters';
import { EVENTS } from '../run/events';
import {
  baitTomorrow, DAYS, debtLeft, dueTomorrow, dueTonight, interestTonight, lateDue, type Phase, type RunCommand, type RunState,
} from '../run/run';
import { dayName, SPEAKERS, type Speaker } from '../run/story';
import { TACKLE, type TackleId } from '../run/tackle';
import { formatMoney } from './format';
import { Sprite } from './Sprite';
import { StoryStage } from './StoryStage';

type PhaseOf<K extends Phase['kind']> = Extract<Phase, { kind: K }>;

/** One person on the dock after dark, what they say, and what you can do about it. */
function Talk({ title, who, waterId, party, purse, actions, children }: {
  title: string;
  /** Nobody, when the words are about you. */
  who?: Speaker;
  waterId: WaterId;
  party?: boolean;
  purse: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  const talkRef = useRef<HTMLDivElement>(null);
  // Focused as a whole, so that the key that ended the story does not also choose something here.
  useEffect(() => talkRef.current?.focus(), [title]);
  return (
    <section className="story-screen story-dialog" aria-label={title} data-testid="harbor-screen">
      <StoryStage waterId={waterId} who={who} night party={party} skyline={0.2}>
        <div className="story-talk" ref={talkRef} tabIndex={-1}>
          <div className="story-heading">
            <h2 className="story-title">{title}</h2>
            <p className="story-purse">{purse}</p>
          </div>
          <div className="story-body">{children}</div>
          <div className="story-actions">{actions}</div>
        </div>
      </StoryStage>
    </section>
  );
}

const Said = ({ by, children }: { by: string; children: ReactNode }) => (
  <div className="story-line">
    <h3>{by}</h3>
    <p>{children}</p>
  </div>
);

function Owned({ tackle }: { tackle: readonly TackleId[] }) {
  if (!tackle.length) return null;
  return (
    <div className="owned">
      <span>Your tackle</span>
      {tackle.map((id) => (
        <span key={id} title={`${TACKLE[id].name}: ${TACKLE[id].desc}`}>
          <Sprite id={id} size={32} alt={TACKLE[id].name} />
        </span>
      ))}
    </div>
  );
}

function Choice({ name, desc, price, icon, disabled, onClick, testId }: {
  name: string;
  desc: string;
  price?: number;
  icon?: TackleId;
  disabled: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button type="button" className="choice" disabled={disabled} onClick={onClick} data-testid={testId}>
      {icon && <Sprite id={icon} size={48} />}
      <span>
        <b>{name}</b>
        <small>{desc}</small>
      </span>
      {price !== undefined && <i>{formatMoney(price)}</i>}
    </button>
  );
}

interface HarborProps<K extends Phase['kind']> {
  run: RunState;
  phase: PhaseOf<K>;
  waterId: WaterId;
  send: (command: RunCommand) => void;
}

const Cash = ({ run }: { run: RunState }) => <>You have <b data-testid="purse">{formatMoney(run.game.cash)}</b></>;

export function DuskScreen({ run, waterId, send }: HarborProps<'dusk'>) {
  const due = dueTonight(run);
  const { cash } = run.game;
  const short = due - cash;
  const final = run.missed || run.day === DAYS;
  return (
    <Talk
      title={`${dayName(run.day)}, dusk`}
      who="vane"
      waterId={waterId}
      purse={<Cash run={run} />}
      actions={
        <button type="button" className="btn btn-primary" onClick={() => send({ type: 'pay' })} data-testid="btn-pay">
          {short <= 0 ? `Pay ${formatMoney(due)}` : cash > 0 ? `Hand over ${formatMoney(cash)}` : 'Turn out your pockets'}
        </button>
      }
    >
      <Said by={SPEAKERS.vane}>
        {short <= 0 ? `${formatMoney(due)} is due tonight. I trust you counted it.` : `${formatMoney(due)} is due tonight. You seem light.`}
      </Said>
      <dl className="bill">
        <div><dt>Due tonight</dt><dd>{formatMoney(due)}</dd></div>
        {short <= 0
          ? <div><dt>Yours to keep</dt><dd>{formatMoney(-short)}</dd></div>
          : <div className="bad"><dt>You are short</dt><dd>{formatMoney(short)}</dd></div>}
        <div><dt>Whole debt</dt><dd>{formatMoney(debtLeft(run))}</dd></div>
      </dl>
      {short > 0 && (
        <p className="warning">
          {final
            ? run.day === DAYS ? 'This was the last payment. Vane will take the boat.' : 'You have missed a payment before. This time Vane will take the boat.'
            : `Vane takes everything you have and adds ${formatMoney(lateDue(run))} to tomorrow. Come up short again and you lose the boat.`}
        </p>
      )}
    </Talk>
  );
}

export function EventScreen({ run, phase, waterId, send }: HarborProps<'event'>) {
  const event = EVENTS[phase.id];
  const { outcome } = phase;
  return (
    <Talk
      title={event.title}
      who={event.speaker}
      waterId={waterId}
      purse={<><Cash run={run} /> Due tomorrow <b>{formatMoney(dueTomorrow(run))}</b></>}
      actions={outcome && (
        <button type="button" className="btn btn-primary" onClick={() => send({ type: 'event_done' })} data-testid="btn-event-done">
          Continue
        </button>
      )}
    >
      {outcome ? (
        <>
          <p className="story-outcome" role="status">{outcome.summary}</p>
          {outcome.gained && (
            <div className="gained">
              <Sprite id={outcome.gained} size={48} />
              <span><b>{TACKLE[outcome.gained].name}</b><small>{TACKLE[outcome.gained].desc}</small></span>
            </div>
          )}
        </>
      ) : (
        <>
          <Said by={SPEAKERS[event.speaker]}>{event.prompt}</Said>
          {event.choices.map((choice, i) => (
            <Choice
              key={choice.label}
              name={choice.label}
              desc={choice.effect}
              price={choice.cost}
              disabled={(choice.cost ?? 0) > run.game.cash}
              onClick={() => send({ type: 'choose', choice: i })}
              testId={`choice-${i}`}
            />
          ))}
        </>
      )}
    </Talk>
  );
}

export function ShopScreen({ run, phase, waterId, send }: HarborProps<'shop'>) {
  const interest = interestTonight(run);
  return (
    <Talk
      title="Marrow's Tackle"
      who="marrow"
      waterId={waterId}
      purse={<><Cash run={run} /> Due tomorrow <b>{formatMoney(dueTomorrow(run))}</b></>}
      actions={
        <button type="button" className="btn btn-primary" onClick={() => send({ type: 'go_home' })} data-testid="btn-go-home">
          Head home
        </button>
      }
    >
      {phase.shelf.map((id, i) => (id ? (
        <Choice
          key={id}
          icon={id}
          name={TACKLE[id].name}
          desc={TACKLE[id].desc}
          price={TACKLE[id].price}
          disabled={TACKLE[id].price > run.game.cash}
          onClick={() => send({ type: 'buy', slot: i })}
          testId={`buy-${i}`}
        />
      ) : <p key={i} className="sold">Sold</p>))}
      <Owned tackle={run.tackle} />
      <p className="hint">
        Tackle lasts the whole run. You get {baitTomorrow(run)} bait tomorrow
        {interest > 0 ? `, and ${formatMoney(interest)} interest overnight.` : '.'}
      </p>
    </Talk>
  );
}

export function RunOverScreen({ run, phase, waterId, newPages, onNewRun, onTitle, onJournal }: Omit<HarborProps<'over'>, 'send'> & {
  /** The fish this run added to the journal. */
  newPages: readonly FishId[];
  onJournal: () => void;
  onNewRun: () => void;
  onTitle: () => void;
}) {
  return (
    <Talk
      title={phase.won ? 'Paid in Full' : 'Boat Impounded'}
      who={phase.won ? undefined : 'vane'}
      waterId={waterId}
      party={phase.won}
      purse={phase.won ? <Cash run={run} /> : <>Still owed <b>{formatMoney(debtLeft(run))}</b></>}
      actions={
        <>
          <button type="button" className="btn" onClick={onTitle}>Title screen</button>
          <button type="button" className="btn" onClick={onJournal} data-testid="btn-journal">Open journal</button>
          <button type="button" className="btn btn-primary" onClick={onNewRun} data-testid="btn-new-run">New run</button>
        </>
      }
    >
      <p className="story-outcome">
        {phase.won
          ? 'You own a shack, a rod and no debt at all. Gerald looks almost impressed.'
          : `You made it to ${dayName(run.day)}. Vane says your form was excellent, and he means the form.`}
      </p>
      {newPages.length > 0 && (
        <div className="new-pages">
          <h3>New in your journal</h3>
          <ul>
            {newPages.map((id) => <li key={id}><Sprite id={id} size={48} />{FISH[id].name}</li>)}
          </ul>
        </div>
      )}
      <Owned tackle={run.tackle} />
    </Talk>
  );
}
