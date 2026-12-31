export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export function friendlyFilename(filename: string) {
  const text = filename.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function shortId(id: string) {
  return id.slice(0, 8).toUpperCase();
}
