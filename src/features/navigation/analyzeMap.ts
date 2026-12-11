export type PixelGrid = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type DetectedBlock = {
  id: string;
  x: number;
  y: number;
  entranceX: number;
  entranceY: number;
  areaRatio: number;
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
};

export type BuildingTarget = {
  id: string;
  name: string;
  code?: string | null;
};

export type ExistingMapMarker = {
  building_id: string | null;
  label: string;
  x: number;
  y: number;
};

export type AnalyzedNode = {
  key: string;
  label: string;
  nodeType: "entrance" | "junction";
  x: number;
  y: number;
  buildingId: string | null;
};

export type AnalyzedEdge = {
  fromKey: string;
  toKey: string;
  distanceM: number;
};

export type MapAnalysisResult = {
  gridWidth: number;
  gridHeight: number;
  walkableRatio: number;
  walkableMask: Uint8Array;
  detectedBlocks: DetectedBlock[];
  entrance: { x: number; y: number };
  nodes: AnalyzedNode[];
  edges: AnalyzedEdge[];
  matchedBuildingCount: number;
};

type GridPoint = { gx: number; gy: number };

const DEFAULT_CAMPUS_WIDTH_METERS = 260;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(0.98, Math.max(0.02, value));
}

function classifyGrid(grid: PixelGrid): {
  walkableMask: Uint8Array;
  structureMask: Uint8Array;
  grassMask: Uint8Array;
  walkableRatio: number;
} {
  const { width, height, data } = grid;
  const total = width * height;
  const lum = new Float32Array(total);
  const chroma = new Float32Array(total);
  const alpha = new Uint8Array(total);
  const isGreen = new Uint8Array(total);

  let lumSum = 0;
  let opaqueCount = 0;

  for (let i = 0; i < total; i += 1) {
    const offset = i * 4;
    const r = data[offset] ?? 255;
    const g = data[offset + 1] ?? 255;
    const b = data[offset + 2] ?? 255;
    const a = data[offset + 3] ?? 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const c = Math.max(r, g, b) - Math.min(r, g, b);
    lum[i] = l;
    chroma[i] = c;
    alpha[i] = a;
    if (g > r + 14 && g > b + 12 && l > 75 && l < 235) {
      isGreen[i] = 1;
    }
    if (a >= 30) {
      lumSum += l;
      opaqueCount += 1;
    }
  }

  const meanLum = opaqueCount > 0 ? lumSum / opaqueCount : 240;
  const isLightMap = meanLum >= 140;

  const walkableMask = new Uint8Array(total);
  const structureMask = new Uint8Array(total);
  const grassMask = new Uint8Array(total);
  let walkableCount = 0;

  for (let i = 0; i < total; i += 1) {
    if (alpha[i] < 30) {
      walkableMask[i] = 1;
      walkableCount += 1;
      continue;
    }
    const l = lum[i];
    const c = chroma[i];
    if (isGreen[i]) {
      // Treat lawns/trees as secondary traversable area so paths stay on roads/walkways
      walkableMask[i] = 1;
      grassMask[i] = 1;
      continue;
    }
    if (isLightMap) {
      const isStructure = (c > 30 && l < 236) || l < 170;
      if (isStructure) {
        structureMask[i] = 1;
      } else {
        walkableMask[i] = 1;
        walkableCount += 1;
      }
    } else {
      const isStructure = c > 38 || l > 188;
      if (isStructure) {
        structureMask[i] = 1;
      } else {
        walkableMask[i] = 1;
        walkableCount += 1;
      }
    }
  }

  return {
    walkableMask,
    structureMask,
    grassMask,
    walkableRatio: total > 0 ? walkableCount / total : 0,
  };
}

