import type { GraphNode } from "@/features/navigation/findRoute";

export type VisitorNeedKey =
  | "admissions"
  | "food"
  | "washrooms"
  | "parking"
  | "health"
  | "library"
  | "academics"
  | "sports";

export type VisitorNeedSpec = {
  key: VisitorNeedKey;
  label: string;
  shortLabel: string;
  description: string;
  keywords: string[];
  fallbackBuildingCodes: string[];
};

export const VISITOR_NEEDS: VisitorNeedSpec[] = [
  {
    key: "admissions",
    label: "Admissions & Enquiry",
    shortLabel: "Admissions",
    description: "Admissions office, enquiry counter & administrative helpdesk",
    keywords: ["admission", "enquiry", "inquiry", "administrative", "admin", "office", "reception", "adm-blk"],
    fallbackBuildingCodes: ["ADM-BLK"],
  },
  {
    key: "food",
    label: "Food & Canteen",
    shortLabel: "Food & Canteen",
    description: "Food court, student dining, coffee & snacks",
    keywords: ["food", "canteen", "dining", "cafe", "bakery", "juice", "cafeteria", "adm-blk"],
    fallbackBuildingCodes: ["ADM-BLK"],
  },
  {
    key: "washrooms",
    label: "Washrooms & Restrooms",
    shortLabel: "Washrooms",
    description: "Public and accessible restrooms on ground floors",
    keywords: ["washroom", "restroom", "toilet", "bathroom", "lavatory", "adm-blk", "cv-blk", "sv-blk"],
    fallbackBuildingCodes: ["ADM-BLK", "CV-BLK", "SV-BLK"],
  },
  {
    key: "parking",
    label: "Visitor Parking",
    shortLabel: "Parking",
    description: "Main gate two/four-wheeler and EV parking bays",
    keywords: ["parking", "gate", "entrance", "vehicle"],
    fallbackBuildingCodes: ["ADM-BLK"],
  },
  {
    key: "health",
    label: "Health & First Aid",
    shortLabel: "Health",
    description: "Medical clinic, doctor & emergency first aid",
    keywords: ["health", "medical", "clinic", "first-aid", "first aid", "wellness", "hlt-blk"],
    fallbackBuildingCodes: ["HLT-BLK"],
  },
  {
    key: "library",
    label: "Central Library",
    shortLabel: "Library",
    description: "Reading halls, borrowing desk & digital journals",
    keywords: ["library", "reading", "digital library", "lib-blk"],
    fallbackBuildingCodes: ["LIB-BLK"],
  },
  {
    key: "academics",
    label: "Classrooms & Labs",
    shortLabel: "Academics",
    description: "Engineering blocks, lecture halls & labs",
    keywords: ["visvesvaraya", "raman", "seminar", "classroom", "lab", "academic", "sv-blk", "cv-blk"],
    fallbackBuildingCodes: ["SV-BLK", "CV-BLK"],
  },
  {
    key: "sports",
    label: "Sports & Ground",
    shortLabel: "Sports",
    description: "Indoor sports arena, gym & outdoor ground",
    keywords: ["sports", "ground", "arena", "recreation", "gym", "spt-blk"],
    fallbackBuildingCodes: ["SPT-BLK"],
  },
];

export type NeedSearchCandidate = {
  nodes: GraphNode[];
  buildings: Array<{ id: string; name: string; code: string | null }>;
  facilities: Array<{ id: string; name: string; category?: string | null; building_id: string | null }>;
  markers?: Array<{ label: string; building_id?: string | null; x: number; y: number }>;
};

export function resolveVisitorNeedTarget(
  needOrQuery: string,
  data: NeedSearchCandidate,
): { nodeId: string; summary: string; matchedBuildingId?: string | null } {
  const normalized = needOrQuery.trim().toLowerCase();
  if (!normalized || !data.nodes.length) return { nodeId: "", summary: "" };

  const spec = VISITOR_NEEDS.find((item) => item.key === normalized);
  const terms = spec ? spec.keywords : [normalized];

  // 1. Match public facility by name or category
  for (const term of terms) {
    const facility = data.facilities.find(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        (item.category ?? "").toLowerCase() === term,
    );
    if (facility) {
      if (facility.building_id) {
        const nodeByBuilding = data.nodes.find((node) => node.building_id === facility.building_id);
        if (nodeByBuilding) {
          return {
            nodeId: nodeByBuilding.id,
            summary: `${facility.name} (${nodeByBuilding.label ?? "Campus block"})`,
            matchedBuildingId: facility.building_id,
          };
        }
      }
      if (facility.category?.toLowerCase() === "parking" || facility.name.toLowerCase().includes("gate")) {
        const gateNode = data.nodes.find((node) => (node.label ?? node.node_type).toLowerCase().includes("entrance"));
        if (gateNode) {
          return {
            nodeId: gateNode.id,
            summary: `${facility.name} (near ${gateNode.label ?? "Main Entrance"})`,
            matchedBuildingId: null,
          };
        }
      }
    }
  }

  // 2. Match map marker label
  for (const term of terms) {
    const marker = data.markers?.find((item) => item.label.toLowerCase().includes(term));
    if (marker) {
      const matchedNode =
        (marker.building_id && data.nodes.find((node) => node.building_id === marker.building_id)) ||
        data.nodes.find((node) => Math.hypot(node.x - marker.x, node.y - marker.y) < 0.03);
      if (matchedNode) {
        return {
          nodeId: matchedNode.id,
          summary: marker.label,
          matchedBuildingId: marker.building_id ?? null,
        };
      }
    }
  }

  // 3. Match building name/code or fallback building codes
  const buildingCandidates = [
    ...terms,
    ...(spec?.fallbackBuildingCodes.map((code) => code.toLowerCase()) ?? []),
  ];
  for (const term of buildingCandidates) {
    const building = data.buildings.find(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        (item.code ?? "").toLowerCase().includes(term),
    );
    if (building) {
      const node = data.nodes.find((item) => item.building_id === building.id);
      if (node) {
        return {
          nodeId: node.id,
          summary: spec
            ? `${spec.shortLabel} — routed to ${building.name}`
            : building.name,
          matchedBuildingId: building.id,
        };
      }
    }
  }

  // 4. Match route node label directly
  for (const term of terms) {
    const directNode = data.nodes.find((node) => (node.label ?? node.node_type).toLowerCase().includes(term));
    if (directNode) {
      return {
        nodeId: directNode.id,
        summary: directNode.label ?? directNode.node_type,
        matchedBuildingId: directNode.building_id,
      };
    }
  }

  return { nodeId: "", summary: "" };
}
