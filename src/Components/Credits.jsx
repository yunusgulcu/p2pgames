import { t } from "../i18n";

// where the sounds of the room's `game` (Menu.jsx) come from
function Credits({ game }) {
  if (game === "backgammon") {
    return (
      <div style={{ flexDirection: "column" }}>
        {t("Sound Effects from")}{" "}
        <a href="https://opengameart.org/content/2-dice-roll-29-throws">
          OpenGameArt
        </a>{" "}
        &amp; <a href="https://kenney.nl/assets/impact-sounds">Kenney</a>
      </div>
    );
  }
  // the stones: backgammon's wooden toks (Tombala's numbers and Word tiles'
  // words, and their clapping: Okey's, from Pixabay)
  if (
    [
      "tombala",
      "wordtiles",
      "mahjong",
      "pool",
      "threecushion",
      "carrom",
      "namecity",
      "sudoku",
      "minesweeper",
      "wordsearch",
      "jigsaw",
    ].includes(game)
  ) {
    return (
      <div style={{ flexDirection: "column" }}>
        {t("Sound Effects from")}{" "}
        <a href="https://kenney.nl/assets/impact-sounds">Kenney</a> &amp;{" "}
        <a href="https://pixabay.com/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=102855">
          Pixabay
        </a>
        {game === "wordtiles" && (
          <>
            {" "}
            {t("Words from")} ENABLE &amp;{" "}
            <a href="https://tr.wiktionary.org">Vikisözlük</a> (
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">
              CC BY-SA
            </a>
            )
          </>
        )}
      </div>
    );
  }
  if (["chess", "go", "gomoku", "fourinarow", "mangala"].includes(game)) {
    return (
      <div style={{ flexDirection: "column" }}>
        {t("Sound Effects from")}{" "}
        <a href="https://kenney.nl/assets/impact-sounds">Kenney</a>
        {game === "chess" && (
          <>
            {" "}
            {t("Pieces by")}{" "}
            <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces">
              Cburnett
            </a>{" "}
            (
            <a href="https://creativecommons.org/licenses/by-sa/3.0/">
              CC BY-SA
            </a>
            )
          </>
        )}
      </div>
    );
  }
  // the cards: put down, slid, shuffled; the table clapping, or "awww"
  if (
    [
      "batak",
      "pisyedili",
      "oldmaid",
      "pisti",
      "king",
      "poker",
      "twentyone",
    ].includes(game)
  ) {
    return (
      <div style={{ flexDirection: "column" }}>
        {t("Sound Effects from")}{" "}
        <a href="https://kenney.nl/assets/casino-audio">Kenney</a>,{" "}
        <a href="https://pixabay.com/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=102855">
          Pixabay
        </a>{" "}
        &amp; <a href="https://freesound.org/s/752706/">Freesound</a>
      </div>
    );
  }
  if (game === "okey") {
    return (
      <div style={{ flexDirection: "column" }}>
        {t("Sound Effects from")}{" "}
        <a href="https://pixabay.com/?utm_source=link-attribution&utm_medium=referral&utm_campaign=music&utm_content=102855">
          Pixabay
        </a>
      </div>
    );
  }
  return null;
}

export default Credits;
