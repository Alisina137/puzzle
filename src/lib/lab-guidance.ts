/** Public, editorial guidance for the released Lab engines. No solution data. */
export const labGuidance = {
  "word-search": {summary:"Straight-line word finding", review:"Check the word bank, allowed directions and unintended words before printing."},
  maze: {summary:"Single-path navigation", review:"Check the entrance, exit and line weight at the intended print size."},
  "word-scramble": {summary:"Rearrange letters into words", review:"Review the word source and hints; confirm usage rights before commercial export."},
  crossword: {summary:"Connected Across and Down words", review:"Clues are anagrams or initials, not dictionary definitions. Review clarity and word rights."},
  "secret-code": {summary:"Number-to-letter substitution", review:"Check revealed letters and source rights. The same code represents the same letter."},
  sudoku: {summary:"Unique number-grid solution", review:"Review clue density and solver evidence; a difficulty label is not a human playtest."},
  kakuro: {summary:"Number runs with sum clues", review:"Check sum clues and run readability at print size; review the verified solution separately."},
  nonogram: {summary:"Picture logic from run clues", review:"Check row and column clues at print size. Verify the intended image is readable."},
  "mirror-drawing": {summary:"Reflect line art across an axis", review:"Check axis alignment and line clarity. Uploaded artwork requires a rights review."},
  "odd-one-out": {summary:"Find the differing symbol", review:"Confirm each row's stated rule is clear and only one choice differs."},
} as const;
export type LabSlug=keyof typeof labGuidance;
