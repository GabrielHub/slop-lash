import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { useModeView, useRoom, useRoomAction } from "@/room/context";
import { buzz } from "@/room/moment";
import { abilities, DEFAULT_LOADOUT, options, slots, type Ability } from "../abilities";
import { BASIC_MS, SKILL_MS } from "../constants";
import { COLORS } from "./draw";
import { TopIcon } from "./top-icon";
import css from "./spin.module.css";

const icons: Record<Ability, string> = {
  rush: "M6 3L16 12L6 21M16 3L26 12L16 21",
  hook: "M3 19C20 25 26 6 10 6H5M11 1L5 6L11 12",
  counter: "M15 2L26 5V11Q26 18 15 23Q4 18 4 11V5ZM10 12L14 16L21 8",
  burst: "M15 1L18 8L26 5L22 12L27 18L18 16L15 23L12 16L3 19L8 12L4 5L12 8Z",
  comet: "M18 15A6 6 0 1 1 9 7L27 2ZM20 19L27 13M3 6L9 2",
  vortex: "M3 14C3 -3 28 -2 26 13C24 27 6 24 8 13C9 6 22 6 19 13C18 16 14 16 14 13",
};

export function AbilityIcon({ name }: { name: Ability }) {
  return (
    <svg
      viewBox="0 0 30 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}

const cadence = {
  basic: BASIC_MS / 1000 + "s",
  skill: SKILL_MS / 1000 + "s",
  ult: "Once per round",
};

export function Build({ seat }: { seat: number }) {
  const {
    view: { room },
  } = useRoom();
  const { ready, loadouts } = useModeView("SLOPSPIN");
  const { act, pending, error } = useRoomAction();
  const [draft, setDraft] = useState(DEFAULT_LOADOUT);
  const locked = ready[seat];
  const kit = locked ? loadouts[seat] : draft;
  return (
    <section className={css.workshop} style={{ color: COLORS[seat] }}>
      <header>
        <TopIcon seat={seat} />
        <div>
          <span className={css.label}>
            P{seat + 1} · {room.totalRounds} rounds
          </span>
          <h2 className={css.call}>{locked ? "Top ready" : "Build your top"}</h2>
        </div>
      </header>
      {slots.map((slot) => (
        <fieldset key={slot} disabled={locked || pending}>
          <legend>
            <b>{slot}</b> <span>{cadence[slot]}</span>
          </legend>
          <div>
            {options[slot].map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={kit[slot] === id}
                onClick={() => {
                  buzz(12);
                  setDraft({ ...kit, [slot]: id });
                }}
              >
                <AbilityIcon name={id} />
                <b>{abilities[id].name}</b>
                <small>{abilities[id].hint}</small>
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className={css.lock}
        disabled={locked || pending}
        onClick={() => {
          buzz(22);
          void act(api.slopspin.play.equip, {
            gameId: room.id,
            generation: room.phaseGeneration,
            loadout: kit,
          });
        }}
      >
        {locked ? "Locked in" : pending ? "Locking…" : "Lock in top"}
      </button>
      <p role="status">
        {error || (locked ? "Waiting for the other players" : "One kit for the whole match")}
      </p>
    </section>
  );
}
