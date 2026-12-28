// Built-in groups; saved groups replace the defaults entirely, including deleted ones.
import en from "@/i18n/locales/en.json";
import cs from "@/i18n/locales/cs.json";

const DICTIONARIES = { en, cs };
const CODES = Object.keys(DICTIONARIES);

export const DEFAULT_TABLE_KEYS = ["school", "sport", "vaccination", "certificates", "administrative", "other"];
export const DEFAULT_UNIT = " Kč";

const isEmpty = (text) => !text?.trim();

// The number is editable; the unit (e.g. " Kč/hod") is kept as it was stored.
// Prices saved earlier as "100,- Kč" are read as "100 Kč".
const splitPrice = (price) => {
  const [, number, unit] = /^(\d*)(.*)$/s.exec(price ?? "");
  return { number, unit: unit.replace(/^,-\s*/, " ") || DEFAULT_UNIT };
};

export const formatPrice = (row) => `${row.number}${row.unit}`;

// Each group has an ordered `rows` list; `titles` holds every language, `title` the current one.
// `labels` of each row holds every language; `label` the current one. Rows missing a label or a number are dropped.
export function resolvePriceList(stored, locale) {
  const defaultTables = DEFAULT_TABLE_KEYS.map((key) => ({
    key,
    title: Object.fromEntries(CODES.map((code) => [code, DICTIONARIES[code].priceList.tables[key].title])),
    rows: DICTIONARIES[locale].priceList.tables[key].rows.map((row, index) => ({
      label: Object.fromEntries(CODES.map((code) => [code, DICTIONARIES[code].priceList.tables[key].rows[index].label])),
      price: row.price,
    })),
  }));

  return (stored?.tables ?? defaultTables).map((source) => {
    const titles = { ...source.title };
    for (const code of CODES) titles[code] ??= "";
    // Saved groups without a title (older files) fall back to the built-in one.
    const fallback = DICTIONARIES[locale].priceList.tables[source.key]?.title ?? "";

    const rows = source.rows
      .map((row) => {
        const labels = { ...row.label };
        for (const code of CODES) labels[code] ??= "";
        return { label: labels[locale], labels, ...splitPrice(row.price) };
      })
      .filter((row) => !isEmpty(row.label) && !isEmpty(row.number));

    return { key: source.key, title: isEmpty(titles[locale]) ? fallback : titles[locale], titles, rows };
  });
}

// Shape sent to the API: every title and label carries all known languages.
// A group with neither a title nor rows is dropped.
export function toPayload(tables, locale) {
  return {
    tables: tables
      .map((table) => ({
        key: table.key,
        title: { ...table.titles, [locale]: table.title },
        rows: table.rows
          .filter((row) => !isEmpty(row.label) && !isEmpty(row.number))
          .map((row) => ({ label: { ...row.labels, [locale]: row.label }, price: formatPrice(row) })),
      }))
      .filter((table) => !isEmpty(table.title[locale]) || table.rows.length > 0),
  };
}