function findNearestWalkableCell(
  walkableMask: Uint8Array,
  width: number,
  height: number,
  startX: number,
  startY: number,
): GridPoint {
  const sx = Math.min(width - 1, Math.max(0, startX));
  const sy = Math.min(height - 1, Math.max(0, startY));
  if (walkableMask[sy * width + sx] === 1) return { gx: sx, gy: sy };

  const visited = new Uint8Array(width * height);
  const queue: number[] = [sy * width + sx];
  visited[sy * width + sx] = 1;
  let head = 0;

  while (head < queue.length) {
    const idx = queue[head++];
    const gx = idx % width;
    const gy = Math.floor(idx / width);
    if (walkableMask[idx] === 1) return { gx, gy };

    const neighbors = [
      gx > 0 ? idx - 1 : -1,
      gx < width - 1 ? idx + 1 : -1,
      gy > 0 ? idx - width : -1,
      gy < height - 1 ? idx + width : -1,
    ];
    for (const next of neighbors) {
      if (next >= 0 && !visited[next]) {
        visited[next] = 1;
        queue.push(next);
      }
    }
  }
  return { gx: sx, gy: sy };
}

function detectBlockComponents(
  structureMask: Uint8Array,
  walkableMask: Uint8Array,
  width: number,
  height: number,
): DetectedBlock[] {
  const total = width * height;
  const visited = new Uint8Array(total);
  const minArea = Math.max(6, Math.floor(total * 0.004));
  const maxArea = Math.floor(total * 0.38);
  const rawBlocks: DetectedBlock[] = [];

  for (let start = 0; start < total; start += 1) {
    if (structureMask[start] !== 1 || visited[start]) continue;

    const queue = [start];
    visited[start] = 1;
    let head = 0;
    let sumX = 0;
    let sumY = 0;
    let minGx = width;
    let maxGx = 0;
    let minGy = height;
    let maxGy = 0;

    while (head < queue.length) {
      const idx = queue[head++];
      const gx = idx % width;
      const gy = Math.floor(idx / width);
      sumX += gx;
      sumY += gy;
      if (gx < minGx) minGx = gx;
      if (gx > maxGx) maxGx = gx;
      if (gy < minGy) minGy = gy;
      if (gy > maxGy) maxGy = gy;

      const neighbors = [
        gx > 0 ? idx - 1 : -1,
        gx < width - 1 ? idx + 1 : -1,
        gy > 0 ? idx - width : -1,
        gy < height - 1 ? idx + width : -1,
      ];
      for (const next of neighbors) {
        if (next >= 0 && structureMask[next] === 1 && !visited[next]) {
          visited[next] = 1;
          queue.push(next);
        }
      }
    }

    const area = queue.length;
    if (area < minArea || area > maxArea) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const entranceCell = findNearestWalkableCell(
      walkableMask,
      width,
      height,
      Math.round(cx),
      Math.min(height - 1, maxGy + 1),
    );

    rawBlocks.push({
      id: "",
      x: clampUnit((cx + 0.5) / width),
      y: clampUnit((cy + 0.5) / height),
      entranceX: clampUnit((entranceCell.gx + 0.5) / width),
      entranceY: clampUnit((entranceCell.gy + 0.5) / height),
      areaRatio: area / total,
      bounds: {
        minX: minGx / width,
        minY: minGy / height,
        maxX: (maxGx + 1) / width,
        maxY: (maxGy + 1) / height,
      },
    });
  }

  // Sort by significance first to merge nearby duplicate fragments, then reading order
  rawBlocks.sort((a, b) => b.areaRatio - a.areaRatio);
  const merged: DetectedBlock[] = [];
  for (const candidate of rawBlocks) {
    const duplicate = merged.some(
      (kept) => Math.hypot(kept.x - candidate.x, kept.y - candidate.y) < 0.055,
    );
    if (!duplicate) {
      merged.push(candidate);
    }
    if (merged.length >= 24) break;
  }

  merged.sort((a, b) => {
    const rowDiff = Math.round(a.y * 5) - Math.round(b.y * 5);
    if (rowDiff !== 0) return rowDiff;
    return a.x - b.x;
  });

  return merged.map((block, index) => ({
    ...block,
    id: `detected-block-${index + 1}`,
  }));
}

