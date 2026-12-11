'use client';
import * as React from 'react';
import { Box, useTheme } from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { financeDay, financeMoney } from '@/mobile_app/src/lib/financeReport';

/**
 * Recharts is ~330 kB minified. It is loaded only when the finance chart is
 * actually rendered instead of shipping with the route's initial JS.
 */
export default function FinanceTrendChart({
  data,
  arabic,
  copy,
  expensesAvailable,
  collectionColor,
  expenseColor,
}) {
  const theme = useTheme();
  const compact = React.useMemo(
    () => new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG', { notation: 'compact' }),
    [arabic]
  );

  return (
    <Box dir="ltr" sx={{ height: { xs: 235, sm: 300 }, mt: 2 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 12, top: 10, bottom: 0 }}>
          <CartesianGrid stroke={theme.palette.divider} vertical={false} />
          <XAxis dataKey="label" minTickGap={18} tickLine={false} axisLine={false} fontSize={12} />
          <YAxis
            width={48}
            tickLine={false}
            axisLine={false}
            fontSize={12}
            tickFormatter={(value) => compact.format(value / 100)}
          />
          <Tooltip
            formatter={(value) => financeMoney(value, arabic)}
            labelFormatter={(label, payload) => {
              const row = payload?.[0]?.payload;
              return row && row.endDate !== row.date
                ? label + ' – ' + financeDay(row.endDate, arabic)
                : label;
            }}
          />
          <Legend />
          <Bar
            name={copy.collected}
            dataKey="collected"
            fill={collectionColor}
            radius={[4, 4, 0, 0]}
            maxBarSize={38}
          />
          {expensesAvailable && (
            <Bar
              name={copy.spent}
              dataKey="spent"
              fill={expenseColor}
              radius={[4, 4, 0, 0]}
              maxBarSize={38}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}
