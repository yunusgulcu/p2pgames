import { useEffect, useState } from "react";
import { useRouteError } from "react-router-dom";
import Trouble from "./Components/Trouble";
import { t } from "./i18n";
import { sendError } from "./reported";

// a page that broke, or isn't there
export default function ErrorPage() {
  const error = useRouteError();
  // a route that doesn't exist reaches here as a 404 response, not as no
  // error, and isn't a crash
  const missing = !error || error.status === 404;
  const [told, setTold] = useState();
  // a crash caught here never reaches the page's error handler
  useEffect(() => {
    if (missing) return;
    console.error(error);
    sendError(error).then(setTold);
  }, [error, missing]);
  const home = <a href="/">{t("New room")}</a>;
  if (missing) return <Trouble title="There's no page here">{home}</Trouble>;
  return (
    <Trouble
      title="Something went wrong"
      says="Try again, or open a new room"
      told={told}
      error={error}
    >
      <button onClick={() => location.reload()}>{t("Try again")}</button>
      {home}
    </Trouble>
  );
}
