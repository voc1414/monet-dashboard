// Shared rules for the Notion mirror and the source verifier.
export function staffIdentityKey(name, store) {
  const normalize = (s) => (s ?? "").normalize("NFKC").replace(/\s/g, "").toLowerCase();
  return `${normalize(name)}|${normalize(store)}`;
}

export function validRetiredMonth(month) {
  const value = (month ?? "").trim();
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

export function resolveStaffEmployment(current, legacy, month, previous) {
  const a = (current ?? "").trim(), b = (legacy ?? "").trim();
  const conflict = !!a && !!b && ((a === "退職") !== (b === "退職"));
  if (conflict) {
    // Retain only the last published decision for an exact, uniquely matched person.
    return { conflict, status: previous?.status ?? null, retiredMonth: validRetiredMonth(previous?.retiredMonth) };
  }
  const status = (a || b) === "退職" ? "retired" : "active";
  return { conflict, status, retiredMonth: status === "retired" ? validRetiredMonth(month) : null };
}

export function indexPublishedStaff(rows) {
  const index = new Map();
  for (const row of rows) {
    const key = staffIdentityKey(row.name, row.store);
    index.set(key, index.has(key) ? null : row);
  }
  return index;
}

export function publishedStaffFromMirror(source) {
  // Parse only the generated literal row format, without running source code.
  const json = '"(?:[^"\\\\]|\\\\.)*"';
  const rowPattern = new RegExp('^\\s*\\{ name: ('+json+'), store: ('+json+'), displayName: '+json+', kana: '+json+', status: "(active|retired)", retiredMonth: (null|'+json+')');
  return source.split("\n").flatMap((line) => {
    const match = line.match(rowPattern);
    return match ? [{ name: JSON.parse(match[1]), store: JSON.parse(match[2]), status: match[3], retiredMonth: JSON.parse(match[4]) }] : [];
  });
}
