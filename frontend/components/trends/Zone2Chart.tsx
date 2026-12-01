"use client";

import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { ReactNode } from "react";
import {
  DailyZoneLoadPoint,
  HrZoneBounds,
  PeriodZoneLoadPoint,
  TrendsGranularity,
  ZoneLoadWeekPoint,
} from "@/lib/types";
import { formatDuration } from "@/lib/format";
import ChartTooltip from "@/components/charts/ChartTooltip";
import { TYPICAL_LINE_PROPS, renderTypicalLabel } from "./typicalLine";
import { BUCKET_NOUN, bucketAxisLabel, bucketKey } from "./granularity";
import { ZONE_SOURCE_LABEL, zone2Floor } from "./hrZones";

// Time at Zone 2 and above per bucket, on its own (the zone chart stacks it with
// everything else). Built from the same zone-load points, so it always agrees
// with the "Zone 2+" figures on the page.

interface Zone2ChartProps {
  data: ZoneLoadWeekPoint[] | DailyZoneLoadPoint[] | PeriodZoneLoadPoint[];
  granularity: TrendsGranularity;
  rolling: boolean;
  zones?: HrZoneBounds | null;
  /** Runner's typical Zone 2+ minutes per bucket; draws a dashed line. */
  typical?: number;
  delta?: ReactNode;
}

const BAR_COLOR = "#34d399"; // emerald-400, the Easy (Z2) colour on the zone chart

const minutesLabel = (minutes: number) => formatDuration(Math.round(minutes) * 60);

export default function Zone2Chart({
  data,
  granularity,
  rolling,
  zones,
  typical,
  delta,
}: Zone2ChartProps) {
  const floor = zone2Floor(zones);
  const chartData = data.map((d) => ({
    label: bucketAxisLabel(bucketKey(d), granularity, rolling),
    minutes: Math.round(d.easy_min + d.moderate_min + d.hard_min),
  }));
  const hasAnyData = chartData.some((d) => d.minutes > 0);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border dark:border-gray-700 shadow-sm p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
          Zone 2+ Time per {BUCKET_NOUN[granularity]}
        </h3>
        {floor != null && zones && (
          <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
            Zone 2 starts at{" "}
            <span className="font-semibold tabular-nums">{floor} bpm</span>
            <span className="text-xs text-gray-400 dark:text-gray-500">
              {" "}
              · from {ZONE_SOURCE_LABEL[zones.source]} ·{" "}
              <Link href="/profile?s=zones" className="text-blue-600 dark:text-blue-400 underline">
                change
              </Link>
            </span>
          </p>
        )}
        {delta}
      </div>
      {!hasAnyData ? (
        <p className="text-gray-400 dark:text-gray-500 text-sm py-8 text-center">
          No time at Zone 2 or above in this range.
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <YAxis
              tick={{ fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={48}
              tickFormatter={(m: number) => `${m}m`}
            />
            <Tooltip
              cursor={{ fill: "rgba(0,0,0,0.05)" }}
              content={
                <ChartTooltip formatter={(v) => [minutesLabel(Number(v)), "Zone 2+"]} />
              }
            />
            {typical != null && typical > 0 && (
              <ReferenceLine
                y={Math.round(typical)}
                {...TYPICAL_LINE_PROPS}
                label={renderTypicalLabel(`typical · ${minutesLabel(typical)}`)}
              />
            )}
            <Bar dataKey="minutes" name="Zone 2+" fill={BAR_COLOR} radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
