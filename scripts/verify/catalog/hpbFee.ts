/**
 * HPB掲載費。月額 ×（その月のうち期間に入っている日数 ÷ その月の日数）を、対象月だけ足して四捨五入する。
 * 画面の storeOpening は import しない。
 */

export function hpbFee(fee: number, since: string, until: string, start: string): number {
  if (!since || !until || since > until) return 0;
  const [sy, sm, sd] = since.split("-").map(Number);
  const [uy, um, ud] = until.split("-").map(Number);
  let total = 0;
  let y = sy;
  let m = sm;
  for (let i = 0; i < 400 && (y < uy || (y === uy && m <= um)); i++) {
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const from = y === sy && m === sm ? sd : 1;
    const to = y === uy && m === um ? ud : days;
    if (!start || ym >= start) total += (fee * (to - from + 1)) / days;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return Math.round(total);
}
