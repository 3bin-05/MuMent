import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  createTaskCatalogLookup,
  type TaskCatalogData,
  type TaskCatalogLookup,
} from "@shared/task-catalog";

let catalogLookupPromise: Promise<TaskCatalogLookup> | null = null;

/**
 * Lazy-loads the official CSV-derived µLearn task catalog only when a submission form opens.
 */
export function loadOfficialTaskCatalog(): Promise<TaskCatalogLookup> {
  if (!catalogLookupPromise) {
    catalogLookupPromise = import("@shared/data/mulearn-task-catalog.json").then((mod) =>
      createTaskCatalogLookup((mod.default ?? mod) as TaskCatalogData)
    );
  }
  return catalogLookupPromise;
}

export interface TaskHashtagInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onValidityChange?: (isValid: boolean, canonicalHashtag: string | null) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
}

export function TaskHashtagInput({
  id,
  value,
  onChange,
  onValidityChange,
  disabled = false,
  required = true,
  placeholder = "Search e.g. #cl-react-todo",
}: TaskHashtagInputProps) {
  const autoId = useId();
  const inputId = id ?? `task-hashtag-${autoId}`;
  const listboxId = `${inputId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [catalog, setCatalog] = useState<TaskCatalogLookup | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    let active = true;
    void loadOfficialTaskCatalog()
      .then((lookup) => {
        if (active) setCatalog(lookup);
      })
      .catch(() => {
        if (active) {
          setCatalogError("Unable to load the official µLearn task catalog. Please refresh.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const trimmed = value.trim();
  const canonicalMatch = useMemo(
    () => (catalog && trimmed ? catalog.getCanonicalHashtag(trimmed) : null),
    [catalog, trimmed]
  );
  const isValid = canonicalMatch !== null;
  const showInvalid = Boolean(catalog && trimmed.length > 0 && !isValid);

  useEffect(() => {
    if (!onValidityChange) return;
    onValidityChange(isValid, canonicalMatch);
  }, [canonicalMatch, isValid, onValidityChange]);

  const suggestions = useMemo(() => {
    if (!catalog) return [];
    return catalog.searchHashtags(value, 12);
  }, [catalog, value]);

  const selectSuggestion = (tag: string) => {
    onChange(tag);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      setActiveIndex(0);
      return;
    }
    if (!open || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      selectSuggestion(suggestions[activeIndex]!);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#625B70]"
        />
        <Input
          id={inputId}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={listboxId}
          aria-invalid={showInvalid}
          autoComplete="off"
          value={value}
          disabled={disabled}
          required={required}
          placeholder={catalog ? placeholder : "Loading official µLearn tasks..."}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onBlur={() => {
            // Canonicalize casing on blur if exact match exists
            if (canonicalMatch && canonicalMatch !== value) {
              onChange(canonicalMatch);
            }
          }}
          onKeyDown={handleKeyDown}
          className={`pl-9 pr-9 font-mono text-[13px] ${
            isValid
              ? "border-[#15803D] focus-visible:ring-[#15803D]/20"
              : showInvalid
                ? "border-[#B91C1C] focus-visible:ring-[#B91C1C]/20"
                : ""
          }`}
        />
        {isValid && (
          <CheckCircle2
            aria-label="Valid µLearn task hashtag"
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#15803D]"
          />
        )}
        {showInvalid && (
          <AlertCircle
            aria-label="Invalid µLearn task hashtag"
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#B91C1C]"
          />
        )}
      </div>

      {open && catalog && suggestions.length > 0 && !disabled && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-60 w-full overflow-y-auto rounded-[10px] border border-[#DDD6FE] bg-white py-1 shadow-[0_12px_28px_-10px_rgba(24,19,34,0.18)]"
        >
          {suggestions.map((tag, idx) => {
            const isActive = idx === activeIndex;
            const isSelected = canonicalMatch === tag;
            return (
              <li
                key={tag}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectSuggestion(tag);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex cursor-pointer items-center justify-between px-3 py-2 font-mono text-[12.5px] transition-colors ${
                  isActive
                    ? "bg-[#F0E8FC] text-[#6D28D9]"
                    : isSelected
                      ? "bg-[#F9F7FD] font-semibold text-[#15803D]"
                      : "text-[#181322] hover:bg-[#F7F5FC]"
                }`}
              >
                <span className="truncate">{tag}</span>
                {isSelected && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {catalogError ? (
        <p role="alert" className="text-xs text-[#B91C1C]">
          {catalogError}
        </p>
      ) : isValid ? (
        <p className="text-xs font-medium text-[#15803D]">Valid µLearn task hashtag.</p>
      ) : showInvalid ? (
        <p role="alert" className="text-xs leading-snug text-[#B91C1C]">
          Invalid µLearn task hashtag. Select a valid task hashtag from the official µLearn task
          list.
        </p>
      ) : (
        <p className="text-[11.5px] text-[#625B70]">
          {catalog
            ? `Search from ${catalog.count} official µLearn task hashtags.`
            : "Preparing official µLearn task catalog..."}
        </p>
      )}
    </div>
  );
}
