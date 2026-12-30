export function isPublishedDoc(entry: {
  data: { title?: string; draft?: boolean };
  body?: string;
}): boolean {
  return (
    entry.data.draft !== true &&
    Boolean(entry.data.title?.trim()) &&
    Boolean(entry.body?.trim())
  );
}
