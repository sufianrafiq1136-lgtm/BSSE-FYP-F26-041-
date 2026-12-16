import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

export interface BirdSale {
  day: string;
  birds: number;
  id: string;
}
export function soldBirds(
  m: EntityManager,
  batchId: string,
): Promise<BirdSale[]> {
  return m.query(
    "SELECT id, day::text, birds FROM batch_finance_entries WHERE batch_id=$1 AND kind='sale' ORDER BY day,id",
    [batchId],
  );
}
// Daily sample and loss observations precede that day's dispatches.
export function validatePopulation(
  chicks: number,
  records: { day: string; mortality: number; culls: number; sample: number }[],
  sales: BirdSale[],
) {
  const days = new Map<
    string,
    { loss: number; sample: number; sold: number }
  >();
  const at = (day: string) => {
    let row = days.get(day);
    if (!row) {
      row = { loss: 0, sample: 0, sold: 0 };
      days.set(day, row);
    }
    return row;
  };
  for (const r of records) {
    const row = at(r.day);
    row.loss += r.mortality + r.culls;
    row.sample = r.sample;
  }
  for (const s of sales) at(s.day).sold += s.birds;
  let live = chicks;
  for (const day of [...days.keys()].sort()) {
    const row = days.get(day)!;
    live -= row.loss;
    if (row.sample > live || row.sold > live)
      throw new BadRequestException(
        'The recorded losses, sample or sale exceed the birds available on ' +
          day +
          '.',
      );
    live -= row.sold;
  }
  return live;
}
