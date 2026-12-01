/** Words written in lower case inside a Spanish name ("María de los Ángeles"), unless first. */
const PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "e", "van", "von", "der", "da", "do", "dos", "das"]);

/** Capitalizes the first letter of every run of letters ("o'higgins" → "O'Higgins"). */
function capitalizeWord(word: string): string {
  let out = "";
  let prevIsLetter = false;
  for (const ch of word) {
    const isLetter = ch.toLocaleLowerCase("es") !== ch.toLocaleUpperCase("es");
    out += isLetter ? (prevIsLetter ? ch.toLocaleLowerCase("es") : ch.toLocaleUpperCase("es")) : ch;
    prevIsLetter = isLetter;
  }
  return out;
}

/**
 * Normalizes the capitalization of a name: "VALENTINA andrea rojas DE LA fuente" →
 * "Valentina Andrea Rojas de la Fuente".
 */
export function formatName(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word, i) => {
      const lower = word.toLocaleLowerCase("es");
      return i > 0 && PARTICLES.has(lower) ? lower : capitalizeWord(word);
    })
    .join(" ");
}

/** Make a string safe to use as a file name. */
export function safeFileName(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").trim() || "diploma";
}

/** One `.pdf` file name per name, made safe and unique ("x.pdf", "x (2).pdf", …). */
export function pdfFileNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const base = safeFileName(name);
    let file = `${base}.pdf`;
    for (let i = 2; used.has(file); i++) file = `${base} (${i}).pdf`;
    used.add(file);
    return file;
  });
}
