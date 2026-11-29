/**
 * 元データへ届くかだけを見る。本文・金額・名前は読んでも捨て、ログには出さない。
 */

export type Probe = {
  monet: boolean;
  lmessage: boolean;
  counseling: boolean;
  salon: boolean;
  nps: boolean;
  fankuru: boolean;
  report: boolean;
  boost: boolean;
  metaToken: boolean;
  manual: boolean;
  screen: Record<string, string[] | null>;
  csv: Partial<Record<"monet" | "lmessage" | "counseling" | "salon" | "nps" | "fankuru" | "report" | "boost", string>>;
};

export function blankProbe(over: Partial<Probe> = {}): Probe {
  return {
    monet: false,
    lmessage: false,
    counseling: false,
    salon: false,
    nps: false,
    fankuru: false,
    report: false,
    boost: false,
    metaToken: false,
    manual: false,
    screen: {},
    csv: {},
    ...over,
  };
}

const SHEET = {
  monet: "https://docs.google.com/spreadsheets/d/1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts/gviz/tq?tqx=out:csv&sheet=monet",
  lmessage: "https://docs.google.com/spreadsheets/d/1z5JU-Onf6wiqydFUeYYoQ0czXByyZbqH4JODWkYh6Ts/gviz/tq?tqx=out:csv&sheet=lmessage",
  counseling: "https://docs.google.com/spreadsheets/d/1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE/gviz/tq?tqx=out:csv&sheet=counseling",
  salon: "https://docs.google.com/spreadsheets/d/1nR36MMsbtAT8f2ccYLBTZjZ4ESin9odmgWN2xP3oVSE/gviz/tq?tqx=out:csv&sheet=store_official",
  nps: "https://docs.google.com/spreadsheets/d/1xSm2poTIeRPFviVmINdWNWmLT5d9pXXL2XzWEQsxiRU/gviz/tq?tqx=out:csv&sheet=%E5%85%A8%E5%BA%97%E8%88%97",
  fankuru: "https://docs.google.com/spreadsheets/d/1bbQT7eBb2Om1ODgsL_g0dx_bcw55j3RHRRJGr7xSwsg/gviz/tq?tqx=out:csv",
  report: "https://docs.google.com/spreadsheets/d/1DXAaFk0aLDZwXq28krOcrDSiTOwd6BeTzV-xFXbLuKI/export?format=csv&gid=505478524",
  boost: "https://docs.google.com/spreadsheets/d/1CZPTmFDfKiEvwYw-FvIeNS9BiCjnFUP883zKeY24NXU/export?format=csv&gid=355423816",
} as const;

async function readCsv(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      await res.arrayBuffer().catch(() => undefined);
      return null;
    }
    return await res.text();
  } catch {
    return null;
  }
}

export async function loadProbe(): Promise<Probe> {
  const probe = blankProbe({ metaToken: Boolean(process.env.META_ACCESS_TOKEN) });
  const keys = Object.keys(SHEET) as (keyof typeof SHEET)[];
  await Promise.all(
    keys.map(async (key) => {
      const text = await readCsv(SHEET[key]);
      probe[key] = text != null;
      if (text != null) probe.csv[key] = text;
      if (text == null) console.log(`sheet-read-failed ${key}`);
    }),
  );
  return probe;
}
