'use client';

import React, { useMemo, useEffect, useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Search, ChevronDown } from 'lucide-react';
import { Venue } from '@/types';
import { parseDateFromFormat } from '@/lib/filters/date-utils';
import { useVenueData } from '@/contexts/VenueDataContext';
import { getCityDateString } from '@/lib/city-date';
import SignInButton from '@/components/auth/SignInButton';
import UserMenu from '@/components/auth/UserMenu';
import ThemeToggle from './ThemeToggle';

// ===========================================
// DATE RANGE PRESET LOGIC
// ===========================================

type DateRangePreset = 'today' | 'all' | 'this-week' | 'next-week' | 'this-month' | 'next-month';

const PRESET_LABELS: Record<DateRangePreset, string> = {
  'today': 'Today',
  'all': 'All Dates',
  'this-week': 'This Week',
  'next-week': 'Next Week',
  'this-month': 'This Month',
  'next-month': 'Next Month',
};

// The city's current calendar day as a toDateString() key — built the same
// way the list/map pages seed their filter (UTC midnight of the city's
// YYYY-MM-DD), so "today" on the strip always equals the filtered date.
function cityTodayKey(city: string): string {
  return new Date(`${getCityDateString(city)}T00:00:00Z`).toDateString();
}

/** The chosen day written out under the strip: "Wednesday 9 December", a range
 *  "Wed 9 – Sun 13 December", or "All dates" (Arpit's pick 6, 9 Dec). Keys are
 *  toDateString() values, as everywhere in this file. */
function fullDateLine(selected: string[], todayKey: string): string {
  if (selected.length === 0) return 'All dates';
  const days = selected.map((key) => new Date(key)).filter((d) => !Number.isNaN(d.getTime())).sort((a, b) => a.getTime() - b.getTime());
  if (days.length === 0) return 'All dates';
  const first = days[0];
  const last = days[days.length - 1];
  if (days.length === 1) {
    const line = first.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    return first.toDateString() === todayKey ? `Today · ${line}` : line;
  }
  const short = (d: Date, withMonth: boolean): string =>
    d.toLocaleDateString('en-GB', withMonth ? { weekday: 'short', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric' });
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  return `${short(first, !sameMonth)} – ${short(last, true)}`;
}

function getDateRangeKeys(preset: DateRangePreset, todayKey: string): string[] {
  if (preset === 'all') return [];

  // Local midnight of the city's calendar day.
  const today = new Date(todayKey);

  if (preset === 'today') return [today.toDateString()];

  const dates: string[] = [];

  if (preset === 'this-week') {
    // Start from today through end of week (Sunday)
    const day = today.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const daysUntilSunday = day === 0 ? 0 : 7 - day;
    for (let i = 0; i <= daysUntilSunday; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      dates.push(d.toDateString());
    }
  } else if (preset === 'next-week') {
    const day = today.getDay();
    const nextMonday = new Date(today);
    nextMonday.setDate(today.getDate() + (7 - ((day + 6) % 7)));
    for (let i = 0; i < 7; i++) {
      const d = new Date(nextMonday);
      d.setDate(nextMonday.getDate() + i);
      dates.push(d.toDateString());
    }
  } else if (preset === 'this-month') {
    // Start from today through end of month
    const year = today.getFullYear();
    const month = today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let i = today.getDate(); i <= daysInMonth; i++) {
      dates.push(new Date(year, month, i).toDateString());
    }
  } else if (preset === 'next-month') {
    const year = today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear();
    const month = (today.getMonth() + 1) % 12;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let i = 1; i <= daysInMonth; i++) {
      dates.push(new Date(year, month, i).toDateString());
    }
  }

  return dates;
}

interface DateSelectorProps {
  venues: Venue[];
  selectedDates: string[];
  onDateChange: (dates: string[]) => void;
  className?: string;
}

