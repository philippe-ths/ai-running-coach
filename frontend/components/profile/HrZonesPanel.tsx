'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchFromAPI } from '@/lib/api';
import type { HrZoneBounds } from '@/lib/types';
import { ZONE_SOURCE_LABEL } from '@/components/trends/hrZones';
import { FieldHint, NumberField } from './controls';

// The runner's own HR zones. Saves on its own (PUT /api/profile/hr-zones), not
// with the profile form, so saving another setting can never overwrite them.
// The runner enters where Zones 2-5 START; anything below Zone 2 is Zone 1.

const CARD = 'rounded-xl border bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800';
const ZONES = [2, 3, 4, 5] as const;

function problem(starts: number[]): string | null {
  if (starts.some((v) => !Number.isFinite(v) || v === 0)) return 'Fill in all four zones.';
  if (starts.some((v) => v < 30 || v > 230)) return 'Each value must be between 30 and 230 bpm.';
  if (starts.some((v, i) => i > 0 && v <= starts[i - 1]))
    return 'Each zone must start higher than the one before.';
  return null;
}

export default function HrZonesPanel() {
  const [zones, setZones] = useState<HrZoneBounds | null>(null);
  const [starts, setStarts] = useState<string[]>(['', '', '', '']);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const load = (z: HrZoneBounds) => {
    setZones(z);
    setStarts(z.bounds.slice(1).map(String));
  };

  useEffect(() => {
    fetchFromAPI('/api/profile/hr-zones')
      .then(load)
      .catch(() => setMessage({ tone: 'error', text: 'Could not load your zones.' }));
  }, []);

  const numbers = starts.map((s) => Math.round(Number(s)));
  const invalid = problem(numbers);
  const changed = zones != null && numbers.some((n, i) => n !== zones.bounds[i + 1]);

  const save = async (bounds: number[] | null) => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await fetchFromAPI('/api/profile/hr-zones', {
        method: 'PUT',
        body: JSON.stringify({ bounds }),
      });
      load(updated);
      setMessage({
        tone: 'ok',
        text: 'Saved. Your past activities are being re-scored against these zones; Trends updates over the next few minutes.',
      });
    } catch {
      setMessage({ tone: 'error', text: 'Could not save your zones. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  if (!zones && !message) {
    return (
      <div className={CARD}>
        <Loader2 size={18} className="animate-spin text-gray-400" aria-label="Loading" />
      </div>
    );
  }

  return (
    <div className={`${CARD} space-y-5`}>
      {zones && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Currently using zones from <strong>{ZONE_SOURCE_LABEL[zones.source]}</strong>. Zone 2
          starts at <strong className="tabular-nums">{zones.bounds[1]} bpm</strong>.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4">
        {ZONES.map((z, i) => (
          <NumberField
            key={z}
            id={`zone-${z}`}
            label={`Zone ${z} starts at`}
            unit="bpm"
            min="30"
            max="230"
            inputMode="numeric"
            value={starts[i]}
            onChange={(v) => setStarts((prev) => prev.map((p, j) => (j === i ? v : p)))}
            hintId="zones-hint"
          />
        ))}
      </div>

      <FieldHint id="zones-hint">
        Anything below your Zone 2 start counts as Zone 1 and is shown as &quot;Below Z2&quot; on
        Trends, not as Easy. Zones you set here are never overwritten by Strava.
      </FieldHint>

      {changed && invalid && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {invalid}
        </p>
      )}
      {message && (
        <p
          role="status"
          className={`text-sm ${message.tone === 'ok' ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => save([0, ...numbers])}
          disabled={saving || !changed || invalid != null}
          className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {saving && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          Save zones
        </button>
        {zones?.source === 'user' && (
          <button
            type="button"
            onClick={() => save(null)}
            disabled={saving}
            className="min-h-[44px] rounded-lg border px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            Stop using my zones
          </button>
        )}
      </div>
      {zones?.source === 'user' && (
        <FieldHint id="zones-reset-hint">
          Stopping goes back to your max heart rate, and to Strava&apos;s zones after the next sync.
        </FieldHint>
      )}
    </div>
  );
}
