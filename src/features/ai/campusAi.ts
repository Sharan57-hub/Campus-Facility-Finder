import {
  computeRouteMetrics,
  describeRouteSteps,
  findDefaultStartNodeId,
  resolveDestinationNodeId,
  type GraphNode,
} from "@/features/navigation/findRoute";
import { buildLocationChoices, computeCampusRoute } from "@/features/navigation/planCampusRoute";
import { resolveVisitorNeedTarget, VISITOR_NEEDS } from "@/features/navigation/visitorNeeds";
import { getCampusMap, getMapImageUrl, listMapMarkers, listMapNodes, listPublicCampuses } from "@/services/campus";
import { requireSupabase, supabase } from "@/lib/supabase";
import type { RouteEdge } from "@/types/database";

export type AiActionLink = {
  label: string;
  to: string;
  variant?: "primary" | "secondary";
};

export type AiContextData = {
  campusId: string;
  campusName: string;
  mapImageUrl?: string | null;
  buildings: Array<{ id: string; name: string; code: string | null; description: string | null; address: string | null }>;
  facilities: Array<{ id: string; name: string; category: string; description: string | null; availability: string; building_id: string | null; floor_id: string | null }>;
  rooms: Array<{ id: string; name: string; code: string; department: string | null; building_id: string; floor_id: string }>;
  nodes: Array<GraphNode & { map_id: string }>;
  edges: RouteEdge[];
  markers: Array<{ id: string; label: string; x: number; y: number; building_id: string | null; facility_id: string | null }>;
  announcements: Array<{ id: string; title: string; body: string; published_at: string | null }>;
};

export type AiReply = {
  text: string;
  highlights: string[];
  actions: AiActionLink[];
  poweredBy: "campus-ai" | "gemini-campus-ai";
};

export async function loadAiCampusContext(explicitCampusId?: string): Promise<AiContextData | null> {
  if (!supabase) return null;
  const client = requireSupabase();

  let campusId = explicitCampusId?.trim() ?? "";
  let campusName = "REVA University";

  if (!campusId) {
    const publicCampuses = await listPublicCampuses();
    if (!publicCampuses.length) return null;
    campusId = publicCampuses[0].id;
    campusName = publicCampuses[0].name;
  } else {
    const { data: campusRow } = await client
      .from("campuses")
      .select("id,name")
      .eq("id", campusId)
      .maybeSingle();
    if (campusRow) campusName = campusRow.name;
  }

  const [
    { data: buildings },
    { data: facilities },
    { data: rooms },
    { data: edges },
    { data: announcements },
    publishedMap,
  ] = await Promise.all([
    client.from("buildings").select("id,name,code,description,address").eq("campus_id", campusId).eq("is_public", true).order("name"),
    client.from("facilities").select("id,name,category,description,availability,building_id,floor_id").eq("campus_id", campusId).eq("is_public", true).order("name"),
    client.from("rooms").select("id,name,code,department,building_id,floor_id").eq("campus_id", campusId).eq("is_public", true).order("code"),
    client.from("route_edges").select("*").eq("campus_id", campusId),
    client
      .from("announcements")
      .select("id,title,body,published_at")
      .eq("campus_id", campusId)
      .eq("is_public", true)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(5),
    getCampusMap(campusId),
  ]);

  const [markers, nodes, mapImageUrl] = publishedMap
    ? await Promise.all([
        listMapMarkers(publishedMap.id),
        listMapNodes(publishedMap.id),
        publishedMap.image_path ? getMapImageUrl(publishedMap.image_path).catch(() => null) : Promise.resolve(null),
      ])
    : [[], [], null];

  return {
    campusId,
    campusName,
    mapImageUrl,
    buildings: buildings ?? [],
    facilities: facilities ?? [],
    rooms: rooms ?? [],
    nodes: (nodes ?? []).map((n) => ({
      id: n.id,
      map_id: n.map_id,
      x: n.x,
      y: n.y,
      label: n.label,
      node_type: n.node_type,
      building_id: n.building_id,
      marker_id: n.marker_id,
    })),
    edges: (edges ?? []) as RouteEdge[],
    markers: (markers ?? []).map((m) => ({
      id: m.id,
      label: m.label,
      x: m.x,
      y: m.y,
      building_id: m.building_id,
      facility_id: m.facility_id,
    })),
    announcements: announcements ?? [],
  };
}