interface TopNavProps {
  navButtons?: React.ReactNode;
  onSearchClick?: () => void;
  showDatePicker?: boolean;
  datePickerProps?: DateSelectorProps;
  showCategoryPills?: boolean;
  categoryPillsContent?: React.ReactNode;
  embedded?: boolean; // When true, renders as static (for desktop split-view)
  hideProfile?: boolean; // When true, hides user avatar/signout in mobile overlay
  hideSignOut?: boolean; // When true, avatar stays visible but the sign-out
                         // button in the dropdown is suppressed (used on
                         // map + cards so the sign-out action lives only on
                         // the home page).
  onPresetRangeDatesChange?: (dates: string[]) => void; // Notify parent of preset range dates
  onHeightChange?: (height: number) => void; // Notify parent of nav height (mobile only)
  darkMode?: boolean;
}

const TopNav: React.FC<TopNavProps> = ({
  navButtons,
  onSearchClick,
  showDatePicker,
  datePickerProps,
  showCategoryPills,
  categoryPillsContent,
  embedded = false,
  hideProfile = false,
  hideSignOut = false,
  onPresetRangeDatesChange,
  onHeightChange,
  darkMode = false,
}) => {
  const { user } = useAuth();

  // Use shared filter options from context — no duplicate fetch
  const { filterOptions: sharedFilterOptions, city } = useVenueData();
  const todayKey = cityTodayKey(city);
  const filterOptions = { dates: sharedFilterOptions.dates };
  // Derive the initial dropdown preset from the actual selection so the dropdown
  // highlights the right item on load (e.g. cards page defaults to [today] → show
  // "Today" highlighted, not "All Dates").
  const [selectedPreset, setSelectedPreset] = useState<DateRangePreset>(() => {
    const sel = datePickerProps?.selectedDates ?? [];
    if (sel.length === 0) return 'all';
    if (sel.length === 1 && sel[0] === todayKey) return 'today';
    return 'all';
  });
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const mobileDateScrollRef = useRef<HTMLDivElement>(null);
  const todayPillRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLDivElement>(null);

  // Measure mobile nav height and notify parent
  useEffect(() => {
    if (embedded || !onHeightChange || !mobileNavRef.current) return;
    const el = mobileNavRef.current;
    // Fire initial measurement
    onHeightChange(el.offsetTop + el.offsetHeight);
    // ResizeObserver guard for older Safari (< 13.1)
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        onHeightChange(el.offsetTop + el.offsetHeight);
      });
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [embedded, onHeightChange]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isDropdownOpen]);

  // Filter options now come from shared VenueDataContext — no fetch needed here

  const hasDatePicker = !!datePickerProps;
  const dateOptions = useMemo(() => {
    if (!hasDatePicker) return [];
    const allDates = filterOptions?.dates || [];
    const today = new Date(todayKey);

    const dateMap = new Map<string, Date>();
    allDates.forEach((dateStr: string) => {
      try {
        const date = parseDateFromFormat(dateStr);
        if (isNaN(date.getTime())) return;
        const dateKey = date.toDateString();
        if (!dateMap.has(dateKey)) {
          dateMap.set(dateKey, date);
        }
      } catch { /* skip */ }
    });

    // Yesterday is always offered, so a night that ran past midnight can still be found.
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (!dateMap.has(yesterday.toDateString())) dateMap.set(yesterday.toDateString(), yesterday);

    const sortedDates = Array.from(dateMap.entries())
      .filter(([, date]) => date >= yesterday)
      .sort(([, a], [, b]) => a.getTime() - b.getTime());

    return sortedDates.map(([dateKey, date]) => ({
      isYesterday: date.toDateString() === yesterday.toDateString(),
      date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      day: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
      dateKey,
      isToday: date.toDateString() === today.toDateString(),
      isSaturday: date.getDay() === 6,
      isSunday: date.getDay() === 0,
    }));
  }, [filterOptions, hasDatePicker, todayKey]);

  // Auto-scroll date pills on initial load (to today) and when dropdown preset changes
  const prevPresetRef = useRef<string>(selectedPreset);
  const hasInitialScrolled = useRef(false);
  useEffect(() => {
    if (!mobileDateScrollRef.current || dateOptions.length === 0) return;
    // Before the dates have loaded the strip holds only yesterday. Scrolling
    // then would count as the one initial scroll and leave the strip parked on
    // yesterday once the real dates arrive.
    if (!dateOptions.some(d => !d.isYesterday)) return;

    const isPresetChange = prevPresetRef.current !== selectedPreset;
    const needsInitialScroll = !hasInitialScrolled.current;

    if (!isPresetChange && !needsInitialScroll) return;
    prevPresetRef.current = selectedPreset;
    hasInitialScrolled.current = true;

    requestAnimationFrame(() => {
      const container = mobileDateScrollRef.current;
      if (!container) return;
      const pillButtons = container.querySelectorAll('button');
      if (!pillButtons.length) return;

      let targetIndex = -1;

      if (selectedPreset === 'today' || selectedPreset === 'all') {
        // Scroll to today's pill
        targetIndex = dateOptions.findIndex(d => d.isToday);
        // No events today: start at the first upcoming day, not at yesterday.
        if (targetIndex < 0) targetIndex = dateOptions.findIndex(d => !d.isYesterday);
      } else {
        // Scroll to the first date of the selected range
        const rangeDates = getDateRangeKeys(selectedPreset, todayKey);
        if (rangeDates.length > 0) {
          const firstRangeDate = rangeDates[0];
          targetIndex = dateOptions.findIndex(d => d.dateKey === firstRangeDate);
        }
      }

      if (targetIndex >= 0 && pillButtons[targetIndex]) {
        // Manual scroll for Safari compatibility (scrollIntoView options not fully supported)
        const pill = pillButtons[targetIndex] as HTMLElement;
        if (container) {
          // Measured on screen, so it holds whatever the offset parent is.
          container.scrollLeft += pill.getBoundingClientRect().left - container.getBoundingClientRect().left;
        }
      }
    });
  }, [dateOptions, selectedPreset, todayKey]);

  // Set initial visible month only once when dates first load
  const monthInitialised = useRef(false);
  useEffect(() => {
    if (dateOptions.length > 0 && !monthInitialised.current) {
      // Start from today's month. The first pill is always yesterday (and is
      // the only pill until the dates load), which on the 1st of a month made
      // the label read the previous month.
      const start = dateOptions.find(d => d.isToday) ?? dateOptions.find(d => !d.isYesterday);
      if (!start) return;
      monthInitialised.current = true;
      setVisibleMonth(start.date.split(' ')[0].toUpperCase());
    }
  }, [dateOptions]);

  const handleDateScroll = () => {
    const container = mobileDateScrollRef.current;
    if (!container) return;
    const stripLeft = container.getBoundingClientRect().left;
    const buttons = container.querySelectorAll<HTMLButtonElement>('button[data-month]');
    for (const btn of buttons) {
      // The first pill at least half inside the strip names the month. Measured
      // on screen: offsetLeft is relative to an offset parent that also holds
      // the logo, which kept a scrolled-off pill counted as visible.
      const rect = btn.getBoundingClientRect();
      if (rect.left + rect.width / 2 >= stripLeft) {
        const month = btn.getAttribute('data-month');
        if (month) setVisibleMonth(month);
        break;
      }
    }
  };

  // Compute the full preset range dates (independent of what's clicked)
  const presetRangeDates = useMemo(() => {
    if (['all', 'today'].includes(selectedPreset)) return [];
    return getDateRangeKeys(selectedPreset, todayKey);
  }, [selectedPreset, todayKey]);

  // Notify parent whenever preset range changes
  useEffect(() => {
    onPresetRangeDatesChange?.(presetRangeDates);
  }, [presetRangeDates, onPresetRangeDatesChange]);

  const handlePresetSelect = (preset: DateRangePreset) => {
    if (!datePickerProps) return;
    setSelectedPreset(preset);
    setIsDropdownOpen(false);
    const dates = getDateRangeKeys(preset, todayKey);
    datePickerProps.onDateChange(dates);
  };

  const handleDateClick = (dateKey: string) => {
    if (!datePickerProps) return;
    const isPresetActive = !['all', 'today'].includes(selectedPreset);
    if (isPresetActive) {
      // Preset range active — select this single date but keep the dropdown preset
      datePickerProps.onDateChange([dateKey]);
    } else {
      // No preset — toggle individual date selection
      const isSelected = datePickerProps.selectedDates.includes(dateKey);
      if (isSelected) {
        datePickerProps.onDateChange(datePickerProps.selectedDates.filter(d => d !== dateKey));
      } else {
        datePickerProps.onDateChange([dateKey]);
      }
    }
  };

  const isDateSelected = (dateKey: string) => {
    if (!datePickerProps) return false;
    return datePickerProps.selectedDates.includes(dateKey);
  };

  // Get current selected date label for the desktop pill
  const selectedDateLabel = useMemo(() => {
    if (!datePickerProps || datePickerProps.selectedDates.length === 0) return 'All Dates';
    if (datePickerProps.selectedDates.includes(todayKey)) {
      const today = new Date(todayKey);
      return `Today — ${today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    }
    const first = datePickerProps.selectedDates[0];
    try {
      const d = new Date(first);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
      return 'Selected';
    }
  }, [datePickerProps, todayKey]);

  // --- DESKTOP EMBEDDED LAYOUT ---
  if (embedded) {
    return (
      <div
        className="border-b"
        style={{
          background: 'var(--wmv-chrome)',
          borderColor: 'var(--wmv-line)',
          boxShadow: '0 4px 24px var(--wmv-shadow)',
        }}
      >
        {/* === ROW 1: Logo + Date Pills + Search + Hamburger === */}
        <div className="flex items-center gap-3 px-5 py-3">
          {/* WMV Logo — animated GIF; plain <img> so the browser plays it natively */}
          <img
            src="/wmv-logo.gif"
            alt="Where's My Vibe"
            className="flex-shrink-0"
            style={{
              width: '40px',
              height: '40px',
              objectFit: 'contain',
              borderRadius: '50%',
            }}
          />

          {/* Scrollable Date Pills */}
          {showDatePicker && datePickerProps && (
            <div className="flex-1 flex items-center gap-2">
              {/* Date Range Dropdown — outside scroll area */}
              <div ref={dropdownRef} className="relative flex-shrink-0">
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="text-xs font-semibold px-3 py-3 rounded-xl transition-all duration-200 whitespace-nowrap flex items-center gap-1.5 bg-amber-600/30 text-amber-300 shadow-[0_0_10px_rgba(202, 138, 4,0.3)]"
                >
                  {PRESET_LABELS[selectedPreset]}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
                {isDropdownOpen && (
                  <div
                    className="absolute top-full left-0 mt-2 rounded-xl overflow-hidden z-[60]"
                    style={{
                      background: 'var(--wmv-chrome)',
                      border: '1px solid rgba(202, 138, 4, 0.3)',
                      boxShadow: '0 8px 24px var(--wmv-shadow)',
                      minWidth: '140px',
                    }}
                  >
                    {(Object.keys(PRESET_LABELS) as DateRangePreset[]).map((preset) => (
                      <button
                        key={preset}
                        onClick={() => handlePresetSelect(preset)}
                        className="w-full text-left px-4 py-2.5 text-xs font-medium transition-colors duration-150"
                        style={{
                          color: selectedPreset === preset ? 'var(--wmv-accent-ink)' : 'var(--wmv-ink-muted)',
                          background: selectedPreset === preset ? 'rgba(202, 138, 4, 0.2)' : 'transparent',
                        }}
                        onMouseEnter={(e) => { if (selectedPreset !== preset) e.currentTarget.style.background = 'rgba(202, 138, 4, 0.1)'; }}
                        onMouseLeave={(e) => { if (selectedPreset !== preset) e.currentTarget.style.background = 'transparent'; }}
                      >
                        {PRESET_LABELS[preset]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Scrollable date pills */}
              <div
                className="flex-1 flex items-center gap-2 overflow-x-auto scrollbar-hide"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
              {dateOptions.map((dateOption, index) => {
                const isClicked = isDateSelected(dateOption.dateKey);
                const isToday = dateOption.isToday;
                const isWeekend = dateOption.isSaturday || dateOption.isSunday;
                const isInRange = presetRangeDates.includes(dateOption.dateKey);
                // Full selection = clicked a specific date (either no preset, or clicked within preset)
                const isFullSelected = isClicked && (!isInRange || datePickerProps!.selectedDates.length < presetRangeDates.length);

                return (
                  <button
                    key={index}
                    onClick={() => handleDateClick(dateOption.dateKey)}
                    className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all duration-200 whitespace-nowrap flex-shrink-0 relative ${ isFullSelected
                        ? 'bg-amber-600/30 shadow-[0_0_12px_rgba(202, 138, 4,0.3)]'
                        : 'hover:bg-white/5'
                    }`}
                    style={{
                      minHeight: 44, // a full tap target (Arpit's pick 2, 9 Dec)
                      ...(isToday && !isClicked && !isInRange ? { border: '1px solid rgba(202, 138, 4,0.4)' } : {}),
                      ...(isFullSelected ? { border: '1px solid rgba(202, 138, 4,0.5)' } : {}),
                      ...(!isFullSelected && isInRange ? { border: '1.5px solid var(--wmv-line-strong)' } : {}),
                    }}
                  >
                    {isToday && (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[7px] font-bold px-1.5 py-0.5 rounded bg-amber-600 text-white tracking-wider">
                        TODAY
                      </span>
                    )}
                    {dateOption.isYesterday && (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[7px] font-bold px-1.5 py-0.5 rounded bg-gray-600 text-white tracking-wider">
                        YDAY
                      </span>
                    )}
                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${ isFullSelected ? 'text-amber-300'
                        : isWeekend ? 'text-red-400'
                        : 'text-gray-500'
                    }`}>
                      {dateOption.day}
                    </span>
                    <span className={`text-[13px] font-bold ${ isFullSelected ? 'text-white'
                        : isToday ? 'text-amber-400'
                        : 'text-gray-400'
                    }`}>
                      {dateOption.date}
                    </span>
                  </button>
                );
              })}
              </div>
            </div>
          )}

          {/* Search Bar */}
          <div className="w-64 flex-shrink-0">
            <div className="relative cursor-pointer group" onClick={onSearchClick}>
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none transition-colors group-hover:text-amber-400" />
              <input
                type="text"
                placeholder="Search for your Vibe?"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm text-ink placeholder:text-gray-500 cursor-pointer focus:outline-none transition-all duration-200"
                style={{
                  background: 'var(--wmv-overlay)',
                  border: '1px solid var(--wmv-line)',
                  boxShadow: 'inset 0 1px 3px var(--wmv-shadow)',
                }}
                readOnly
                onClick={onSearchClick}
              />
            </div>
          </div>

          {/* Auth slot */}
          {!hideProfile && (user ? <UserMenu variant="desktop" hideSignOut={hideSignOut} /> : <SignInButton variant="desktop" />)}
        </div>

        {showDatePicker && datePickerProps && (
          <p className="px-5 pb-2 text-[12px] font-semibold" style={{ color: 'var(--wmv-ink-muted)', margin: 0 }} aria-live="polite">
            {fullDateLine(datePickerProps.selectedDates, todayKey)}
          </p>
        )}
        {/* === ROW 2: Category Pills === */}
        {showCategoryPills && categoryPillsContent && (
          <div className="px-5 py-2 border-t" style={{ borderColor: 'var(--wmv-line)' }}>
            {categoryPillsContent}
          </div>
        )}
      </div>
    );
  }

  // --- MOBILE OVERLAY LAYOUT (original) ---
  return (
    // Flush with the top and both sides, like the home masthead: no floating card.
    <div ref={mobileNavRef} className="fixed top-0 left-0 right-0 z-50">
      <div
        className="px-3 pt-2 pb-2 relative"
        style={darkMode ? {
          background: 'rgba(10, 10, 26, 0.92)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.10)',
        } : {
          background: 'rgba(255, 255, 255, 0.97)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
        }}
      >
        <div className="flex flex-col gap-1.5">
          {/* ROW 1: Logo + Date pills with inline month labels + Dropdown + Search + List toggle */}
          <div className="flex items-center gap-1.5">
            {/* WMV Logo - the masthead carries it on the homepage, but this
                floating nav is the whole header on /map and /cards, so without
                it those two screens showed no brand mark at all. Same animated
                GIF and circular crop as HomeMasthead; plain <img> so the
                browser plays the GIF natively. Not a link - both screens
                already have a HOME pill fixed at the bottom. */}
            <img
              src="/wmv-logo.gif"
              alt="Where's My Vibe"
              className="flex-shrink-0"
              style={{
                width: '28px',
                height: '28px',
                objectFit: 'cover',
                borderRadius: '50%',
              }}
            />

            {/* Date pills with inline month separators */}
            {showDatePicker && datePickerProps && (
              <div className="flex-1 min-w-0 flex items-center gap-1" style={{ overflow: 'visible' }}>
                {/* Sticky frozen month label — always visible on left */}
                <span
                  className={`text-[14px] font-black uppercase flex-shrink-0 select-none ${darkMode ? 'text-gray-300' : 'text-gray-500'}`}
                  style={{ writingMode: 'vertical-lr', textOrientation: 'mixed' }}
                >
                  {visibleMonth}
                </span>
                <div ref={mobileDateScrollRef} onScroll={handleDateScroll} className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pt-2 pb-0.5"
                     style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                {dateOptions.map((dateOption, index) => {
                  const isClicked = isDateSelected(dateOption.dateKey);
                  const isToday = dateOption.isToday;
                  const isWeekend = dateOption.isSaturday || dateOption.isSunday;
                  const isInRange = presetRangeDates.includes(dateOption.dateKey);
                  const isFullSelected = isClicked && (!isInRange || datePickerProps!.selectedDates.length < presetRangeDates.length);
                  const currentMonth = dateOption.date.split(' ')[0].toUpperCase();
                  const prevMonth = index > 0 ? dateOptions[index - 1].date.split(' ')[0].toUpperCase() : null;
                  const showMonthLabel = index > 0 && currentMonth !== prevMonth;
                  return (
                    <React.Fragment key={index}>
                      {showMonthLabel && (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider flex-shrink-0 select-none px-0.5 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}
                          style={{ writingMode: 'vertical-lr', textOrientation: 'mixed' }}
                        >
                          {currentMonth}
                        </span>
                      )}
                      <button
                        ref={isToday ? todayPillRef : undefined}
                        data-month={currentMonth}
                        onClick={() => handleDateClick(dateOption.dateKey)}
                        className="flex flex-col items-center justify-center px-2.5 pt-0.5 pb-0.5 rounded-lg transition-all duration-200 whitespace-nowrap flex-shrink-0 relative"
                        style={{
                          minHeight: 44, // a full tap target (Arpit's pick 2, 9 Dec)
                          ...(isFullSelected
                            ? { background: darkMode ? 'rgba(255,255,255,0.18)' : 'rgba(0, 0, 0, 0.45)', color: '#fff' }
                            : {}),
                          ...(!isFullSelected && isInRange
                            ? { border: '1.5px solid var(--wmv-line-strong)' }
                            : {}),
                        }}
                      >
                        {isToday && (
                          <span
                            className="absolute -top-1.5 -right-1.5 text-[6px] font-bold px-1 py-px rounded z-10"
                            style={darkMode ? {
                              background: 'rgba(255,255,255,0.18)',
                              color: 'rgba(255,255,255,0.9)',
                              border: '1px solid rgba(255,255,255,0.25)',
                            } : {
                              background: '#ca8a04',
                              color: '#fff',
                            }}
                          >
                            TODAY
                          </span>
                        )}
                        {dateOption.isYesterday && (
                          <span
                            className="absolute -top-1.5 -right-1.5 text-[6px] font-bold px-1 py-px rounded z-10"
                            style={{ background: darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.35)', color: '#fff' }}
                          >
                            YDAY
                          </span>
                        )}
                        <span className={`text-[10px] font-semibold uppercase tracking-wider leading-tight ${ isFullSelected ? 'text-white'
                            : isWeekend ? 'text-red-400'
                            : darkMode ? 'text-gray-400' : 'text-gray-400'
                        }`}>
                          {dateOption.day}
                        </span>
                        <span className={`text-[14px] font-bold leading-tight ${ isFullSelected ? 'text-white'
                            : isWeekend ? 'text-red-400'
                            : darkMode ? 'text-gray-200' : 'text-gray-600'
                        }`}>
                          {dateOption.date.split(' ')[1]}
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })}
                </div>
              </div>
            )}

            {/* Date range dropdown (arrow only) */}
            {showDatePicker && datePickerProps && (
              <div ref={dropdownRef} className="relative flex-shrink-0 z-10">
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90"
                  style={{ background: darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(0, 0, 0, 0.06)' }}
                  aria-label="Date range"
                >
                  <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${darkMode ? 'text-gray-300' : 'text-gray-500'} ${isDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
                {isDropdownOpen && (
                  <div
                    className="absolute top-full right-0 mt-2 rounded-xl overflow-hidden z-[60]"
                    style={{
                      background: 'var(--wmv-chrome)',
                      border: '1px solid var(--wmv-line)',
                      boxShadow: '0 8px 24px var(--wmv-shadow)',
                      minWidth: '140px',
                    }}
                  >
                    {(Object.keys(PRESET_LABELS) as DateRangePreset[]).map((preset) => (
                      <button
                        key={preset}
                        onClick={() => handlePresetSelect(preset)}
                        className="w-full text-left px-4 py-2.5 text-xs font-medium transition-colors duration-150"
                        style={{
                          color: selectedPreset === preset ? 'var(--wmv-ink)' : 'var(--wmv-ink-muted)',
                          background: selectedPreset === preset ? 'color-mix(in srgb, var(--wmv-ink) 10%, transparent)' : 'transparent',
                        }}
                        onMouseEnter={(e) => { if (selectedPreset !== preset) e.currentTarget.style.background = 'color-mix(in srgb, var(--wmv-ink) 6%, transparent)'; }}
                        onMouseLeave={(e) => { if (selectedPreset !== preset) e.currentTarget.style.background = 'transparent'; }}
                      >
                        {PRESET_LABELS[preset]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <ThemeToggle compact />

            {/* Search icon */}
            <button
              onClick={onSearchClick}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 flex-shrink-0"
              style={{ background: darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(0, 0, 0, 0.06)' }}
              aria-label="Search"
            >
              <Search className={`w-4 h-4 ${darkMode ? 'text-gray-300' : 'text-gray-500'}`} />
            </button>

            {/* Auth slot */}
            {!hideProfile && (user ? <UserMenu variant="compact" hideSignOut={hideSignOut} /> : <SignInButton variant="compact" />)}
          </div>

          {showDatePicker && datePickerProps && (
            <p className="pl-9 text-[12px] font-semibold leading-tight" style={{ color: 'var(--wmv-ink-muted)', margin: 0 }} aria-live="polite">
              {fullDateLine(datePickerProps.selectedDates, todayKey)}
            </p>
          )}
          {/* ROW 2: Category Pills */}
          {showCategoryPills && categoryPillsContent && (
            <div className="-mx-1 px-1">
              {categoryPillsContent}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TopNav;
