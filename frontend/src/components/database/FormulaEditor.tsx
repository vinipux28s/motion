import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  Block,
  DatabaseCellValue,
  DatabaseFormulaReturnType,
  DatabasePropertyDefinition,
} from "@/types";
import {
  cellValue,
  displayValue,
  formulaPropertyResolver,
  rowProperties,
} from "@/lib/database-model";
import { formulaResultType } from "@/lib/database-formula";
import {
  formulaSuggestions,
  type FormulaSuggestion,
} from "@/lib/database-formula-completion";
import { DatabaseField, DatabaseSelect } from "./controls";

export const FORMULA_TYPE_LABELS = {
  auto: "Auto-detect",
  number: "Number",
  text: "Text",
  boolean: "Checkbox",
  date: "Date",
  list: "List",
  object: "Object",
  empty: "Empty",
};

export function FormulaEditor({
  property,
  schema,
  rows,
  blocks,
  onPatch,
}: {
  property: DatabasePropertyDefinition;
  schema: DatabasePropertyDefinition[];
  rows: Block[];
  blocks: Map<string, Block>;
  onPatch: (changes: Partial<DatabasePropertyDefinition>) => Promise<void>;
}) {
  const expression = property.formula ?? "";
  const [rowId, setRowId] = useState(rows[0]?.id ?? "");
  const row = rows.find((row) => row.id === rowId) ?? rows[0];
  const [caret, setCaret] = useState(expression.length);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [composing, setComposing] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const suggestions = useMemo(
    () =>
      formulaSuggestions(
        expression,
        caret,
        [
          "Name",
          ...schema
            .filter((item) => item.id !== property.id)
            .map((item) => item.name),
        ],
        formulaPropertyResolver(
          row,
          property,
          schema,
          blocks,
          new Set([`${row?.id}:${property.id}`]),
          true,
        ),
      ),
    [expression, caret, row, property, schema, blocks],
  );
  const open = focused && !dismissed && !composing && suggestions.length > 0;
  const activeIndex = Math.min(active, suggestions.length - 1);
  useEffect(() => {
    setActive(0);
  }, [expression, caret, row?.id]);
  useEffect(() => {
    if (open)
      popup.current
        ?.querySelector<HTMLElement>("[aria-selected=true]")
        ?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);
  let value: DatabaseCellValue = null,
    error = "";
  if (row)
    try {
      value = cellValue(row, property, schema, blocks);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Invalid formula";
    }
  const type =
    property.formulaReturnType && property.formulaReturnType !== "auto"
      ? property.formulaReturnType
      : formulaResultType(value);
  const accept = (suggestion: FormulaSuggestion) => {
    const next =
      expression.slice(0, suggestion.start) +
      suggestion.insert +
      expression.slice(suggestion.end);
    const position = suggestion.start + suggestion.insert.length;
    void onPatch({ formula: next });
    setCaret(position);
    setDismissed(true);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
    });
  };
  return (
    <section className="db-settings-section db-formula-editor">
      <DatabaseField
        label="Return type"
        hint="Auto-detect preserves the calculated value. A chosen type checks each row and shows mismatches as errors."
      >
        <DatabaseSelect
          label="Formula return type"
          value={property.formulaReturnType ?? "auto"}
          options={(
            Object.keys(
              FORMULA_TYPE_LABELS,
            ) as (keyof typeof FORMULA_TYPE_LABELS)[]
          )
            .filter((type) => type !== "empty")
            .map((type) => ({ value: type, label: FORMULA_TYPE_LABELS[type] }))}
          onChange={(value) =>
            void onPatch({
              formulaReturnType: value as DatabaseFormulaReturnType,
            })
          }
        />
      </DatabaseField>
      <label className="db-field" htmlFor={`${id}-input`}>
        <span className="db-field-label">Edit formula</span>
      </label>
      <textarea
        ref={input}
        id={`${id}-input`}
        aria-label="Formula expression"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? `${id}-suggestions` : undefined}
        aria-activedescendant={
          open ? `${id}-suggestion-${activeIndex}` : undefined
        }
        aria-describedby={`${id}-hint ${id}-preview`}
        aria-invalid={!!error}
        className="db-formula-input resize-none"
        spellCheck={false}
        rows={5}
        value={expression}
        placeholder={'prop("Projects").first().Budget'}
        onFocus={() => {
          setFocused(true);
          setCaret(input.current?.selectionStart ?? expression.length);
        }}
        onBlur={() => setFocused(false)}
        onSelect={(event) => {
          const next = event.currentTarget.selectionStart;
          if (next !== caret) {
            setCaret(next);
            setDismissed(false);
          }
        }}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onChange={(event) => {
          setCaret(event.currentTarget.selectionStart);
          setDismissed(false);
          void onPatch({ formula: event.currentTarget.value });
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.ctrlKey && event.code === "Space") {
            event.preventDefault();
            event.stopPropagation();
            setDismissed(false);
            return;
          }
          if (!open) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setDismissed(true);
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            event.stopPropagation();
            setActive(
              (index) =>
                (index +
                  (event.key === "ArrowDown" ? 1 : -1) +
                  suggestions.length) %
                suggestions.length,
            );
          } else if (
            (event.key === "Enter" && !event.shiftKey) ||
            event.key === "Tab"
          ) {
            event.preventDefault();
            event.stopPropagation();
            accept(suggestions[activeIndex]);
          }
        }}
      />
      {open && (
        <div
          ref={popup}
          id={`${id}-suggestions`}
          className="db-formula-suggestions"
          role="listbox"
          aria-label="Formula suggestions"
        >
          {suggestions.map((suggestion, index) => (
            <button
              key={suggestion.id}
              id={`${id}-suggestion-${index}`}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              tabIndex={-1}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={(event) => {
                if (event.movementX || event.movementY) setActive(index);
              }}
              onClick={() => accept(suggestion)}
            >
              <span>{suggestion.label}</span>
              <small>{suggestion.detail}</small>
            </button>
          ))}
        </div>
      )}
      <p id={`${id}-hint`} className="db-hint">
        Type a property name or use . for fields and methods. ↑ ↓ to navigate,
        Enter or Tab to insert, Escape to dismiss. Ctrl+Space reopens
        suggestions.
      </p>
      {rows.length > 0 && (
        <DatabaseField label="Preview row">
          <DatabaseSelect
            label="Formula preview row"
            value={row?.id ?? ""}
            options={rows.map((row) => ({
              value: row.id,
              label: rowProperties(row).text || "Untitled",
            }))}
            onChange={setRowId}
          />
        </DatabaseField>
      )}
      <div
        id={`${id}-preview`}
        className="db-formula-preview"
        role="status"
        aria-label="Formula preview"
        data-result-type={type}
      >
        <span className="db-formula-result-type">
          {FORMULA_TYPE_LABELS[type]}
        </span>
        <span>
          {error
            ? `Error: ${error}`
            : row
              ? `Preview: ${displayValue(value, property, blocks) || "Empty"}`
              : "Add a row to preview this formula."}
        </span>
      </div>
      <details className="db-formula-help">
        <summary>Formula reference</summary>
        <p>
          Use prop("Name") or prop("Property name") for fields. Objects support
          .field and ["Field name"]. Related records expose their fields and
          .prop("Field name").
        </p>
        <code>
          {'prop("Projects").filter(current.Budget > 0).map(current.Name)'}
        </code>
        <p>
          Use current and index inside map, filter, find, some, and every.
          Create objects with {`{ name: prop("Name"), hours: 3 }`}. Results
          retain text, numbers, checkboxes, dates, lists, and objects.
        </p>
        <p>
          Numbers: abs, round, ceil, floor, min, max, sum, average, sqrt, pow,
          mod. Text: concat, contains, startsWith, endsWith, lower, upper, trim,
          slice, replace, replaceAll, split. Lists: join, first, last, at,
          unique, sort, reverse, flat, length. Objects: keys, values. Dates:
          now, today, parseDate, formatDate, dateAdd, dateSubtract, dateBetween,
          year, month, day, timestamp. Use lazy if/ifs for conditional values.
          Formulas cannot run scripts.
        </p>
      </details>
    </section>
  );
}