export function buildAiPromptSuggestions(context: AiContextData | null): string[] {
  if (!context) {
    return [
      "Where is the Central Library?",
      "Find food & canteen",
      "How do I get an accessible route?",
      "Where are washrooms?",
    ];
  }
  const nodePrompts = context.nodes
    .filter((n) => Boolean(n.label?.trim()))
    .slice(0, 3)
    .map((n) => `Directions to ${n.label}`);
  const buildingPrompt = context.buildings[0]
    ? `Tell me about ${context.buildings[0].name}`
    : "What buildings are on campus?";
  return [
    ...nodePrompts,
    buildingPrompt,
    "Where can I find food or washrooms?",
  ].slice(0, 4);
}

function getRouteBase(campusId: string, workspaceMode: "visitor" | "student" | "faculty" | "admin") {
  if (workspaceMode === "admin") return `/admin/${campusId}`;
  if (workspaceMode === "student" || workspaceMode === "faculty") return `/app/${campusId}/${workspaceMode}`;
  return `/campus/${campusId}`;
}

function scoreMatch(haystack: string, tokens: string[]): number {
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (!token) continue;
    if (lower === token) score += 12;
    else if (lower.includes(token)) score += 4;
  }
  return score;
}

function findEntityMatch(
  term: string,
  context: AiContextData,
  locationChoices: GraphNode[],
): { nodeId: string; buildingId?: string | null; label: string } | null {
  const clean = term.trim().toLowerCase();
  if (!clean) return null;

  const exactNode = context.nodes.find((n) => (n.label ?? "").toLowerCase() === clean);
  if (exactNode) {
    return {
      nodeId: exactNode.id,
      buildingId: exactNode.building_id,
      label: exactNode.label ?? exactNode.node_type,
    };
  }

  const partialNode = context.nodes.find((n) => (n.label ?? "").toLowerCase().includes(clean));
  if (partialNode) {
    return {
      nodeId: partialNode.id,
      buildingId: partialNode.building_id,
      label: partialNode.label ?? partialNode.node_type,
    };
  }

  const building = context.buildings.find(
    (b) => b.name.toLowerCase().includes(clean) || (b.code ?? "").toLowerCase() === clean,
  );
  if (building) {
    const resolved = resolveDestinationNodeId(building.id, locationChoices, {
      buildings: context.buildings,
      facilities: context.facilities,
      markers: context.markers.map((m) => ({ ...m, facility_id: m.facility_id ?? null })),
    });
    return {
      nodeId: resolved || `building:${building.id}`,
      buildingId: building.id,
      label: building.name,
    };
  }

  const needMatch = resolveVisitorNeedTarget(clean, {
    nodes: locationChoices,
    buildings: context.buildings,
    facilities: context.facilities,
    markers: context.markers,
  });
  if (needMatch.nodeId) {
    return {
      nodeId: needMatch.nodeId,
      buildingId: needMatch.matchedBuildingId,
      label: needMatch.summary,
    };
  }

  return null;
}

async function tryGeminiEnhance(
  question: string,
  groundedSummary: string,
  context: AiContextData,
): Promise<string | null> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  if (!apiKey || !apiKey.trim()) return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: [
                    `You are Campus AI for ${context.campusName}.`,
                    "Answer concisely (2-4 sentences) using ONLY the verified campus facts below. Do not invent rooms, hours, or routes.",
                    `User question: ${question}`,
                    `Verified campus facts:\n${groundedSummary}`,
                  ].join("\n\n"),
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 240 },
        }),
      },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export const OPEN_AI_EVENT = "cff:open-ai-assistant";

