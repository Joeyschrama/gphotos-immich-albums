import { Fragment, useEffect, useState } from "react";
import { age, Album, api, Status } from "./api";

const when = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const count = (n: number) => n.toLocaleString();
const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

function session({ uploaded, signed_out_since: ended }: Status["session"]) {
  if (ended !== null && (uploaded === null || ended >= uploaded)) return "Google session: ended, upload new cookies";
  return uploaded === null ? null : `Google session: active, cookies ${age(Date.now() / 1000 - uploaded)} old`;
}

function Preview({ preview }: { preview: NonNullable<Status["preview"]> }) {
  const { albums, failed } = preview;
  const created = albums.filter((a) => a.new).length;
  const added = albums.reduce((total, a) => total + (a.add ?? 0), 0);
  const unknown = albums.some((a) => a.add === null);
  const listed = albums.filter((a) => a.new || a.add !== null); // the others may well have nothing new
  return (
    <section className="panel">
      <h2>Preview of {when(preview.time)}</h2>
      <p>
        {!albums.length
          ? "A run would change nothing."
          : `A run would create ${created} ${created === 1 ? "album" : "albums"} and add ${unknown && added ? "at least " : ""}${unknown && !added ? "an unknown number of" : count(added)} ${added === 1 ? "photo" : "photos"}.`}
        {failed > 0 && <span className="bad"> {failed} {failed === 1 ? "album" : "albums"} could not be checked.</span>}
      </p>
      {listed.length > 0 && (
        <ul className="changes">
          {listed.map((a, i) => (
            <li key={i}>
              <span>{a.title}</span>
              <span className="muted">
                {a.new ? `new album, ${count(a.matched)} photos` : `${count(a.add ?? 0)} to add`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {unknown && (
        <p className="muted">
          To see how many photos existing albums would gain, give the API key the <code>asset.read</code> permission.
        </p>
      )}
    </section>
  );
}

export function StatusPage({ status, refresh }: { status: Status; refresh: () => void }) {
  const [error, setError] = useState("");
  const [albums, setAlbums] = useState<Album[]>([]);
  const { last_run: last, running } = status;
  useEffect(() => { api<Album[]>("/albums").then(setAlbums, () => {}); }, [running]);

  const start = (kind: "sync" | "preview") => {
    setError("");
    api("/run", "POST", { kind }).then(refresh, (e: Error) => setError(e.message));
  };
  const [tone, headline] = running
    ? ["busy", running === "preview" ? "Making a preview…" : "Synchronising…"]
    : !last ? ["busy", "Not run yet"] : last.ok ? ["good", "Working"] : ["bad", "Not working"];
  const synced = albums.filter((a) => a.enabled);
  const found = synced.reduce((total, a) => total + (a.found ?? 0), 0);
  const google = session(status.session);

  return (
    <>
      <section className={`panel hero ${tone}`}>
        <h2 role="status">{headline}</h2>
        {last && !last.ok && (
          <p className="bad">
            {last.error} {last.signed_out && <a href="#settings">Upload new cookies</a>}
          </p>
        )}
        <div className="route">
          <div>
            <strong>{count(synced.length)}</strong>
            <span>albums from Google Photos</span>
          </div>
          <div className={running ? "line moving" : "line"} aria-hidden="true" />
          <div>
            <strong>{count(found)}</strong>
            <span>album photos matched in Immich</span>
          </div>
        </div>
        <div className="foot">
          <p className="muted">
            Last run: {last ? when(last.time) : "never"}
            <br />
            Next run: {status.next_run && status.configured ? when(status.next_run) : "not planned"}
            {google && <><br />{google}</>}
          </p>
          <div className="row">
            <button disabled={!status.configured || !!running} onClick={() => start("preview")}
              title="Shows what a run would do, without changing anything">
              Preview
            </button>
            <button className="primary" disabled={!status.configured || !!running} onClick={() => start("sync")}>
              Sync now
            </button>
          </div>
        </div>
        <p role="alert" className="bad">{error}</p>
      </section>
      {status.preview && !running && <Preview preview={status.preview} />}
      <section className="panel">
        <h2>Recent messages</h2>
        {status.messages.length === 0 && <p className="muted">Nothing since the last restart.</p>}
        <ul className="messages">
          {status.messages.map((m, i) => (
            <Fragment key={i}>
              {(i === 0 || day(m.time) !== day(status.messages[i - 1].time)) && <li className="day">{day(m.time)}</li>}
              <li className={m.level === "INFO" ? "" : "bad"}>
                <time>{new Date(m.time * 1000).toLocaleTimeString()}</time>
                <span>{m.text}</span>
              </li>
            </Fragment>
          ))}
        </ul>
      </section>
    </>
  );
}