function detectMainEntrance(
  walkableMask: Uint8Array,
  width: number,
  height: number,
): { x: number; y: number } {
  const targetGx = Math.floor(width / 2);
  let best: GridPoint | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  const minRow = Math.floor(height * 0.72);
  for (let gy = height - 2; gy >= minRow; gy -= 1) {
    for (let gx = 1; gx < width - 1; gx += 1) {
      if (walkableMask[gy * width + gx] !== 1) continue;
      const distCenter = Math.abs(gx - targetGx) / width;
      const distBottom = (height - 1 - gy) / height;
      const score = distCenter * 0.7 + distBottom * 1.2;
      if (score < bestScore) {
        bestScore = score;
        best = { gx, gy };
      }
    }
  }

  if (!best) {
    best = findNearestWalkableCell(walkableMask, width, height, targetGx, Math.floor(height * 0.9));
  }

  return {
    x: clampUnit((best.gx + 0.5) / width),
    y: clampUnit((best.gy + 0.5) / height),
  };
}

function getEdgeDistanceRatio(gx: number, gy: number, width: number, height: number): number {
  const rx = Math.min(gx, width - 1 - gx) / Math.max(1, width - 1);
  const ry = Math.min(gy, height - 1 - gy) / Math.max(1, height - 1);
  return Math.min(rx, ry);
}

const BOUNDARY_BLOCK_RATIO = 0.055;
const BOUNDARY_PENALTY_RATIO = 0.085;

function buildClearancePenalty(
  walkableMask: Uint8Array,
  width: number,
  height: number,
  grassMask?: Uint8Array,
): Float32Array {
  const total = width * height;
  const clearance = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    if (walkableMask[i] !== 1) {
      clearance[i] = 18;
      continue;
    }
    const gx = i % width;
    const gy = Math.floor(i / width);
    const edgeDist = getEdgeDistanceRatio(gx, gy, width, height);
    if (edgeDist < BOUNDARY_BLOCK_RATIO) {
      clearance[i] = 28;
      continue;
    }
    if (edgeDist < BOUNDARY_PENALTY_RATIO) {
      clearance[i] = 16;
      continue;
    }
    if (grassMask?.[i] === 1) {
      clearance[i] = 4.5;
      continue;
    }
    let touchesWall = false;
    for (let dy = -1; dy <= 1 && !touchesWall; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          if (walkableMask[ny * width + nx] !== 1) {
            touchesWall = true;
            break;
          }
        }
      }
    }
    clearance[i] = touchesWall ? 1.55 : 1.0;
  }
  return clearance;
}

function buildInteriorWalkableMask(
  walkableMask: Uint8Array,
  width: number,
  height: number,
  start: GridPoint,
  goal: GridPoint,
): Uint8Array {
  const mask = new Uint8Array(walkableMask);
  const entryRadius = Math.max(3, Math.ceil(Math.min(width, height) * 0.08));
  for (let gy = 0; gy < height; gy += 1) {
    for (let gx = 0; gx < width; gx += 1) {
      const idx = gy * width + gx;
      if (mask[idx] !== 1) continue;
      if (getEdgeDistanceRatio(gx, gy, width, height) >= BOUNDARY_BLOCK_RATIO) continue;
      const nearStart = Math.hypot(gx - start.gx, gy - start.gy) <= entryRadius;
      const nearGoal = Math.hypot(gx - goal.gx, gy - goal.gy) <= entryRadius;
      if (!nearStart && !nearGoal) {
        mask[idx] = 0;
      }
    }
  }
  return mask;
}

