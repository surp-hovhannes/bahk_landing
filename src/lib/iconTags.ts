/** Keep the original API value as the filter key, separate from its label. */
export function iconTagLabel(value: string): string {
  return value.trim().replace(/[-_]+/g, " ").replace(/(^|\s)\p{Ll}/gu, word => word.toUpperCase());
}

export function iconTags(values: string[] = []) {
  const seen = new Set<string>();
  const tags = [];
  for (const value of values) {
    const label = iconTagLabel(value);
    // The catalog uses both forms for the same subject. Do not stem other names.
    const key = label.toLowerCase().replace(/^martyrs$/, "martyr");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    tags.push({ value, label });
  }
  return tags;
}
