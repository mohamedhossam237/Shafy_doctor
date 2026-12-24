'use client';
import * as React from 'react';
import { Box, useTheme } from '@mui/material';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { financeDay, financeMoney } from '@/mobile_app/src/lib/financeReport';

/**
 * Recharts is ~330 kB minified. It is loaded only when the finance chart is
 * actually rendered instead of shipping with the route's initial JS.
 */
export default function FinanceTrendChart({ data, arabic, collectedLabel, spentLabel, expensesAvailable, collectionColor, expenseColor }) {
  const theme = useTheme();
  const compact = React.useMemo(
    () => new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG', { notation: 'compact' }),
    [arabic]
  );
  const ink = theme.palette.text.secondary;
  const legendText = (value) => <span style={{ color: ink, marginInline: 4 }}>{value}</span>;

  return (
    <Box dir="ltr" sx={{ height: { xs: 235, sm: 280 } }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 10, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke={theme.palette.divider} vertical={false} />
          <XAxis dataKey="label" minTickGap={18} tickLine={false} axisLine={false} fontSize={12} tick={{ fill: ink }} />
          <YAxis width={52} tickLine={false} axisLine={false} fontSize={12} tick={{ fill: ink }}
            tickFormatter={(value) => compact.format(value / 100)} />
          <Tooltip
            cursor={{ fill: theme.palette.action.hover }}
            contentStyle={{ borderRadius: 12, border: `1px solid ${theme.palette.divider}`, direction: arabic ? 'rtl' : 'ltr' }}
            itemStyle={{ color: theme.palette.text.primary }}
            formatter={(value) => financeMoney(value, arabic)}
            labelFormatter={(label, payload) => {
              const row = payload?.[0]?.payload;
              return row && row.endDate !== row.date ? label + ' – ' + financeDay(row.endDate, arabic) : label;
            }}
          />
          {expensesAvailable && <Legend iconType="circle" iconSize={9} formatter={legendText} />}
          <Bar name={collectedLabel} dataKey="collected" fill={collectionColor} radius={[4, 4, 0, 0]} maxBarSize={22} />
          {expensesAvailable && (
            <Bar name={spentLabel} dataKey="spent" fill={expenseColor} radius={[4, 4, 0, 0]} maxBarSize={22} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}
