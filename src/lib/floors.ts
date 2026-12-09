const ORDINAL_FLOOR_NAMES: Record<number, string> = {
  0: "Ground Floor",
  1: "First Floor",
  2: "Second Floor",
  3: "Third Floor",
  4: "Fourth Floor",
  5: "Fifth Floor",
  6: "Sixth Floor",
  7: "Seventh Floor",
  8: "Eighth Floor",
  9: "Ninth Floor",
  10: "Tenth Floor",
};

export function defaultFloorNameForLevel(level: number): string {
  return ORDINAL_FLOOR_NAMES[level] ?? `Floor ${level}`;
}

export function generateFloorSpecs(params: {
  count: number;
  includeGroundFloor: boolean;
  existingLevels?: number[];
  existingNames?: string[];
}): Array<{ level: number; name: string }> {
  const count = Math.max(0, Math.min(50, Math.floor(params.count)));
  if (count <= 0) return [];

  const usedLevels = new Set(params.existingLevels ?? []);
  const usedNames = new Set((params.existingNames ?? []).map((n) => n.trim().toLowerCase()));
  const result: Array<{ level: number; name: string }> = [];

  let nextLevel = usedLevels.size > 0
    ? Math.max(...usedLevels) + 1
    : params.includeGroundFloor
      ? 0
      : 1;

  if (params.includeGroundFloor && !usedLevels.has(0)) {
    const candidateName = usedNames.has("ground floor") ? "Level 0" : "Ground Floor";
    usedLevels.add(0);
    usedNames.add(candidateName.toLowerCase());
    result.push({ level: 0, name: candidateName });
    if (nextLevel === 0) nextLevel = 1;
  }

  while (result.length < count) {
    while (usedLevels.has(nextLevel)) {
      nextLevel += 1;
    }
    let name = defaultFloorNameForLevel(nextLevel);
    if (usedNames.has(name.toLowerCase())) {
      name = `Floor ${nextLevel}`;
    }
    if (usedNames.has(name.toLowerCase())) {
      name = `Level ${nextLevel}`;
    }
    usedLevels.add(nextLevel);
    usedNames.add(name.toLowerCase());
    result.push({ level: nextLevel, name });
    nextLevel += 1;
  }

  return result;
}
