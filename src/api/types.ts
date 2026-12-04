export type Language = "en" | "mr" | "hi";
export interface Source {
  title: string;
  url: string;
  retrieved_at: string | null;
  verified: boolean;
  section?: string | null;
}
export interface Channel { name: string; url: string | null; instructions: string; verified: boolean }
export interface ServiceInfo {
  id: string;
  topic?: string;
  name: string;
  authority: string;
  jurisdiction: "bmc" | "maharashtra" | "central";
  official_url: string;
  verified: boolean;
  summary?: string;
  required_documents?: string[];
  fees?: string;
  processing_time?: string;
  steps?: string[];
  sub_services?: string[];
  checked_on?: string | null;
}

export interface ServicesResponse { services: ServiceInfo[] }

export interface Topic {
  id: string; name: string; description: string;
  complaint_enabled: boolean; example_questions: string[];
}
export interface TopicsResponse { topics: Topic[] }

export type AskStatus = "answered" | "insufficient_evidence" | "unsupported_topic";
export type AskIntent = "information" | "complaint" | "unsupported";
export type GuideDisplay = "full" | "compact" | "none";
export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface AskRequest {
  question: string;
  language?: Language;
  session_id?: string;
  history?: ChatTurn[];
}
export interface AskResponse {
  status: AskStatus; intent: AskIntent; answer: string | null; topic_id: string | null;
  language: Language; sources: Source[]; services: ServiceInfo[]; steps: string[];
  follow_up_suggestions?: string[];
  guide_display?: GuideDisplay;
  is_simplified?: boolean;
  verification_note?: string | null;
  session_id?: string | null;
  official_channel: Channel | null; disclaimer: string; is_mock: boolean;
}

export interface AnalyzeRequest { description: string; location?: string; language?: Language }
export interface FollowUpQuestion { field: "description" | "location"; question: string }
export interface AnalyzeResponse {
  category_id: string | null; category_name: string | null; confidence: number;
  classification_source?: "trained_model" | "gemini" | "rule_based" | null;
  explanation_terms?: string[];
  extracted: {
    description: string;
    location: string | null;
    landmark?: string | null;
    suggested_priority?: ComplaintPriority;
  };
  missing_fields: string[]; follow_up_questions: FollowUpQuestion[];
  ready_to_draft: boolean; language: Language; is_mock: boolean;
}

export interface DraftRequest {
  category_id: string; description: string; location: string;
  landmark?: string; language?: Language;
}
export interface DraftResponse {
  draft: { title: string; body: string; fields: Record<string, string> };
  channel: Channel | null; other_channels: Channel[]; next_steps: string[];
  disclaimer: string; language: Language; is_mock: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; request_id: string | null;
           details?: { field: string; message: string }[] };
}

export type ComplaintStatus = "submitted" | "assigned" | "in_progress" | "resolved" | "rejected";
export type ComplaintPriority = "low" | "medium" | "high";

export interface ComplaintCreateRequest {
  category_id: string;
  title?: string;
  description: string;
  location_text: string;
  landmark?: string;
  ward?: string;
  latitude?: number;
  longitude?: number;
  priority?: ComplaintPriority;
  language?: Language;
  citizen_name?: string;
  citizen_contact?: string;
}

export interface ComplaintUpdateOut {
  id: number;
  actor_name: string;
  actor_role: string;
  old_status: string | null;
  new_status: string;
  note: string;
  created_at: string;
}

export interface ComplaintOut {
  id: number;
  reference_no: string;
  topic_id: string;
  department_id: string;
  department_name: string;
  title: string;
  description: string;
  location_text: string;
  landmark: string | null;
  ward: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  upvotes?: number;
  age_hours?: number;
  sla_overdue?: boolean;
  language: Language;
  assigned_officer_id: number | null;
  assigned_officer_name: string | null;
  linked_to_complaint_id?: number | null;
  linked_to_reference_no?: string | null;
  predicted_topic_id?: string | null;
  prediction_confidence?: number | null;
  needs_review?: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  updates: ComplaintUpdateOut[];
}

export interface ComplaintListResponse {
  complaints: ComplaintOut[];
  total: number;
}

export interface ComplaintMapPin {
  id: number;
  reference_no: string;
  title: string;
  topic_id: string;
  department_id: string;
  department_name: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  upvotes?: number;
  sla_overdue?: boolean;
  location_text: string;
  ward: string | null;
  latitude: number;
  longitude: number;
  created_at: string;
}

export interface ComplaintMapResponse {
  pins: ComplaintMapPin[];
  total: number;
}

export interface OfficerStatsResponse {
  department_id: string | null;
  department_name: string | null;
  total: number;
  submitted: number;
  assigned: number;
  in_progress: number;
  resolved: number;
  rejected: number;
  high_priority: number;
  overdue_sla?: number;
  needs_review?: number;
}

export interface NearbyComplaintOut {
  id: number;
  reference_no: string;
  topic_id: string;
  department_name: string;
  title: string;
  location_text: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  upvotes: number;
  distance_m: number;
  similarity_score?: number | null;
  created_at: string;
}

export interface NearbyComplaintsResponse {
  complaints: NearbyComplaintOut[];
}

export interface OfficerSummaryOut {
  id: number;
  full_name: string;
  email: string;
  ward: string | null;
}

export interface OfficerUpdateRequest {
  status?: ComplaintStatus;
  priority?: ComplaintPriority;
  assigned_officer_id?: number;
  department_id?: string;
  note?: string;
}

export interface DepartmentOut {
  id: string;
  name: string;
  description: string;
}

export interface UserOut {
  id: number;
  email: string;
  full_name: string;
  role: string;
  department_id: string | null;
  department_name: string | null;
  ward: string | null;
}

export interface MetaResponse {
  app_name: string;
  version: string;
  disclaimer: string;
  supported_languages: string[];
}

export interface SourceRuleOut {
  id: string;
  name: string;
  host: string;
  topics: string[];
  languages: string[];
  verified: boolean;
  notes: string;
}

export interface SourcesResponse {
  sources: SourceRuleOut[];
}

export interface SourceCheckItem {
  url: string;
  status_code: number | null;
  ok: boolean;
  robots_allowed: boolean;
  final_host: string | null;
  error: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export interface WardCountOut {
  ward: string;
  count: number;
}

export interface DeptResolutionOut {
  department_id: string;
  department_name: string;
  resolved_count: number;
  avg_hours: number | null;
  median_hours: number | null;
}

export interface HotspotClusterOut {
  cluster_id: number;
  count: number;
  center_lat: number;
  center_lng: number;
  top_ward: string | null;
  dominant_department: string;
}

export interface OfficerAnalyticsResponse {
  department_id: string | null;
  total_complaints: number;
  includes_demo_data: boolean;
  linked_duplicates_count: number;
  needs_review_count: number;
  corrections_count: number;
  status_breakdown: Record<string, number>;
  ward_counts: WardCountOut[];
  department_resolution: DeptResolutionOut[];
  hotspots: HotspotClusterOut[];
}