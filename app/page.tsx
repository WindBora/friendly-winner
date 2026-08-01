"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type FormEvent
} from "react";
import { parseCsvCandidates } from "@/lib/csv";
import {
  generateTotp,
  normalizeSecret,
  otpIdentity,
  parseOtpInput,
  type OtpEntryInput
} from "@/lib/otp";

type Entry = OtpEntryInput & { id: string };
type ActiveMode = "single" | "bulk";

function makeId(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function formatCode(code: string): string {
  const splitAt = Math.ceil(code.length / 2);
  return code.slice(0, splitAt) + " " + code.slice(splitAt);
}

function OtpCard({
  entry,
  code,
  now,
  copied,
  onCopy,
  onRemove
}: {
  entry: Entry;
  code?: string;
  now: number;
  copied: boolean;
  onCopy: () => void;
  onRemove: () => void;
}) {
  const elapsed = (now / 1000) % entry.period;
  const secondsLeft = Math.ceil(entry.period - elapsed);
  const remainingRatio = (entry.period - elapsed) / entry.period;
  const ringStyle = {
    "--ring-angle": remainingRatio * 360 + "deg"
  } as CSSProperties;

  return (
    <article className="otp-card">
      <div className="card-topline">
        <div className="account-details">
          <h3>{entry.name}</h3>
          <p>
            {entry.issuer ? entry.issuer + " · " : ""}
            {entry.digits} digits · {entry.period}s
          </p>
        </div>
        <div
          className="countdown-ring"
          style={ringStyle}
          aria-label={secondsLeft + " seconds until this code refreshes"}
          title={secondsLeft + " seconds remaining"}
        >
          <span>{secondsLeft}</span>
        </div>
      </div>

      <button
        className="code-button"
        type="button"
        onClick={onCopy}
        disabled={!code}
        aria-label={"Copy the code for " + entry.name}
      >
        <span className="otp-code">{code ? formatCode(code) : "··· ···"}</span>
        <span className="copy-state">{copied ? "Copied" : "Copy code"}</span>
      </button>

      <div className="card-footer">
        <span>{entry.algorithm.replace("-", "")} TOTP</span>
        <button type="button" className="remove-button" onClick={onRemove}>
          Remove
        </button>
      </div>
    </article>
  );
}

function OneTimePreview({
  entry,
  code,
  now,
  copied,
  onCopy
}: {
  entry: OtpEntryInput;
  code: string;
  now: number;
  copied: boolean;
  onCopy: () => void;
}) {
  const elapsed = (now / 1000) % entry.period;
  const secondsLeft = Math.ceil(entry.period - elapsed);
  const remainingRatio = (entry.period - elapsed) / entry.period;
  const ringStyle = {
    "--ring-angle": remainingRatio * 360 + "deg"
  } as CSSProperties;

  return (
    <section
      className="one-time-preview"
      aria-label="One-time code preview"
    >
      <div className="preview-heading">
        <span>One-time preview</span>
        <small>Not added</small>
      </div>
      <div className="preview-content">
        <button
          type="button"
          className="preview-copy-button"
          onClick={onCopy}
          disabled={!code}
          aria-label="Copy this one-time code without adding it"
        >
          <code>{code ? formatCode(code) : "··· ···"}</code>
          <span>{copied ? "Copied" : "Copy code"}</span>
        </button>
        <div
          className="countdown-ring"
          style={ringStyle}
          aria-label={secondsLeft + " seconds until this preview refreshes"}
          title={secondsLeft + " seconds remaining"}
        >
          <span>{secondsLeft}</span>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [mode, setMode] = useState<ActiveMode>("single");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [singleError, setSingleError] = useState("");
  const [csvText, setCsvText] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState("");
  const [previewCode, setPreviewCode] = useState("");
  const [previewCopied, setPreviewCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const counterKey = useMemo(
    () =>
      entries
        .map(
          (entry) =>
            entry.id + ":" + Math.floor(now / 1000 / entry.period).toString()
        )
        .join("|"),
    [entries, now]
  );

  const previewEntry = useMemo(() => {
    const rawSecret = secret.trim();
    if (!rawSecret) return null;

    const isOtpAuthUrl = rawSecret.toLowerCase().startsWith("otpauth://");
    if (!isOtpAuthUrl && normalizeSecret(rawSecret).length < 8) return null;

    try {
      return parseOtpInput(rawSecret, name);
    } catch {
      return null;
    }
  }, [name, secret]);

  const previewCounterKey = previewEntry
    ? otpIdentity(previewEntry) +
      ":" +
      Math.floor(now / 1000 / previewEntry.period).toString()
    : "";

  const visibleEntries = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return entries;

    return entries.filter((entry) =>
      [entry.name, entry.issuer]
        .filter(Boolean)
        .some((value) => value?.toLocaleLowerCase().includes(query))
    );
  }, [entries, searchQuery]);

  useEffect(() => {
    let cancelled = false;

    Promise.all(
      entries.map(async (entry) => [entry.id, await generateTotp(entry)] as const)
    )
      .then((generated) => {
        if (!cancelled) setCodes(Object.fromEntries(generated));
      })
      .catch(() => {
        if (!cancelled) setCodes({});
      });

    return () => {
      cancelled = true;
    };
  }, [counterKey, entries]);

  useEffect(() => {
    let cancelled = false;

    if (!previewEntry) {
      setPreviewCode("");
      return;
    }

    generateTotp(previewEntry)
      .then((generated) => {
        if (!cancelled) setPreviewCode(generated);
      })
      .catch(() => {
        if (!cancelled) setPreviewCode("");
      });

    return () => {
      cancelled = true;
    };
  }, [previewCounterKey, previewEntry]);

  const addSingle = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSingleError("");

    try {
      const parsed = parseOtpInput(secret, name);
      const identity = otpIdentity(parsed);

      if (entries.some((entry) => otpIdentity(entry) === identity)) {
        throw new Error("That authenticator secret is already in the list.");
      }

      setEntries((current) => [{ ...parsed, id: makeId() }, ...current]);
      setSearchQuery("");
      setName("");
      setSecret("");
      setShowSecret(false);
    } catch (error) {
      setSingleError(
        error instanceof Error ? error.message : "The secret could not be added."
      );
    }
  };

  const importCsv = () => {
    setBulkError("");
    setBulkMessage("");

    try {
      const candidates = parseCsvCandidates(csvText);
      const known = new Set(entries.map(otpIdentity));
      const imported: Entry[] = [];
      const problems: string[] = [];
      let duplicateCount = 0;

      for (const [index, candidate] of candidates.entries()) {
        try {
          const parsed = parseOtpInput(
            candidate.secret,
            candidate.name || "Authenticator " + (index + 1)
          );
          const identity = otpIdentity(parsed);

          if (known.has(identity)) {
            duplicateCount += 1;
            continue;
          }

          known.add(identity);
          imported.push({ ...parsed, id: makeId() });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Invalid secret.";
          problems.push("Line " + candidate.line + ": " + message);
        }
      }

      if (imported.length === 0) {
        const duplicateMessage =
          duplicateCount > 0 ? " All valid secrets were already added." : "";
        throw new Error(
          (problems[0] || "No valid authenticator secrets were found.") +
            duplicateMessage
        );
      }

      setEntries((current) => [...imported, ...current]);
      setSearchQuery("");
      const summary = [
        "Added " + imported.length + (imported.length === 1 ? " code" : " codes"),
        duplicateCount
          ? "skipped " +
            duplicateCount +
            (duplicateCount === 1 ? " duplicate" : " duplicates")
          : "",
        problems.length
          ? "skipped " +
            problems.length +
            (problems.length === 1 ? " invalid row" : " invalid rows")
          : ""
      ].filter(Boolean);

      setBulkMessage(summary.join(" · ") + ".");
      setBulkError(problems.slice(0, 2).join(" "));
    } catch (error) {
      setBulkError(
        error instanceof Error ? error.message : "The CSV could not be imported."
      );
    }
  };

  const loadFile = async (file?: File) => {
    if (!file) return;
    setBulkError("");
    setBulkMessage("");

    try {
      const text = await file.text();
      setCsvText(text);
      setBulkMessage("Loaded " + file.name + ". Review it, then select Import codes.");
    } catch {
      setBulkError("That file could not be read.");
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    void loadFile(event.dataTransfer.files[0]);
  };

  const copyCode = async (entry: Entry) => {
    const code = codes[entry.id];
    if (!code) return;

    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(entry.id);
      window.setTimeout(() => setCopiedId(""), 1500);
    } catch {
      setCopiedId("");
    }
  };

  const copyPreviewCode = async () => {
    if (!previewCode) return;

    try {
      await navigator.clipboard.writeText(previewCode);
      setPreviewCopied(true);
      window.setTimeout(() => setPreviewCopied(false), 1500);
    } catch {
      setPreviewCopied(false);
    }
  };

  const removeEntry = (id: string) => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setCodes((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="LocalOTP home">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <span>LocalOTP</span>
        </a>
        <div className="privacy-badge">
          <span aria-hidden="true" />
          Offline after load
        </div>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow">Private by design</div>
        <h1>
          Your 2FA codes,
          <br />
          <em>without a middleman.</em>
        </h1>
        <p>
          Add one authenticator secret or import a CSV. Codes are calculated in
          this tab and your secrets never leave this device.
        </p>
        <div className="trust-list" aria-label="Privacy properties">
          <span>Nothing uploaded</span>
          <span>Memory only</span>
          <span>RFC 6238</span>
        </div>
      </section>

      <section className="workspace" aria-label="TOTP generator">
        <div className="input-panel">
          <div className="panel-heading">
            <div>
              <span className="step-label">Step 01</span>
              <h2>Add your secrets</h2>
            </div>
            <span className="local-label">Stays local</span>
          </div>

          <div className="mode-tabs" role="tablist" aria-label="Secret input mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "single"}
              className={mode === "single" ? "active" : ""}
              onClick={() => setMode("single")}
            >
              Single secret
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "bulk"}
              className={mode === "bulk" ? "active" : ""}
              onClick={() => setMode("bulk")}
            >
              CSV import
            </button>
          </div>

          {mode === "single" ? (
            <form className="single-form" onSubmit={addSingle}>
              <label>
                Name <span>optional</span>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setSingleError("");
                  }}
                  type="text"
                  placeholder="GitHub — work"
                  autoComplete="off"
                />
              </label>
              <label>
                Base32 secret or otpauth URL
                <span className="secret-input">
                  <input
                    value={secret}
                    onChange={(event) => {
                      setSecret(event.target.value);
                      setSingleError("");
                      setPreviewCopied(false);
                    }}
                    type={showSecret ? "text" : "password"}
                    placeholder="JBSW Y3DP EHPK 3PXP"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((current) => !current)}
                    aria-label={showSecret ? "Hide secret" : "Show secret"}
                  >
                    {showSecret ? "Hide" : "Show"}
                  </button>
                </span>
              </label>
              {previewEntry ? (
                <OneTimePreview
                  entry={previewEntry}
                  code={previewCode}
                  now={now}
                  copied={previewCopied}
                  onCopy={() => void copyPreviewCode()}
                />
              ) : null}
              {singleError ? (
                <p className="form-message error" role="alert">
                  {singleError}
                </p>
              ) : null}
              <button className="primary-button" type="submit">
                Add to live codes <span aria-hidden="true">→</span>
              </button>
              <p className="input-help">
                Plain secrets use the standard 6-digit, SHA1, 30-second format.
                otpauth URLs keep their embedded settings.
              </p>
            </form>
          ) : (
            <div className="bulk-form">
              <div
                className={"file-drop " + (dragActive ? "drag-active" : "")}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragActive(true);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={(event) => void loadFile(event.target.files?.[0])}
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <strong>Drop a CSV here</strong>
                <span>or</span>
                <button type="button" onClick={() => fileInputRef.current?.click()}>
                  Choose CSV
                </button>
              </div>

              <div className="or-divider">
                <span>or paste CSV</span>
              </div>

              <label>
                CSV data
                <textarea
                  value={csvText}
                  onChange={(event) => {
                    setCsvText(event.target.value);
                    setBulkMessage("");
                    setBulkError("");
                  }}
                  rows={7}
                  placeholder={"name,secret\nGitHub,JBSWY3DPEHPK3PXP\nEmail,KRSXG5DSNFXGOIDB"}
                  spellCheck={false}
                />
              </label>
              {bulkMessage ? (
                <p className="form-message success" role="status">
                  {bulkMessage}
                </p>
              ) : null}
              {bulkError ? (
                <p className="form-message error" role="alert">
                  {bulkError}
                </p>
              ) : null}
              <button className="primary-button" type="button" onClick={importCsv}>
                Import codes <span aria-hidden="true">→</span>
              </button>
              <p className="input-help">
                Headers are optional. Use one secret per line, or{" "}
                <code>name,secret</code>. Quoted values are supported.
              </p>
            </div>
          )}
        </div>

        <div className="codes-panel">
          <div className="panel-heading">
            <div>
              <span className="step-label">Step 02</span>
              <h2>Live codes</h2>
            </div>
            <span className="code-count" aria-live="polite">
              {searchQuery.trim()
                ? visibleEntries.length + " of " + entries.length + " codes"
                : entries.length +
                  " " +
                  (entries.length === 1 ? "code" : "codes")}
            </span>
          </div>

          {entries.length > 0 ? (
            <>
              <div className="search-control">
                <span className="search-symbol" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setSearchQuery("");
                  }}
                  placeholder="Search accounts or issuers"
                  aria-label="Search added codes by account name or issuer"
                  autoComplete="off"
                  spellCheck={false}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="clear-search-button"
                    onClick={() => setSearchQuery("")}
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              {visibleEntries.length > 0 ? (
                <div className="codes-grid">
                  {visibleEntries.map((entry) => (
                    <OtpCard
                      key={entry.id}
                      entry={entry}
                      code={codes[entry.id]}
                      now={now}
                      copied={copiedId === entry.id}
                      onCopy={() => void copyCode(entry)}
                      onRemove={() => removeEntry(entry.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="no-results" role="status">
                  <h3>No matching codes</h3>
                  <p>Try another account name or issuer.</p>
                  <button type="button" onClick={() => setSearchQuery("")}>
                    Clear search
                  </button>
                </div>
              )}

              <button
                type="button"
                className="clear-button"
                onClick={() => {
                  setEntries([]);
                  setCodes({});
                  setSearchQuery("");
                }}
              >
                Clear all secrets from this tab
              </button>
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-rings" aria-hidden="true">
                <span />
              </div>
              <h3>Your codes will appear here</h3>
              <p>
                Add a secret on the left. Each code refreshes automatically, with
                its remaining time shown in the ring.
              </p>
            </div>
          )}
        </div>
      </section>

      <footer>
        <p>
          LocalOTP does not store secrets. Closing or refreshing this tab clears
          the list.
        </p>
        <span>Uses your device clock</span>
      </footer>
    </main>
  );
}
