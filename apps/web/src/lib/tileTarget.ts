export interface TileTargetLike {
  tileId: string;
  name: string;
  /** 1-based position of the tile within the page. */
  index: number;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const TILE_REFERENCE =
  /\btile\s*#?\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i;

const GENERIC_NAMES = new Set(["new tile", "untitled", ""]);

export interface ResolveTileTargetOptions<T extends TileTargetLike> {
  tiles: T[];
  prompt: string;
  selectedTileId: string | null;
  /** Tile picked explicitly in the UI; it wins over anything written in the prompt. */
  explicitTileId?: string | null;
}

/**
 * Decides which tile a prompt refers to. Resolution order:
 * explicit UI choice → "tile N" in the prompt → unique tile name in the prompt
 * → currently selected tile → the only tile on the page.
 */
export function resolveTileTarget<T extends TileTargetLike>(
  options: ResolveTileTargetOptions<T>,
): T | null {
  const { tiles, prompt, selectedTileId, explicitTileId } = options;

  if (explicitTileId && explicitTileId !== "auto") {
    const chosen = tiles.find((tile) => tile.tileId === explicitTileId);
    if (chosen) return chosen;
  }

  const match = TILE_REFERENCE.exec(prompt);
  const reference = match?.[1]?.toLowerCase();
  if (reference) {
    const index = /^\d+$/.test(reference)
      ? Number.parseInt(reference, 10)
      : NUMBER_WORDS[reference];
    const byIndex = tiles.find((tile) => tile.index === index);
    if (byIndex) return byIndex;
  }

  const lowerPrompt = prompt.toLowerCase();
  const byName = tiles.filter((tile) => {
    const name = tile.name.trim().toLowerCase();
    return (
      name.length >= 3 && !GENERIC_NAMES.has(name) && lowerPrompt.includes(name)
    );
  });
  if (byName.length === 1) return byName[0] ?? null;

  if (selectedTileId) {
    const selected = tiles.find((tile) => tile.tileId === selectedTileId);
    if (selected) return selected;
  }

  return tiles.length === 1 ? (tiles[0] ?? null) : null;
}
