export type GraphVerificationStatus = 'pending' | 'verified' | 'rejected' | 'conflicting' | 'archived';

export type GraphMode =
  | 'complete'
  | 'family'
  | 'life_journey'
  | 'places'
  | 'events'
  | 'connections'
  | 'focus'
  | 'communities';

export type GraphTheme = 'dark' | 'light';

export interface GraphNode {
  id: string;
  patient_id: string;
  entity_type: string;
  name: string;
  description: string;
  attributes_json: Record<string, unknown>;
  alternative_names: string[];
  media_reference_id?: string | null;
  verification_status: GraphVerificationStatus;
  confidence_score: number;
  created_by?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  degree: number;
}

export interface GraphEdge {
  id: string;
  patient_id: string;
  source_node_id: string;
  target_node_id: string;
  relationship_type: string;
  confidence_score: number;
  verification_status: GraphVerificationStatus;
  metadata_json: Record<string, unknown>;
  created_at?: string | null;
}

export interface GraphPayload {
  patient_id: string;
  mode: GraphMode;
  nodes: GraphNode[];
  edges: GraphEdge[];
  total_nodes: number;
  total_edges: number;
  truncated: boolean;
}

export interface GraphSource {
  id: string;
  patient_id: string;
  node_id?: string | null;
  edge_id?: string | null;
  source_memory_id?: string | null;
  evidence_text: string;
  source_type: string;
  source_metadata: Record<string, unknown>;
  created_at?: string | null;
}

export interface GraphNodeDetail {
  node: GraphNode;
  edges: GraphEdge[];
  connected_nodes: GraphNode[];
  sources: GraphSource[];
  associated_memories: Array<{
    id: string;
    title: string;
    caption?: string | null;
    category?: string | null;
    event_date?: string | null;
    approval_status?: string | null;
  }>;
}

export interface GraphSuggestion {
  id: string;
  patient_id: string;
  source_memory_id?: string | null;
  suggestion_type: 'entity' | 'relationship' | 'duplicate' | 'conflict' | 'missing_info' | 'category' | 'date';
  suggested_payload: Record<string, unknown>;
  evidence_json: Record<string, unknown>;
  confidence_score: number;
  status: GraphVerificationStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
}

export interface GraphSummary {
  patient_id: string;
  counts: {
    total_memories: number;
    total_people: number;
    total_relationships: number;
    total_places: number;
    total_events: number;
    verified_entities: number;
    pending_suggestions: number;
    unconnected_memories: number;
    duplicate_candidates: number;
  };
  coverage: {
    pct_connected_memories: number;
    pct_with_known_date: number;
    pct_linked_to_people: number;
    pct_linked_to_events: number;
    isolated_memories: number;
  };
  highly_connected_entities: Array<{
    id: string;
    name: string;
    entity_type: string;
    connections: number;
  }>;
  recent_memories: Array<{
    id: string;
    title: string;
    event_date?: string | null;
    category?: string | null;
  }>;
}

export interface GraphCommunity {
  cluster_id: string;
  suggested_name: string;
  is_ai_suggestion: boolean;
  node_count: number;
  node_ids: string[];
  nodes: GraphNode[];
}

export interface GraphTimelineResponse {
  patient_id: string;
  periods: Array<{
    period: string;
    items: Array<{
      memory_id: string;
      node_id?: string | null;
      title: string;
      description: string;
      event_date?: string | null;
      date_precision: 'exact' | 'undated';
      category?: string | null;
      approval_status?: string | null;
      people: string[];
      places: string[];
    }>;
  }>;
  undated_memories: Array<{
    memory_id: string;
    node_id?: string | null;
    title: string;
    description: string;
    event_date?: string | null;
    date_precision: 'exact' | 'undated';
    category?: string | null;
    approval_status?: string | null;
    people: string[];
    places: string[];
  }>;
}

export const ENTITY_CATEGORY_META: Record<
  string,
  { label: string; color: string; shape: 'circle' | 'diamond' | 'square' | 'hexagon' | 'triangle' }
> = {
  patient: { label: 'Patient', color: '#D9A441', shape: 'hexagon' },
  person: { label: 'People', color: '#E88FA7', shape: 'circle' },
  event: { label: 'Events', color: '#F2B84B', shape: 'diamond' },
  place: { label: 'Places', color: '#55B7A5', shape: 'triangle' },
  photograph: { label: 'Photographs', color: '#A78BFA', shape: 'square' },
  video: { label: 'Videos', color: '#60A5FA', shape: 'square' },
  story: { label: 'Stories', color: '#E8A47B', shape: 'square' },
  memory: { label: 'Memories', color: '#D9A441', shape: 'circle' },
  audio: { label: 'Audio', color: '#C084FC', shape: 'square' },
  music: { label: 'Music', color: '#C084FC', shape: 'diamond' },
  hobby: { label: 'Hobbies', color: '#86B879', shape: 'circle' },
  food: { label: 'Food', color: '#E8A47B', shape: 'circle' },
  life_period: { label: 'Life periods', color: '#94A3B8', shape: 'hexagon' },
  object: { label: 'Objects', color: '#D6A76C', shape: 'square' },
  emotion: { label: 'Emotions', color: '#E88FA7', shape: 'diamond' },
  routine: { label: 'Routines', color: '#67C5C9', shape: 'circle' },
  pet: { label: 'Pets', color: '#86B879', shape: 'triangle' },
};

export const RELATIONSHIP_TYPES: string[] = [
  'IS_PARENT_OF',
  'IS_CHILD_OF',
  'IS_SPOUSE_OF',
  'IS_FRIEND_OF',
  'IS_CAREGIVER_OF',
  'IS_SIBLING_OF',
  'APPEARS_IN',
  'ATTENDED_EVENT',
  'OCCURRED_AT',
  'LIVED_IN',
  'WORKED_AT',
  'STUDIED_AT',
  'LIKES',
  'RELATED_TO',
  'PART_OF',
  'REMINDS_OF',
  'ASSOCIATED_WITH',
  'BELONGS_TO',
  'OCCURRED_DURING',
  'BEFORE',
  'AFTER',
];
