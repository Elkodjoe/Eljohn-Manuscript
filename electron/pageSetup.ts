// Page size table shared by the DOCX exporter and print-PDF pipeline.
// Values are width x height in inches (portrait).
export const PAGE_SIZES: Record<string, [number, number]> = {
  A4: [8.27, 11.69],
  Letter: [8.5, 11],
  Legal: [8.5, 14],
  A5: [5.83, 8.27],
}