export function triggerCampusAiPrompt(prompt?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_AI_EVENT, { detail: { prompt } }));
}

export async function askCampusAi(
  rawQuery: string,
  context: AiContextData | null,
  workspaceMode: "visitor" | "student" | "faculty" | "admin" = "visitor",
): Promise<AiReply> {
  const query = rawQuery.trim();
  if (!query) {
    return {
      text: "Ask me about any building, room number, facility, campus node, or walking directions.",
      highlights: [],
      actions: [],
      poweredBy: "campus-ai",
    };
  }

  if (!context) {
    return {
      text: "Campus data is currently offline or no public campus has been published yet. Once a campus is active, I can find buildings, rooms, facilities, and walking routes for you.",
      highlights: [],
      actions: [{ label: "Explore campus", to: "/map", variant: "primary" }],
      poweredBy: "campus-ai",
    };
  }

  const base = getRouteBase(context.campusId, workspaceMode);
  const mapRoute = workspaceMode === "admin" ? `/admin/${context.campusId}/map` : `${base}/map`;
  const directionsRoute = workspaceMode === "admin" ? `/campus/${context.campusId}/directions` : `${base}/directions`;
  const facilitiesRoute = workspaceMode === "admin" ? `/admin/${context.campusId}/facilities` : `${base}/facilities`;
  const buildingsRoute =
    workspaceMode === "visitor"
      ? `/campus/${context.campusId}/buildings`
      : workspaceMode === "admin"
        ? `/admin/${context.campusId}/buildings`
        : `${base}/buildings`;

  const lower = query.toLowerCase();
  const tokens = lower
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !["where", "what", "how", "find", "the", "for", "can", "get", "from", "with", "about", "campus", "show", "me", "near", "nearest", "is", "are", "to", "in", "on", "of", "and", "or"].includes(t));

  const locationChoices = buildLocationChoices(
    context.nodes,
    context.buildings,
    context.markers,
  );

  // 1. Check for routing / directions questions
  const isRouteQuery = /\b(route|direction|directions|walk|way to|how to get|how do i get|navigate|path|accessible|step[- ]free)\b/i.test(query);
  const accessibleOnly = /\b(accessible|step[- ]free|wheelchair|ramp|elevator)\b/i.test(query);

  if (isRouteQuery && locationChoices.length > 0) {
    const fromToMatch = query.match(/from\s+(.+?)\s+to\s+(.+?)(?:[?.!]|$)/i);
    const toOnlyMatch = query.match(/(?:to|toward|towards|reach|find)\s+(.+?)(?:[?.!]|$)/i);
    const startTerm = fromToMatch?.[1]?.trim() ?? "";
    const destTerm = fromToMatch?.[2]?.trim() ?? toOnlyMatch?.[1]?.trim() ?? query;

    const startMatch = startTerm ? findEntityMatch(startTerm, context, locationChoices) : null;
    const destMatch = findEntityMatch(destTerm, context, locationChoices);

    if (destMatch) {
      const startId = startMatch?.nodeId || findDefaultStartNodeId(locationChoices);
      try {
        const result = await computeCampusRoute({
          nodes: context.nodes,
          edges: context.edges,
          locationChoices,
          startId,
          destinationId: destMatch.nodeId,
          accessibleOnly,
          imageUrl: context.mapImageUrl,
        });
        const metrics = computeRouteMetrics(result.route, context.edges);
        const steps = describeRouteSteps(result.route, context.edges);
        const startLabel = result.route[0]?.label ?? "Starting point";
        const destLabel = result.route[result.route.length - 1]?.label ?? destMatch.label;

        const summary = `Route from ${startLabel} to ${destLabel}: ${metrics.totalMeters} m (~${metrics.estimatedMinutes} min walk)${accessibleOnly ? " (accessible route)" : ""}. Steps: ${steps.map((s) => s.instruction).join(" ")}`;
        const geminiText = await tryGeminiEnhance(query, summary, context);

        const actions: AiActionLink[] = [
          {
            label: "Open route on map",
            to: `${directionsRoute}?start=${encodeURIComponent(startId)}&destination=${encodeURIComponent(destMatch.nodeId)}`,
            variant: "primary",
          },
        ];
        if (destMatch.buildingId && workspaceMode !== "admin") {
          actions.push({
            label: "Building & floors",
            to: `${buildingsRoute}/${destMatch.buildingId}`,
            variant: "secondary",
          });
        }

        return {
          text:
            geminiText ??
            `Here is the ${accessibleOnly ? "accessible " : ""}walking route from ${startLabel} to ${destLabel}: about ${metrics.totalMeters} m (${metrics.estimatedMinutes} min).`,
          highlights: steps.map((s) => s.instruction),
          actions,
          poweredBy: geminiText ? "gemini-campus-ai" : "campus-ai",
        };
      } catch (routeErr) {
        return {
          text:
            routeErr instanceof Error
              ? routeErr.message
              : `I found ${destMatch.label}, but no connected walking route matched those constraints.`,
          highlights: [],
          actions: [
            {
              label: "Open directions planner",
              to: `${directionsRoute}?destination=${encodeURIComponent(destMatch.nodeId)}`,
              variant: "primary",
            },
          ],
          poweredBy: "campus-ai",
        };
      }
    }
  }

  // 2. Announcements query
  if (/\b(announcement|announcements|news|notice|notices|events|updates)\b/i.test(query)) {
    const items = context.announcements;
    if (!items.length) {
      return {
        text: `There are currently no published announcements for ${context.campusName}.`,
        highlights: [],
        actions: [{ label: "Explore map", to: mapRoute, variant: "secondary" }],
        poweredBy: "campus-ai",
      };
    }
    const highlights = items.map((a) => `${a.title}: ${a.body}`);
    const geminiText = await tryGeminiEnhance(query, highlights.join("\n"), context);
    return {
      text: geminiText ?? `Here are the latest announcements for ${context.campusName}:`,
      highlights,
      actions:
        workspaceMode === "admin"
          ? [{ label: "Campus overview", to: `/admin/${context.campusId}`, variant: "secondary" }]
          : [{ label: "All announcements", to: `${base}/announcements`, variant: "primary" }],
      poweredBy: geminiText ? "gemini-campus-ai" : "campus-ai",
    };
  }

  // 3. List all buildings / map nodes overview
  if (/\b(all buildings|list buildings|what buildings|map nodes|campus overview|what is on campus)\b/i.test(query)) {
    const buildingNodes = context.nodes.filter((n) => Boolean(n.building_id));
    const names = context.buildings.length
      ? context.buildings.map((b) => `${b.name}${b.code ? ` (${b.code})` : ""}`)
      : buildingNodes.map((n) => n.label ?? "Building node");
    const summary = `Campus ${context.campusName} has ${context.buildings.length} buildings and ${context.nodes.length} mapped nodes: ${names.join(", ")}.`;
    const geminiText = await tryGeminiEnhance(query, summary, context);
    return {
      text:
        geminiText ??
        `${context.campusName} currently has ${context.buildings.length} published buildings and ${context.nodes.length} map nodes.`,
      highlights: names.slice(0, 8),
      actions: [
        { label: "View buildings", to: buildingsRoute, variant: "primary" },
        { label: "Open campus map", to: mapRoute, variant: "secondary" },
      ],
      poweredBy: geminiText ? "gemini-campus-ai" : "campus-ai",
    };
  }

  // 4. General entity search across map nodes, buildings, rooms, facilities, and visitor needs
  const matchedNeed = VISITOR_NEEDS.find(
    (need) =>
      lower.includes(need.key) ||
      need.keywords.some((kw) => lower.includes(kw)),
  );

  const searchTokens = matchedNeed ? [...tokens, ...matchedNeed.keywords] : tokens;

  const matchedNodes = context.nodes
    .map((node) => ({
      node,
      score: scoreMatch(node.label ?? "", searchTokens),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedBuildings = context.buildings
    .map((b) => ({
      building: b,
      score: scoreMatch(`${b.name} ${b.code ?? ""} ${b.description ?? ""}`, searchTokens),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedRooms = context.rooms
    .map((r) => ({
      room: r,
      score: scoreMatch(`${r.code} ${r.name} ${r.department ?? ""}`, searchTokens),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const matchedFacilities = context.facilities
    .map((f) => ({
      facility: f,
      score: scoreMatch(`${f.name} ${f.category} ${f.description ?? ""}`, searchTokens),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const highlights: string[] = [];
  const actions: AiActionLink[] = [];

  const topNode = matchedNodes[0]?.node;
  const topBuilding = matchedBuildings[0]?.building;
  const topRoom = matchedRooms[0]?.room;
  const topFacility = matchedFacilities[0]?.facility;

  for (const { node } of matchedNodes.slice(0, 2)) {
    highlights.push(
      `Map node: ${node.label ?? "Node"} (${node.building_id ? "Building" : "Campus point"})`,
    );
  }
  for (const { building } of matchedBuildings.slice(0, 2)) {
    highlights.push(
      `Building: ${building.name}${building.code ? ` (${building.code})` : ""}${building.description ? ` — ${building.description}` : ""}`,
    );
  }
  for (const { room } of matchedRooms.slice(0, 3)) {
    const bName = context.buildings.find((b) => b.id === room.building_id)?.name ?? "Campus building";
    highlights.push(`Room ${room.code}: ${room.name} (${bName})`);
  }
  for (const { facility } of matchedFacilities.slice(0, 3)) {
    const bName = facility.building_id
      ? context.buildings.find((b) => b.id === facility.building_id)?.name
      : null;
    highlights.push(
      `Facility: ${facility.name} · ${facility.category} (${facility.availability})${bName ? ` in ${bName}` : ""}`,
    );
  }

  const primaryTargetId =
    topNode?.id ??
    topBuilding?.id ??
    topFacility?.building_id ??
    topRoom?.building_id ??
    topFacility?.id ??
    "";

  if (primaryTargetId) {
    actions.push({
      label: "View on map",
      to: `${mapRoute}?destination=${encodeURIComponent(primaryTargetId)}`,
      variant: "primary",
    });
    actions.push({
      label: "Get directions",
      to: `${directionsRoute}?destination=${encodeURIComponent(primaryTargetId)}`,
      variant: "secondary",
    });
  }

  const detailBuildingId = topBuilding?.id ?? topRoom?.building_id ?? topFacility?.building_id ?? topNode?.building_id;
  if (detailBuildingId && workspaceMode !== "admin") {
    actions.push({
      label: "Building & floors",
      to: `${buildingsRoute}/${detailBuildingId}`,
      variant: "secondary",
    });
  }

  if (highlights.length === 0) {
    return {
      text: `I couldn't find an exact match for "${query}" in ${context.campusName}. Try searching by a building name, room code, map node, or facility category.`,
      highlights: context.nodes.slice(0, 4).map((n) => `Available node: ${n.label ?? "Node"}`),
      actions: [
        { label: "Browse facilities", to: facilitiesRoute, variant: "primary" },
        { label: "Open campus map", to: mapRoute, variant: "secondary" },
      ],
      poweredBy: "campus-ai",
    };
  }

  const fallbackSummary = matchedNeed
    ? `For ${matchedNeed.label} at ${context.campusName}, here are the closest synced locations:`
    : `Here is what I found for "${query}" at ${context.campusName}:`;

  const geminiText = await tryGeminiEnhance(query, highlights.join("\n"), context);

  return {
    text: geminiText ?? fallbackSummary,
    highlights: [...new Set(highlights)].slice(0, 5),
    actions: actions.slice(0, 3),
    poweredBy: geminiText ? "gemini-campus-ai" : "campus-ai",
  };
}
