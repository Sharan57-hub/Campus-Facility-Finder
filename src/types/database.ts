export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type Timestamped = {
  id: string;
  created_at: string;
  updated_at: string;
};

export type Institution = Timestamped & {
  name: string;
  slug: string;
  is_public: boolean;
  is_active: boolean;
};

export type Campus = Timestamped & {
  institution_id: string;
  name: string;
  slug: string;
  description: string | null;
  is_public: boolean;
  is_active: boolean;
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_path: string | null;
  preferred_accessible_routes: boolean;
  created_at: string;
  updated_at: string;
};

export type InstitutionMember = Timestamped & {
  institution_id: string;
  campus_id: string | null;
  user_id: string;
  role: "student" | "faculty" | "campus_admin";
  status: "pending" | "active" | "suspended";
};

export type Building = Timestamped & {
  institution_id: string;
  campus_id: string;
  name: string;
  code: string | null;
  description: string | null;
  address: string | null;
  is_public: boolean;
};

export type Floor = Timestamped & {
  institution_id: string;
  campus_id: string;
  building_id: string;
  name: string;
  level: number;
  map_id: string | null;
};

export type Room = Timestamped & {
  institution_id: string;
  campus_id: string;
  building_id: string;
  floor_id: string;
  name: string;
  code: string;
  department: string | null;
  is_public: boolean;
};

export type Facility = Timestamped & {
  institution_id: string;
  campus_id: string;
  building_id: string | null;
  floor_id: string | null;
  room_id: string | null;
  name: string;
  category: string;
  description: string | null;
  opening_hours: Json | null;
  availability: "open" | "closed" | "appointment" | "timetable";
  is_public: boolean;
};

export type CampusMap = Timestamped & {
  institution_id: string;
  campus_id: string;
  floor_id: string | null;
  name: string;
  map_type: "outdoor" | "floor";
  image_path: string | null;
  image_width: number | null;
  image_height: number | null;
  is_public: boolean;
  is_published: boolean;
};

export type MapMarker = Timestamped & {
  institution_id: string;
  campus_id: string;
  map_id: string;
  building_id: string | null;
  floor_id: string | null;
  room_id: string | null;
  facility_id: string | null;
  label: string;
  x: number;
  y: number;
  marker_type: string;
};

export type RouteNode = Timestamped & {
  institution_id: string;
  campus_id: string;
  map_id: string;
  building_id: string | null;
  floor_id: string | null;
  marker_id: string | null;
  label: string | null;
  node_type: "entrance" | "junction" | "room" | "elevator" | "stairs" | "other";
  x: number;
  y: number;
};

export type RouteEdge = Timestamped & {
  institution_id: string;
  campus_id: string;
  from_node_id: string;
  to_node_id: string;
  distance_m: number;
  is_accessible: boolean;
  connection_type: "walkway" | "stairs" | "elevator" | "ramp" | "door" | "other";
  is_bidirectional: boolean;
};

export type Favourite = Timestamped & {
  user_id: string;
  institution_id: string;
  campus_id: string;
  building_id: string | null;
  room_id: string | null;
  facility_id: string | null;
};

export type Feedback = Timestamped & {
  institution_id: string;
  campus_id: string;
  user_id: string | null;
  category: "map" | "facility" | "accessibility" | "general";
  subject: string;
  message: string;
  status: "pending" | "in_progress" | "resolved";
  is_public: boolean;
};

export type Announcement = Timestamped & {
  institution_id: string;
  campus_id: string;
  author_id: string;
  title: string;
  body: string;
  published_at: string | null;
  expires_at: string | null;
  is_public: boolean;
};

export type QrCode = Timestamped & {
  institution_id: string;
  campus_id: string;
  building_id: string | null;
  room_id: string | null;
  facility_id: string | null;
  token: string;
  label: string;
  is_active: boolean;
};

export type CampusVisitor = Timestamped & {
  institution_id: string;
  campus_id: string;
  visitor_name: string;
  email: string | null;
  phone: string | null;
  purpose: string;
  status: "active" | "checked_out" | "blocked";
  notes: string | null;
  visited_at: string;
};

type InsertOf<T extends { id?: string }> = Omit<T, "id" | "created_at" | "updated_at"> &
  Partial<Pick<T, Extract<keyof T, "id" | "created_at" | "updated_at">>>;

export interface Database {
  public: {
    Tables: {
      institutions: Table<Institution, InsertOf<Institution>>;
      campuses: Table<Campus, InsertOf<Campus>>;
      profiles: Table<Profile, Omit<Profile, "created_at" | "updated_at">>;
      institution_members: Table<InstitutionMember, InsertOf<InstitutionMember>>;
      buildings: Table<Building, InsertOf<Building>>;
      floors: Table<Floor, InsertOf<Floor>>;
      rooms: Table<Room, InsertOf<Room>>;
      facilities: Table<Facility, InsertOf<Facility>>;
      campus_maps: Table<CampusMap, InsertOf<CampusMap>>;
      map_markers: Table<MapMarker, InsertOf<MapMarker>>;
      route_nodes: Table<RouteNode, InsertOf<RouteNode>>;
      route_edges: Table<RouteEdge, InsertOf<RouteEdge>>;
      favourites: Table<Favourite, InsertOf<Favourite>>;
      feedback: Table<Feedback, InsertOf<Feedback>>;
      announcements: Table<Announcement, InsertOf<Announcement>>;
      qr_codes: Table<QrCode, InsertOf<QrCode>>;
      campus_visitors: Table<
        CampusVisitor,
        Omit<InsertOf<CampusVisitor>, "visited_at"> & { visited_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      can_access_campus: {
        Args: { target_campus_id: string };
        Returns: boolean;
      };
      can_manage_campus: {
        Args: { target_campus_id: string };
        Returns: boolean;
      };
      publish_campus_map: {
        Args: { target_map_id: string };
        Returns: undefined;
      };
      ensure_user_membership: {
        Args: { requested_role?: string | null; target_campus_id?: string | null };
        Returns: undefined;
      };
      list_campus_members_with_profiles: {
        Args: { target_campus_id: string };
        Returns: Array<{
          id: string;
          user_id: string;
          role: "student" | "faculty" | "campus_admin";
          status: "pending" | "active" | "suspended";
          display_name: string;
          email: string;
        }>;
      };
      delete_campus_resource: {
        Args: { target_campus_id: string; resource_type: string; target_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      member_role: "student" | "faculty" | "campus_admin";
      member_status: "pending" | "active" | "suspended";
      map_type: "outdoor" | "floor";
      feedback_status: "pending" | "in_progress" | "resolved";
    };
    CompositeTypes: Record<string, never>;
  };
}
