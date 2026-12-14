// search.ts
export function words(text: string) {
  // TODO(#5): split Hindi text by Unicode words, not by spaces only.
  return text.toLowerCase().split(" ");
}

// TODO(#12): add search suggestions.