const GRID_DIRECTIONS = [
  [-1, 0, 1],
  [1, 0, 1],
  [0, -1, 1],
  [0, 1, 1],
  [-1, -1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [1, 1, Math.SQRT2],
] as const;

function runGridAStar(
  walkableMask: Uint8Array,
  costMultiplier: Float32Array,
  width: number,
  height: number,
  start: GridPoint,
  goal: GridPoint,
  allowObstacles: boolean,
): Int32Array | null {
  const total = width * height;
  const startIdx = start.gy * width + start.gx;
  const goalIdx = goal.gy * width + goal.gx;

  const gScore = new Float32Array(total).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const openSet: Array<{ idx: number; f: number }> = [];

  const heuristic = (gx: number, gy: number) => Math.hypot(goal.gx - gx, goal.gy - gy);
  gScore[startIdx] = 0;
  openSet.push({ idx: startIdx, f: heuristic(start.gx, start.gy) });

  while (openSet.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < openSet.length; i += 1) {
      if (openSet[i].f < openSet[bestPos].f) bestPos = i;
    }
    const current = openSet[bestPos];
    openSet[bestPos] = openSet[openSet.length - 1];
    openSet.pop();

    if (current.idx === goalIdx) return cameFrom;
    if (closed[current.idx]) continue;
    closed[current.idx] = 1;

    const cx = current.idx % width;
    const cy = Math.floor(current.idx / width);

    for (const [dx, dy, stepCost] of GRID_DIRECTIONS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nextIdx = ny * width + nx;
      if (closed[nextIdx]) continue;
      if (!allowObstacles) {
        if (walkableMask[nextIdx] !== 1) continue;
        if (
          dx !== 0 &&
          dy !== 0 &&
          (walkableMask[cy * width + nx] !== 1 || walkableMask[ny * width + cx] !== 1)
        ) {
          continue;
        }
      }

      const tentativeG = gScore[current.idx] + stepCost * costMultiplier[nextIdx];
      if (tentativeG < gScore[nextIdx]) {
        cameFrom[nextIdx] = current.idx;
        gScore[nextIdx] = tentativeG;
        openSet.push({ idx: nextIdx, f: tentativeG + heuristic(nx, ny) });
      }
    }
  }

  return null;
}

export function findWalkableGridPath(
  walkableMask: Uint8Array,
  width: number,
  height: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  clearance?: Float32Array,
): Array<{ x: number; y: number }> {
  if (width <= 1 || height <= 1) return [from, to];

  const start = findNearestWalkableCell(
    walkableMask,
    width,
    height,
    Math.round(from.x * (width - 1)),
    Math.round(from.y * (height - 1)),
  );
  const goal = findNearestWalkableCell(
    walkableMask,
    width,
    height,
    Math.round(to.x * (width - 1)),
    Math.round(to.y * (height - 1)),
  );

  if (start.gx === goal.gx && start.gy === goal.gy) {
    return [from, to];
  }

  const costMultiplier = clearance ?? buildClearancePenalty(walkableMask, width, height);
  const interiorMask = buildInteriorWalkableMask(walkableMask, width, height, start, goal);
  const startIdx = start.gy * width + start.gx;
  const goalIdx = goal.gy * width + goal.gx;

  const cameFrom =
    runGridAStar(interiorMask, costMultiplier, width, height, start, goal, false) ??
    runGridAStar(walkableMask, costMultiplier, width, height, start, goal, false) ??
    runGridAStar(walkableMask, costMultiplier, width, height, start, goal, true);

  if (!cameFrom || cameFrom[goalIdx] === -1) {
    return [from, to];
  }

  const rawPoints: Array<{ x: number; y: number }> = [];
  let cursor = goalIdx;
  while (cursor !== -1) {
    const gx = cursor % width;
    const gy = Math.floor(cursor / width);
    rawPoints.unshift({
      x: clampUnit((gx + 0.5) / width),
      y: clampUnit((gy + 0.5) / height),
    });
    if (cursor === startIdx) break;
    cursor = cameFrom[cursor];
  }

  rawPoints[0] = { x: clampUnit(from.x), y: clampUnit(from.y) };
  rawPoints[rawPoints.length - 1] = { x: clampUnit(to.x), y: clampUnit(to.y) };

  return simplifyPolyline(rawPoints, 0.018);
}

