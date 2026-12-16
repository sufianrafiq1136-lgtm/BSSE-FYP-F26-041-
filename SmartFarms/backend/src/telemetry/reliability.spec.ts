import { anomalies, confusion, defaultPolicy, Sample } from './reliability';
const sample = (value: number, minute: number): Sample => ({
  id: String(minute),
  value,
  measured_at: new Date(minute * 60000),
  clock_offset_seconds: 0,
});
describe('sensor reliability rules', () => {
  it('detects range, impossible jumps and timestamp discrepancies', () => {
    const current = { ...sample(120, 2), clock_offset_seconds: 200 };
    expect(
      anomalies(current, [sample(20, 1)], [], defaultPolicy('temperature')),
    ).toEqual(['range', 'clock', 'jump']);
  });
  it('requires a full stuck window and two independent comparable neighbors', () => {
    const p = defaultPolicy('temperature');
    expect(anomalies(sample(25, 10), [sample(25, 9)], [10], p)).toEqual([]);
    expect(
      anomalies(
        sample(25, 10),
        Array.from({ length: 9 }, (_, i) => sample(25, i + 1)),
        [10, 11],
        p,
      ),
    ).toEqual(['stuck', 'drift']);
  });
  it('does not divide a zero or reversed sampling interval', () => {
    expect(
      anomalies(
        sample(30, 1),
        [sample(20, 1)],
        [],
        defaultPolicy('temperature'),
      ),
    ).toEqual([]);
  });
  it('uses null when precision and recall cannot be measured', () => {
    expect(confusion(0, 0, 0)).toEqual({
      tp: 0,
      fp: 0,
      fn: 0,
      precision: null,
      recall: null,
    });
    expect(confusion(8, 2, 2)).toMatchObject({ precision: 0.8, recall: 0.8 });
  });
});
