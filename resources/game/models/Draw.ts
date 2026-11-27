import { EDrawSource } from '../enums/EDrawSource';
import { shuffle } from './Deck';

// Shared card-draw structure, used by the Jogada (Meld) and Descarte (Discard) actions (never an
// independent turn action on its own — see game-concept.md, "Compra"). Pure function: no DB
// access, just transforms the received arrays and returns the new pile state.
//
// The three piles (all card ids, order = bottom→top, top = last element — use .pop()):
// - `deck` (Monte): drawable.
// - `discard` (Descarte): face-down discarded cards, drawable (LIFO).
// - `meldPile` (Bolo): face-up cards from Jogadas. NEVER drawable directly — it is only shuffled
//   back into a new Monte when the Monte runs out mid-draw.
export function drawCards(params: {
  deck: string[];
  discard: string[];
  meldPile: string[];
  quantity: number;
  source: `${EDrawSource}`;
}): {
  drawnCards: string[];
  newDeck: string[];
  newDiscard: string[];
  newMeldPile: string[];
} {
  const { quantity, source } = params;

  let deck = [...params.deck];
  const discard = [...params.discard];
  let meldPile = [...params.meldPile];
  const drawnCards: string[] = [];

  if (source === EDrawSource.DISCARD) {
    for (let i = 0; i < quantity; i++) {
      const card = discard.pop();

      if (!card) break;

      drawnCards.push(card);
    }

    return { drawnCards, newDeck: deck, newDiscard: discard, newMeldPile: meldPile };
  }

  for (let i = 0; i < quantity; i++) {
    if (deck.length === 0) {
      if (meldPile.length === 0) break;

      // Monte exhaustion: shuffle the whole Bolo into a new Monte. The Bolo becomes empty; the
      // Descarte is left alone (it stays a drawable pile on its own).
      deck = shuffle(meldPile);
      meldPile = [];
    }

    const card = deck.pop();

    if (!card) break;

    drawnCards.push(card);
  }

  return { drawnCards, newDeck: deck, newDiscard: discard, newMeldPile: meldPile };
}

// Whether each draw source can be chosen for a draw of `quantity` cards — same rule on the
// server (`drawSourceError` below, used by `POST .../meld` and `.../discard`) and on the client
// (`DrawSourcePicker.tsx`). The Descarte only counts
// if it alone has enough cards. The Monte counts with the Bolo behind it (reshuffle); if neither
// source has enough, the Monte is still allowed and delivers whatever exists (decision 5).
export function drawSourceAvailability({ deckCount, discardCount, meldPileCount, quantity }: {
  deckCount: number;
  discardCount: number;
  meldPileCount: number;
  quantity: number;
}) {
  const discard = discardCount >= quantity;
  const deck = (deckCount + meldPileCount) >= quantity || !discard;

  return { deck, discard };
}

type I18nMessage = { 'pt-br': string; 'es-mx': string; 'en-us': string };

// Validates the draw source sent together with a Jogada/Descarte (body `source`). Returns the
// error message (422) or null. Same rule as the client (`drawSourceAvailability`). The cards of
// the action itself are not in any pile yet, so they never count here.
export function drawSourceError(game: { deck: unknown; discard: unknown; meld_pile: unknown }, source: unknown, quantity: number): I18nMessage | null {
  if (source !== EDrawSource.DECK && source !== EDrawSource.DISCARD) {
    return { 'pt-br': 'Escolha se a compra será do Monte ou do Descarte.', 'es-mx': 'Elige si la compra será del Monte o del Descarte.', 'en-us': 'Choose whether to draw from the Deck or the Discard pile.' };
  }

  const availability = drawSourceAvailability({
    deckCount: (game.deck as string[]).length,
    discardCount: (game.discard as string[]).length,
    meldPileCount: (game.meld_pile as string[]).length,
    quantity,
  });

  if (source === EDrawSource.DISCARD && !availability.discard) {
    return { 'pt-br': 'O Descarte não tem cartas suficientes para esta compra.', 'es-mx': 'El Descarte no tiene cartas suficientes para esta compra.', 'en-us': 'The Discard pile does not have enough cards for this draw.' };
  }

  if (source === EDrawSource.DECK && !availability.deck) {
    return { 'pt-br': 'Não há cartas suficientes no Monte para completar esta compra.', 'es-mx': 'No hay cartas suficientes en el Monte para completar esta compra.', 'en-us': 'There are not enough cards in the Deck to complete this draw.' };
  }

  return null;
}