function perpendicularDistance(
  point: { x: number; y: number },
  lineStart: { x: number; y: number },
  lineEnd: { x: number; y: number },
): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const mag = Math.hypot(dx, dy);
  if (mag < 1e-6) return Math.hypot(point.x - lineStart.x, point.y - lineStart.y);
  return Math.abs(dy * point.x - dx * point.y + lineEnd.x * lineStart.y - lineEnd.y * lineStart.x) / mag;
}

export function simplifyPolyline(
  points: Array<{ x: number; y: number }>,
  epsilon: number,
): Array<{ x: number; y: number }> {
  if (points.length <= 2) return points;

  let maxDist = 0;
  let splitIndex = 0;
  const start = points[0];
  const end = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i += 1) {
    const dist = perpendicularDistance(points[i], start, end);
    if (dist > maxDist) {
      maxDist = dist;
      splitIndex = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPolyline(points.slice(0, splitIndex + 1), epsilon);
    const right = simplifyPolyline(points.slice(splitIndex), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [start, end];
}

function fallbackBlockPosition(index: number, total: number): { x: number; y: number } {
  const cols = Math.min(3, Math.max(1, total));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: clampUnit((col + 0.5) / cols * 0.76 + 0.12),
    y: clampUnit((row + 0.5) / rows * 0.58 + 0.14),
  };
}

export function analyzeMapImageData(
  grid: PixelGrid,
  options: {
    buildings?: BuildingTarget[];
    existingMarkers?: ExistingMapMarker[];
    campusScaleMeters?: number;
  } = {},
): MapAnalysisResult {
  const { width, height } = grid;
  const scaleMeters = options.campusScaleMeters ?? DEFAULT_CAMPUS_WIDTH_METERS;
  const { walkableMask, structureMask, grassMask, walkableRatio } = classifyGrid(grid);
  const detectedBlocks = detectBlockComponents(structureMask, walkableMask, width, height);
  const entrance = detectMainEntrance(walkableMask, width, height);
  const clearance = buildClearancePenalty(walkableMask, width, height, grassMask);

  const existingByBuildingId = new Map<string, ExistingMapMarker>();
  for (const marker of options.existingMarkers ?? []) {
    if (marker.building_id && !existingByBuildingId.has(marker.building_id)) {
      existingByBuildingId.set(marker.building_id, marker);
    }
  }

  const usedDetected = new Set<number>();
  const blockNodes: AnalyzedNode[] = [];
  const buildings = options.buildings ?? [];
  let matchedBuildingCount = 0;

  if (buildings.length > 0) {
    buildings.forEach((building, index) => {
      const existing = existingByBuildingId.get(building.id);
      if (existing) {
        const entryCell = findNearestWalkableCell(
          walkableMask,
          width,
          height,
          Math.round(existing.x * (width - 1)),
          Math.round(existing.y * (height - 1)),
        );
        matchedBuildingCount += 1;
        blockNodes.push({
          key: `block:${building.id}`,
          label: building.name,
          nodeType: "entrance",
          x: clampUnit(existing.x),
          y: clampUnit(existing.y),
          buildingId: building.id,
        });
        // Mark closest detected block as used so remaining buildings don't overlap it
        let closestIdx = -1;
        let closestDist = 0.08;
        detectedBlocks.forEach((block, blockIdx) => {
          if (usedDetected.has(blockIdx)) return;
          const dist = Math.hypot(block.x - existing.x, block.y - existing.y);
          if (dist < closestDist) {
            closestDist = dist;
            closestIdx = blockIdx;
          }
        });
        if (closestIdx >= 0) usedDetected.add(closestIdx);
        void entryCell;
        return;
      }

      const availableIdx = detectedBlocks.findIndex((_, blockIdx) => !usedDetected.has(blockIdx));
      if (availableIdx >= 0) {
        usedDetected.add(availableIdx);
        const block = detectedBlocks[availableIdx];
        matchedBuildingCount += 1;
        blockNodes.push({
          key: `block:${building.id}`,
          label: building.name,
          nodeType: "entrance",
          x: block.x,
          y: block.y,
          buildingId: building.id,
        });
      } else {
        const fallback = fallbackBlockPosition(index, buildings.length);
        blockNodes.push({
          key: `block:${building.id}`,
          label: building.name,
          nodeType: "entrance",
          x: fallback.x,
          y: fallback.y,
          buildingId: building.id,
        });
      }
    });
  } else {
    detectedBlocks.forEach((block, index) => {
      blockNodes.push({
        key: block.id,
        label: `Block ${index + 1}`,
        nodeType: "entrance",
        x: block.x,
        y: block.y,
        buildingId: null,
      });
    });
  }

  const nodes: AnalyzedNode[] = [
    {
      key: "main-entrance",
      label: "Main Entrance",
      nodeType: "entrance",
      x: entrance.x,
      y: entrance.y,
      buildingId: null,
    },
    ...blockNodes,
  ];

  const edgeMap = new Map<string, AnalyzedEdge>();
  const junctions: AnalyzedNode[] = [];
  let junctionCount = 0;

  const findOrCreateJunction = (point: { x: number; y: number }): string => {
    for (const existing of nodes) {
      if (Math.hypot(existing.x - point.x, existing.y - point.y) < 0.045) {
        return existing.key;
      }
    }
    for (const existing of junctions) {
      if (Math.hypot(existing.x - point.x, existing.y - point.y) < 0.045) {
        return existing.key;
      }
    }
    junctionCount += 1;
    const key = `junction-${junctionCount}`;
    junctions.push({
      key,
      label: `Walkway Junction ${junctionCount}`,
      nodeType: "junction",
      x: clampUnit(point.x),
      y: clampUnit(point.y),
      buildingId: null,
    });
    return key;
  };

  const addUndirectedEdge = (fromKey: string, toKey: string) => {
    if (fromKey === toKey) return;
    const allNodes = [...nodes, ...junctions];
    const fromNode = allNodes.find((item) => item.key === fromKey);
    const toNode = allNodes.find((item) => item.key === toKey);
    if (!fromNode || !toNode) return;
    const [a, b] = fromKey < toKey ? [fromKey, toKey] : [toKey, fromKey];
    const edgeKey = `${a}->${b}`;
    if (edgeMap.has(edgeKey)) return;
    const distanceM = Math.max(
      3,
      Math.round(Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y) * scaleMeters),
    );
    edgeMap.set(edgeKey, { fromKey: a, toKey: b, distanceM });
  };

  const connectViaWalkablePath = (fromNode: AnalyzedNode, toNode: AnalyzedNode) => {
    const polyline = findWalkableGridPath(
      walkableMask,
      width,
      height,
      { x: fromNode.x, y: fromNode.y },
      { x: toNode.x, y: toNode.y },
      clearance,
    );

    const stepKeys: string[] = [fromNode.key];
    for (let i = 1; i < polyline.length - 1; i += 1) {
      stepKeys.push(findOrCreateJunction(polyline[i]));
    }
    stepKeys.push(toNode.key);

    for (let i = 0; i < stepKeys.length - 1; i += 1) {
      addUndirectedEdge(stepKeys[i], stepKeys[i + 1]);
    }
  };

  // Connect Main Entrance to every block via the analyzed walkable corridors
  for (const blockNode of blockNodes) {
    connectViaWalkablePath(nodes[0], blockNode);
  }

  // Connect each block to its 2 nearest neighbor blocks so inter-block routes follow campus paths
  for (let i = 0; i < blockNodes.length; i += 1) {
    const neighbors = blockNodes
      .map((candidate, idx) => ({
        idx,
        dist: Math.hypot(blockNodes[i].x - candidate.x, blockNodes[i].y - candidate.y),
      }))
      .filter((item) => item.idx !== i)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 2);

    for (const neighbor of neighbors) {
      connectViaWalkablePath(blockNodes[i], blockNodes[neighbor.idx]);
    }
  }

  return {
    gridWidth: width,
    gridHeight: height,
    walkableRatio,
    walkableMask,
    detectedBlocks,
    entrance,
    nodes: [...nodes, ...junctions],
    edges: [...edgeMap.values()],
    matchedBuildingCount,
  };
}

