import { useId, useRef, useState } from "react";
import * as Y from "yjs";
import { Check, ExternalLink, FilePlus, Plus, X } from "lucide-react";
import { convertFileSrc, isTauri } from "@tauri-apps/api/core";
import type {
  Block,
  DatabaseCellValue,
  DatabasePropertyDefinition,
} from "@/types";
import { useBlockStore } from "@/stores/block-store";
import {
  cellValue,
  COMPUTED_TYPES,
  displayValue,
  optionsFor,
  rowProperties,
  stringValues,
} from "@/lib/database-model";
import {
  parseDatabaseFile,
  runRowActions,
  setDatabaseCell,
  setDatabaseSchema,
} from "@/lib/database-engine";
import { saveAsset } from "@/lib/tauri-bridge";
import { motionConfirm } from "@/components/ui/modal";
import { CommitInput, DatabasePopover, DatabaseSearch } from "./controls";
import { formulaResultType } from "@/lib/database-formula";
export function safeFileUrl(value: string): string {
  try {
    const url = new URL(value);
    return ["http:", "https:", "asset:", "tauri:"].includes(url.protocol) ||
      /^data:(image\/|application\/pdf)/.test(value)
      ? value
      : "";
  } catch {
    return "";
  }
}
export function NumericDisplay({
  value,
  property,
}: {
  value: number;
  property: DatabasePropertyDefinition;
}) {
  const ratio = Math.max(0, Math.min(1, value / (property.progressMax || 100)));
  const label = displayValue(value, property);
  return (
    <span className={`db-number db-number-${property.showAs ?? "number"}`}>
      {property.showAs === "bar" && (
        <span
          role="meter"
          aria-label={property.name}
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={property.progressMax || 100}
          className="db-progress"
        >
          <span style={{ width: `${ratio * 100}%` }} />
        </span>
      )}
      {property.showAs === "ring" && (
        <svg
          role="meter"
          aria-label={property.name}
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={property.progressMax || 100}
          viewBox="0 0 24 24"
          width="22"
          height="22"
        >
          <circle
            className="db-ring-track"
            cx="12"
            cy="12"
            r="9"
            fill="none"
            strokeWidth="3"
          />
          <circle
            className="db-ring-value"
            cx="12"
            cy="12"
            r="9"
            fill="none"
            strokeWidth="3"
            strokeDasharray={`${ratio * 56.55} 56.55`}
            transform="rotate(-90 12 12)"
          />
        </svg>
      )}
      <span>{label}</span>
    </span>
  );
}
export function DatabaseCell({
  databaseId,
  root,
  row,
  property,
  schema,
  readOnly = false,
  onConfigure,
}: {
  databaseId: string;
  root: Y.Map<unknown>;
  row: Block;
  property: DatabasePropertyDefinition;
  schema: DatabasePropertyDefinition[];
  readOnly?: boolean;
  onConfigure?: () => void;
}) {
  const blocks = useBlockStore((state) => state.blocks),
    errorId = useId();
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null),
    inFlight = useRef(false);
  const disabled = readOnly || !!property.readOnly;
  const label = `${property.name} for ${rowProperties(row).text}`;
  let value: DatabaseCellValue = null,
    calculationError = "";
  try {
    value = cellValue(row, property, schema, blocks);
  } catch (reason) {
    calculationError = String(
      reason instanceof Error ? reason.message : reason,
    );
  }
  const update = async (next: DatabaseCellValue) => {
    if (disabled || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await setDatabaseCell(databaseId, root, row.id, property.id, next);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not save this value. Try again.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const tags = (
    Array.isArray(value) ? stringValues(value) : value ? [String(value)] : []
  ).map((id) => ({
    id,
    name: property.options?.find((option) => option.id === id)?.name ?? id,
    color: property.options?.find((option) => option.id === id)?.color,
  }));
  const renderValue = () => {
    if (calculationError)
      return (
        <output
          className="db-calculation-error"
          aria-label={label}
          title={calculationError}
        >
          Error: {calculationError}
        </output>
      );
    if (
      COMPUTED_TYPES.has(property.type) ||
      (disabled && property.type !== "files")
    )
      return (
        <output
          aria-label={label}
          data-value-type={
            property.type === "formula" &&
            property.formulaReturnType &&
            property.formulaReturnType !== "auto"
              ? property.formulaReturnType
              : formulaResultType(value)
          }
        >
          {typeof value === "number" ? (
            <NumericDisplay value={value} property={property} />
          ) : typeof value === "boolean" ? (
            <span className="db-computed-checkbox">
              <Check size={13} aria-hidden="true" data-checked={value} />
              {value ? "Yes" : "No"}
            </span>
          ) : value !== null &&
            !Array.isArray(value) &&
            typeof value === "object" ? (
            <code className="db-computed-object">
              {displayValue(value, property, blocks)}
            </code>
          ) : (
            displayValue(value, property, blocks) || "—"
          )}
        </output>
      );
    if (property.type === "checkbox")
      return (
        <input
          aria-label={label}
          type="checkbox"
          checked={value === true}
          disabled={busy}
          onChange={(event) => void update(event.target.checked)}
        />
      );
    if (
      ["select", "multi_select", "status", "person", "relation"].includes(
        property.type,
      )
    ) {
      const multiple = property.type !== "select" && property.type !== "status";
      const selected = new Set(
        Array.isArray(value)
          ? stringValues(value)
          : value
            ? [String(value)]
            : [],
      );
      const choices =
        property.type === "relation"
          ? Array.from(blocks.values())
              .filter(
                (block) =>
                  block.type === "page" &&
                  block.parent_id === property.relation?.databaseId &&
                  block.workspace_id === row.workspace_id,
              )
              .map((block) => ({
                id: block.id,
                name: rowProperties(block).text || "Untitled",
                color: undefined,
              }))
          : property.type === "person"
            ? [
                ...new Set([
                  ...Array.from(blocks.values())
                    .filter(
                      (block) =>
                        block.workspace_id === row.workspace_id &&
                        block.type === "page",
                    )
                    .flatMap((block) => {
                      const props = rowProperties(block);
                      return [
                        props.createdBy,
                        ...(Array.isArray(props.cells[property.id])
                          ? (props.cells[property.id] as string[])
                          : []),
                      ];
                    })
                    .filter((name): name is string => !!name),
                  ...selected,
                ]),
              ].map((name) => ({ id: name, name, color: undefined }))
            : optionsFor(property);
      const filtered = choices.filter((option) =>
        option.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
      );
      const showTags =
        property.type === "relation"
          ? tags.map((tag) => ({
              ...tag,
              name: blocks.has(tag.id)
                ? rowProperties(blocks.get(tag.id)!).text
                : "Unavailable row",
            }))
          : tags;
      return (
        <DatabasePopover
          label={property.name}
          open={open}
          onOpenChange={(value) => {
            setOpen(value);
            setSearch("");
          }}
          trigger={
            <button
              type="button"
              className="db-cell-choice"
              aria-label={label}
              disabled={busy}
            >
              {showTags.length
                ? showTags.map((tag) => (
                    <span
                      key={tag.id}
                      className="db-tag"
                      style={
                        tag.color
                          ? {
                              backgroundColor: `color-mix(in srgb, ${tag.color} 24%, transparent)`,
                              color: "var(--color-text)",
                            }
                          : undefined
                      }
                    >
                      {tag.color && (
                        <span
                          className="db-color-dot"
                          style={{ backgroundColor: tag.color }}
                        />
                      )}
                      {tag.name}
                    </span>
                  ))
                : property.type === "relation"
                  ? "Add relation"
                  : "Empty"}
            </button>
          }
        >
          <DatabaseSearch
            label={`Search ${property.name}`}
            value={search}
            onChange={setSearch}
          />
          <div className="db-choice-list">
            {filtered.map((option) =>
              multiple ? (
                <label key={option.id} className="db-choice">
                  <input
                    type="checkbox"
                    checked={selected.has(option.id)}
                    disabled={busy}
                    onChange={(event) => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(option.id);
                      else next.delete(option.id);
                      void update([...next]);
                    }}
                  />
                  {option.color && (
                    <span
                      className="db-color-dot"
                      style={{ backgroundColor: option.color }}
                    />
                  )}
                  {option.name}
                </label>
              ) : (
                <button
                  key={option.id}
                  type="button"
                  className="db-choice"
                  onClick={() => {
                    void update(option.id);
                    setOpen(false);
                  }}
                >
                  <span className="db-option-check">
                    {selected.has(option.id) && <Check size={13} />}
                  </span>
                  <span
                    className="db-color-dot"
                    style={{ backgroundColor: option.color }}
                  />
                  {option.name}
                </button>
              ),
            )}
          </div>
          {filtered.length === 0 && (
            <p className="db-hint">
              {property.type === "relation"
                ? "No matching rows in the linked data source."
                : "No matching options."}
            </p>
          )}
          {property.type === "person" &&
            search.trim() &&
            !choices.some((option) => option.name === search.trim()) && (
              <button
                className="db-menu-row"
                type="button"
                onClick={() => {
                  void update([...selected, search.trim()]);
                  setSearch("");
                }}
              >
                <Plus size={14} />
                Add {search.trim()}
              </button>
            )}
          {["select", "multi_select", "status"].includes(property.type) &&
            search.trim() &&
            !choices.some((option) => option.name === search.trim()) && (
              <button
                className="db-menu-row"
                type="button"
                onClick={async () => {
                  const option = {
                    id: crypto.randomUUID(),
                    name: search.trim(),
                    color: "#67D4E4",
                  };
                  await setDatabaseSchema(
                    databaseId,
                    root,
                    schema.map((item) =>
                      item.id === property.id
                        ? {
                            ...item,
                            options: [...(item.options ?? []), option],
                          }
                        : item,
                    ),
                  );
                  await update(multiple ? [...selected, option.id] : option.id);
                  setSearch("");
                  if (!multiple) setOpen(false);
                }}
              >
                <Plus size={14} />
                Create “{search.trim()}”
              </button>
            )}
          {selected.size > 0 && (
            <button
              type="button"
              className="db-menu-row"
              onClick={() => {
                void update(multiple ? [] : null);
                setOpen(false);
              }}
            >
              <X size={13} />
              Clear selection
            </button>
          )}
        </DatabasePopover>
      );
    }
    if (property.type === "button")
      return (
        <button
          type="button"
          className="db-row-action"
          disabled={busy}
          onClick={async () => {
            if (!property.button?.actions.length) {
              onConfigure?.();
              return;
            }
            if (
              property.button.confirm &&
              !(await motionConfirm(
                `Run ${property.button.label || property.name} on “${rowProperties(row).text}”?`,
                "Run button actions",
              ))
            )
              return;
            if (inFlight.current) return;
            inFlight.current = true;
            setBusy(true);
            setError("");
            try {
              await runRowActions(
                databaseId,
                root,
                row.id,
                property.button.actions,
              );
            } catch (reason) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "The button could not finish.",
              );
            } finally {
              inFlight.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? "Running…" : property.button?.label || property.name}
        </button>
      );
    if (property.type === "files") {
      const files = stringValues(value);
      return (
        <div className="db-files">
          {files.map((item, index) => {
            const file = parseDatabaseFile(item);
            const src =
              "localPath" in file && typeof file.localPath === "string"
                ? convertFileSrc(file.localPath)
                : /^(data:[^,]*;base64,)/.test(file.url)
                  ? file.url
                  : safeFileUrl(file.url);
            return (
              <span key={`${item}-${index}`} className="db-file">
                {file.mime?.startsWith("image/") &&
                  !file.mime.includes("svg") &&
                  src && (
                    <img src={src} alt={file.name} width="24" height="24" />
                  )}
                <a
                  href={src || undefined}
                  target="_blank"
                  rel="noreferrer"
                  download={file.name}
                >
                  {file.name}
                </a>
                {!disabled && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Remove ${file.name}`}
                    onClick={() =>
                      void update(files.filter((_, i) => i !== index))
                    }
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            );
          })}
          {!disabled && (
            <>
              <button
                type="button"
                disabled={busy}
                aria-label={`Attach files to ${rowProperties(row).text}`}
                onClick={() => fileRef.current?.click()}
              >
                <FilePlus size={14} />
                {busy ? "Saving…" : "Attach"}
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="sr-only"
                aria-label={label}
                onChange={async (event) => {
                  const picked = Array.from(event.target.files ?? []);
                  if (!picked.length) return;
                  setBusy(true);
                  setError("");
                  try {
                    const added: string[] = [];
                    for (const file of picked) {
                      if (file.size > 20 * 1024 * 1024)
                        throw new Error("Choose files smaller than 20 MB.");
                      if (isTauri()) {
                        const asset = await saveAsset({
                          workspaceId: row.workspace_id,
                          blockId: row.id,
                          fileName: file.name,
                          contentType: file.type || "application/octet-stream",
                          data: Array.from(
                            new Uint8Array(await file.arrayBuffer()),
                          ),
                        });
                        added.push(
                          JSON.stringify({
                            name: file.name,
                            localPath: asset.local_path,
                            url: "",
                            mime: file.type,
                          }),
                        );
                      } else {
                        const url = await new Promise<string>(
                          (resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () =>
                              resolve(String(reader.result));
                            reader.onerror = reject;
                            reader.readAsDataURL(file);
                          },
                        );
                        added.push(
                          JSON.stringify({
                            name: file.name,
                            url,
                            mime: file.type,
                          }),
                        );
                      }
                    }
                    await update([...files, ...added]);
                  } catch (reason) {
                    setError(
                      reason instanceof Error
                        ? reason.message
                        : "Unable to attach these files.",
                    );
                  } finally {
                    setBusy(false);
                    if (fileRef.current) fileRef.current.value = "";
                  }
                }}
              />
            </>
          )}
        </div>
      );
    }
    if (
      property.type === "number" &&
      typeof value === "number" &&
      ((property.showAs && property.showAs !== "number") ||
        (property.numberFormat && property.numberFormat !== "number") ||
        property.decimals != null)
    ) {
      return (
        <DatabasePopover
          label={`Edit ${property.name}`}
          open={open}
          onOpenChange={setOpen}
          trigger={
            <button
              type="button"
              className="db-cell-choice"
              aria-label={label}
              disabled={busy}
            >
              <NumericDisplay value={value} property={property} />
            </button>
          }
        >
          <p className="db-field-label">{property.name}</p>
          <CommitInput
            autoFocus
            aria-label={label}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            type="number"
            step="any"
            value={String(value)}
            onCommit={(next) => {
              if (next && !Number.isFinite(Number(next)))
                setError("Enter a valid number.");
              else void update(next === "" ? null : Number(next));
            }}
          />
          <button
            type="button"
            className="db-menu-row"
            onClick={() => setOpen(false)}
          >
            Done
          </button>
        </DatabasePopover>
      );
    }
    return (
      <div className="db-text-cell">
        <CommitInput
          aria-label={label}
          type={
            property.type === "number"
              ? "number"
              : property.type === "date"
                ? "date"
                : property.type === "email"
                  ? "email"
                  : property.type === "phone"
                    ? "tel"
                    : "text"
          }
          step={property.type === "number" ? "any" : undefined}
          value={value == null ? "" : String(value)}
          placeholder={
            property.type === "place" ? "Address or place" : undefined
          }
          readOnly={busy}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          onCommit={(next) => {
            if (property.type === "number") {
              if (next && !Number.isFinite(Number(next))) {
                setError("Enter a valid number.");
                return;
              }
              void update(next === "" ? null : Number(next));
            } else if (
              property.type === "email" &&
              next &&
              !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)
            )
              setError("Enter a valid email address.");
            else if (property.type === "url" && next) {
              try {
                const url = new URL(
                  /^[a-z][a-z0-9+.-]*:/i.test(next) ? next : `https://${next}`,
                );
                if (!["https:", "http:"].includes(url.protocol))
                  throw new Error();
                void update(url.href);
              } catch {
                setError("Enter an http or https URL.");
              }
            } else void update(next || null);
          }}
        />
        {["url", "email", "phone"].includes(property.type) &&
          typeof value === "string" &&
          value && (
            <a
              aria-label={`Open ${property.name}`}
              href={
                property.type === "email"
                  ? `mailto:${encodeURIComponent(value)}`
                  : property.type === "phone"
                    ? `tel:${value.replace(/[^+\d]/g, "")}`
                    : safeFileUrl(value) || undefined
              }
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={12} />
            </a>
          )}
      </div>
    );
  };
  return (
    <div
      className="db-cell"
      data-wrap={property.wrap !== false}
      aria-busy={busy}
    >
      {renderValue()}
      {error && (
        <p id={errorId} className="db-cell-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
