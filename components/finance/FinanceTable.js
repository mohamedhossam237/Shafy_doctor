import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';

/** `rows` are { key, cells }; the first cell names the row. */
export default function FinanceTable({ label, columns, rows, minWidth = 480 }) {
  return (
    <TableContainer>
      <Table size="small" aria-label={label} sx={{ minWidth, '& td, & th': { textAlign: 'start', px: 1 }, '& tbody tr:last-of-type > *': { borderBottom: 0 } }}>
        <TableHead><TableRow>
          {columns.map((column) => <TableCell key={column} sx={{ fontWeight: 700, color: 'text.secondary' }}>{column}</TableCell>)}
        </TableRow></TableHead>
        <TableBody>
          {rows.map(({ key, cells: [name, ...cells] }) => (
            <TableRow key={key}>
              <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>{name}</TableCell>
              {cells.map((cell, index) => (
                <TableCell key={columns[index + 1]} sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