function sampleSourceToGrid(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDim = 220,
): { grid: PixelGrid; width: number; height: number } {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, maxDim / Math.max(safeW, safeH));
  const width = Math.max(24, Math.round(safeW * scale));
  const height = Math.max(24, Math.round(safeH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Canvas 2D context is unavailable for map analysis.");
  }
  context.drawImage(source, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);

  return {
    grid: {
      width,
      height,
      data: imageData.data,
    },
    width: safeW,
    height: safeH,
  };
}

export async function loadPixelGridFromBlob(
  blob: Blob,
  maxDim = 220,
): Promise<{ grid: PixelGrid; width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    try {
      return sampleSourceToGrid(bitmap, bitmap.width, bitmap.height, maxDim);
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode map image."));
      element.src = objectUrl;
    });
    return sampleSourceToGrid(img, img.naturalWidth, img.naturalHeight, maxDim);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export type CachedWalkableGrid = {
  width: number;
  height: number;
  walkableMask: Uint8Array;
  clearance: Float32Array;
  walkableRatio: number;
};

const walkableGridCache = new Map<string, CachedWalkableGrid>();

export function clearWalkableGridCache() {
  walkableGridCache.clear();
}

export async function loadWalkableGridFromUrl(
  imageUrl: string,
  maxDim = 240,
): Promise<CachedWalkableGrid> {
  const cached = walkableGridCache.get(imageUrl);
  if (cached) return cached;

  const { grid } = await loadPixelGridFromUrl(imageUrl, maxDim);
  const { walkableMask, grassMask, walkableRatio } = classifyGrid(grid);
  const clearance = buildClearancePenalty(walkableMask, grid.width, grid.height, grassMask);

  const entry: CachedWalkableGrid = {
    width: grid.width,
    height: grid.height,
    walkableMask,
    clearance,
    walkableRatio,
  };
  walkableGridCache.set(imageUrl, entry);
  return entry;
}

