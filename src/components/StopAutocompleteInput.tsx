import {Loader2, MapPin, Navigation, X} from 'lucide-react';
import {useEffect, useId, useRef, useState} from 'react';
import {searchBusStops} from '../services/transitApi';
import type {StopPlace} from '../types/transit';

interface StopAutocompleteInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSelectPlace?: (place: StopPlace) => void;
  placeholder?: string;
  required?: boolean;
  icon?: 'origin' | 'destination' | 'stop';
}

export function StopAutocompleteInput({
  label,
  value,
  onChange,
  onSelectPlace,
  placeholder = 'Type a Chennai stop or area (e.g. Adyar)',
  required = false,
  icon = 'stop',
}: StopAutocompleteInputProps) {
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [suggestions, setSuggestions] = useState<StopPlace[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = value.trim();
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    if (!focused || trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    // Do not search stops API if user typed raw coordinates like "13.00,80.25"
    if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(trimmed)) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await searchBusStops(trimmed, controller.signal);
        setSuggestions(res.places.slice(0, 7));
        setIsOpen(true);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, focused]);

  const handleSelect = (place: StopPlace) => {
    skipNextFetchRef.current = true;
    const nextVal = place.stop_ids.length > 0 ? place.name : place.name;
    onChange(nextVal);
    setIsOpen(false);
    setSuggestions([]);
    onSelectPlace?.(place);
  };

  const IconComponent = icon === 'origin' ? Navigation : MapPin;

  return (
    <div ref={containerRef} className="relative w-full">
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-xs font-semibold text-slate-700"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <IconComponent
          className={`pointer-events-none absolute left-3.5 h-4 w-4 ${
            icon === 'origin'
              ? 'text-blue-600'
              : icon === 'destination'
              ? 'text-[#0B1F3A]'
              : 'text-slate-400'
          }`}
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          value={value}
          required={required}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => {
            setFocused(true);
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            if (e.target.value.trim().length >= 2) {
              setFocused(true);
            }
          }}
          className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        {isLoading ? (
          <Loader2
            className="absolute right-3 h-4 w-4 animate-spin text-blue-600"
            aria-hidden="true"
          />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              skipNextFetchRef.current = true;
              onChange('');
              setSuggestions([]);
              setIsOpen(false);
            }}
            aria-label={`Clear ${label}`}
            className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
        >
          {suggestions.map((place, idx) => (
            <li key={`${place.name}-${place.lat}-${place.lon}-${idx}`}>
              <button
                type="button"
                onClick={() => handleSelect(place)}
                className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {place.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span>{place.kind === 'landmark' ? 'Landmark' : 'Bus Stop'}</span>
                    {place.stop_ids.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">
                          {place.stop_ids.slice(0, 2).join(', ')}
                          {place.stop_ids.length > 2 ? ` +${place.stop_ids.length - 2}` : ''}
                        </span>
                      </>
                    )}
                    {typeof place.trips_a_day === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{place.trips_a_day.toLocaleString()} trips/day</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
