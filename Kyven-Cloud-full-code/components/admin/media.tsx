"use client";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import { Images, Upload, X } from "lucide-react";
type Asset = { id: string; label: string; created: string };
export async function upload(f: File) {
  if (f.size > 4000000) throw Error("Use an image under 4 MB.");
  const res = await fetch("/api/media?label=" + encodeURIComponent(f.name), {
    method: "POST",
    body: f,
  });
  if (!res.ok)
    throw Error("Could not upload. Check permissions and file format.");
  return (await res.json()).url as string;
}
export function Picker({ onSelect }: { onSelect: (url: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [show, toggle] = useState(false);
  return (
    <>
      <button
        className="additem"
        type="button"
        onClick={() => {
          toggle(true);
          requestAnimationFrame(() => ref.current?.showModal());
        }}
      >
        <Images size={16} />
        Choose from library
      </button>
      {show &&
        createPortal(
          <dialog className="mediapick" ref={ref} onClose={() => toggle(false)}>
            <div className="row">
              <h3>Media library</h3>
              <button
                aria-label="Close library"
                onClick={() => ref.current?.close()}
              >
                <X />
              </button>
            </div>
            {show && (
              <Library
                onSelect={(url) => {
                  onSelect(url);
                  ref.current?.close();
                }}
              />
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
export function Library({ onSelect }: { onSelect?: (url: string) => void }) {
  const [q, query] = useState(""),
    [archived, filter] = useState(false),
    [page, go] = useState(0),
    [result, setResult] = useState<{ rows: Asset[]; total: number }>(),
    [busy, wait] = useState(false),
    [msg, note] = useState(""),
    [revision, bump] = useState(0),
    [error, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(
      "/api/media?" +
        new URLSearchParams({
          q,
          page: String(page),
          archived: archived ? "1" : "0",
        }),
      { signal: ctrl.signal },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (!ctrl.signal.aborted) setResult(d);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [revision, q, archived, page]);
  function reload(p = 0) {
    setResult(undefined);
    fail(false);
    go(p);
    bump((n) => n + 1);
  }
  async function change(
    data: File | { id: string; label?: string; archived?: boolean },
  ) {
    wait(true);
    note("");
    try {
      if (data instanceof File) {
        await upload(data);
        filter(false);
        query("");
      } else {
        const res = await fetch("/api/media", {
          method: "PATCH",
          body: JSON.stringify(data),
        });
        if (!res.ok) throw Error("Update failed. Check name and permissions.");
      }
      note("Library updated.");
      reload();
    } catch (e) {
      note(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="library">
      <div className="row">
        <form
          className="flex gap-2 items-center"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            query(String(new FormData(e.currentTarget).get("q")));
            reload();
          }}
        >
          <input name="q" aria-label="Image name" placeholder="Find images…" />
          <button>Search</button>
        </form>
        {!onSelect && (
          <>
            <button
              onClick={() => {
                filter(!archived);
                reload();
              }}
            >
              {archived ? "Active images" : "Archived images"}
            </button>
            <label className="upload">
              <Upload size={16} />
              Upload image
              <input
                hidden
                type="file"
                disabled={busy}
                accept="image/jpeg,image/webp,image/png"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void change(f);
                  e.target.value = "";
                }}
              />
            </label>
          </>
        )}
      </div>
      <p>
        Public website images only. Archiving removes an image from the picker,
        not existing links.
      </p>
      <small role="status">{busy ? "Working…" : msg}</small>
      {error ? (
        <button onClick={() => reload()}>Loading failed · Retry</button>
      ) : !result ? (
        <p>Loading images…</p>
      ) : (
        <>
          <div className="mediatiles">
            {result.rows.map((x) => (
              <article key={x.id}>
                <Image
                  src={"/media/" + x.id}
                  alt={x.label}
                  width={200}
                  height={130}
                  unoptimized
                />
                <b>{x.label}</b>
                <p>{x.created.slice(0, 10)}</p>
                {onSelect ? (
                  <button onClick={() => onSelect("/media/" + x.id)}>
                    Use image
                  </button>
                ) : (
                  <div className="row">
                    <button
                      disabled={busy}
                      onClick={() => {
                        const label = prompt("Image name", x.label)?.trim();
                        if (label) void change({ id: x.id, label });
                      }}
                    >
                      Rename
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          archived ||
                          confirm(
                            "Archive this image? Existing links will still work.",
                          )
                        )
                          void change({ id: x.id, archived: !archived });
                      }}
                    >
                      {archived ? "Restore" : "Archive"}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
          {!result.rows.length && <p>No images found.</p>}
          <div className="row">
            <small>{result.total} images</small>
            {page > 0 && (
              <button onClick={() => reload(page - 1)}>Previous</button>
            )}
            {result.total > (page + 1) * 12 && (
              <button onClick={() => reload(page + 1)}>Next</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