export async function computeAiWalkablePathFromUrl(params: {
  imageUrl: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  maxDim?: number;
}): Promise<{ points: Array<{ x: number; y: number }>; walkableRatio: number }> {
  const grid = await loadWalkableGridFromUrl(params.imageUrl, params.maxDim ?? 240);
  const points = findWalkableGridPath(
    grid.walkableMask,
    grid.width,
    grid.height,
    params.from,
    params.to,
    grid.clearance,
  );
  return { points, walkableRatio: grid.walkableRatio };
}

export async function loadPixelGridFromUrl(
  imageUrl: string,
  maxDim = 220,
): Promise<{ grid: PixelGrid; width: number; height: number }> {
  const controller = new AbortController();
  const fetchTimeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(imageUrl, { signal: controller.signal });
    if (response.ok) {
      const blob = await response.blob();
      return await loadPixelGridFromBlob(blob, maxDim);
    }
  } catch {
    // Fall back to CORS-enabled HTMLImageElement below
  } finally {
    window.clearTimeout(fetchTimeout);
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    const timer = window.setTimeout(() => {
      reject(new Error("Timed out loading map image for analysis."));
    }, 5000);
    element.crossOrigin = "anonymous";
    element.onload = () => {
      window.clearTimeout(timer);
      resolve(element);
    };
    element.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("Could not load map image for analysis."));
    };
    element.src = imageUrl;
  });
  return sampleSourceToGrid(img, img.naturalWidth, img.naturalHeight, maxDim);
}
