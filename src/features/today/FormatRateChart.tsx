import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PostFormat } from "@/domain/types";

export interface FormatRateChartProps {
  data: Array<{ format: PostFormat; medianRatePct: number }>;
}

export default function FormatRateChart({ data }: FormatRateChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="format" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 11 }} unit="%" />
        <Tooltip formatter={(value: number) => [`${value}%`, "Median rate"]} />
        <Bar dataKey="medianRatePct" radius={[6, 6, 0, 0]} maxBarSize={54}>
          {data.map((entry, idx) => (
            <Cell key={entry.format} fill={idx === 0 ? "#4f46e5" : "#94a3b8"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
