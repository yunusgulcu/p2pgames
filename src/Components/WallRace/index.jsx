import { t } from "../../i18n";
import { useHeard, useTable, useTok, Undo } from "../Table";
import { SIX } from "../Table/Around";
import Round from "../Table/Round";
import Board from "./Board";
import bot from "./bot";
import { closeSeat, newGame, undo } from "./rules";
import "./wallrace.css";

const FOUR = SIX.slice(0, 4);
// the board before a game: two across from each other
const EMPTY = { ...newGame(null, ["a", "b", null, null]), turn: null };

// The race with walls, two to four players, from a player's Start
export default function WallRace() {
  const table = useTable("wallrace", newGame, FOUR, null, bot, {
    lobby: true,
    min: 2,
    carries: true,
    closeSeat,
  });
  const { game, mine, act } = table;
  const tok = useTok();
  useHeard(game?.last, ({ kind }) => kind !== "new" && tok(), tok);
  const back = game?.back?.seat;
  return (
    <Round
      table={table}
      colours
      draws={{ area: ".wr-board" }}
      info={(s) =>
        game?.pawns[s] && {
          value: (
            <span className="wr-left">
              <i /> {game.left[s]}
            </span>
          ),
          title: t("Walls left"),
        }
      }
      beside={
        mine.includes(back) && (
          <Undo
            className="tb-back tb-back-alone"
            onClick={() => act(undo(game, back))}
          />
        )
      }
    >
      <Board state={game ?? EMPTY} table={table} />
    </Round>
  );
}
