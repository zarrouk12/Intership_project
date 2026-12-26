/**
 * Types de l'API.
 *
 * Les alias viennent du schéma OpenAPI : `npm run types` les régénère, et une réponse qui
 * change casse la compilation au lieu de casser l'écran. Les interfaces déclarées à la
 * suite décrivent les réponses que le backend n'a pas encore typées.
 */
import type { components } from "./schema";

type S = components["schemas"];

export type Permission = S["PermissionOut"];
export type Role = S["RoleOut"];
export type RoleSummary = S["RoleSummary"];
export type NamedRef = S["NamedRef"];
export type AccessScope = S["ScopeOut"];
export type CurrentUser = S["MeOut"];
export type UserSummary = S["UserSummary"];
export type UserDetail = S["UserOut"];
export type Organization = S["OrganizationOut"];
export type Site = S["SiteOut"];
export type Department = S["DepartmentOut"];
export type DimensionScore = S["DimensionScoreOut"];
export type MaturityLevel = S["MaturityLevelOut"];
export type Readiness = S["ReadinessOut"];
export type AssessmentResponse = S["AssessmentResponseOut"];
export type AssessmentDetail = S["AssessmentDetail"];
export type Assessment = S["AssessmentOut"];
export type ScoreContribution = S["ScoreContribution"];
export type ScoreExplanation = S["ScoreExplanationOut"];
export type MatrixPoint = S["MatrixPoint"];
export type DuplicatePair = S["DuplicatePair"];
export type KpiCardData = S["KpiCard"];
export type PhaseBucket = S["PhaseBucket"];
export type PortfolioRow = S["PortfolioRow"];
export type DirectionDashboard = S["DirectionDashboard"];
export type Notification = S["NotificationOut"];
export type PrioritizedItem = S["PrioritizedItem"];
export type PrioritizeResult = S["PrioritizeResult"];
export type DemoAccount = S["DemoAccount"];
export type DemoAccounts = S["DemoAccountsOut"];
export type Approval = S["ApprovalOut"];
export type SheetDocument = S["DocumentOut"];
export type SheetDocumentDetail = S["DocumentDetail"];
export type Project = S["ProjectOut"];
export type ProjectListItem = S["ProjectListItem"];
export type ProjectDetail = S["ProjectDetail"];
export type Stage = S["StageOut"];
export type Risk = S["RiskOut"];
export type Milestone = S["MilestoneOut"];
export type Task = S["TaskOut"];
export type Issue = S["IssueOut"];

/** Décision d'un comité ou d'une gate. */
export type Decision = S["ApprovalCreate"]["decision"];

export interface Recommendation {
  id: number;
  opportunity_id: number;
  ai_type: string;
  ai_type_label: string;
  solution_pattern?: string | null;
  rationale?: string | null;
  confidence: number;
  fired_rules?: FiredRule[] | null;
  alternatives?: Alternative[] | null;
  guardrails?: string[] | null;
}

export interface FiredRule {
  code: string;
  label: string;
  weight: number;
  satisfied: boolean;
  blocking: boolean;
}

export interface Alternative {
  ai_type: string;
  label: string;
  score: number;
  reason: string;
}

export interface Opportunity {
  id: number;
  organization_id: number;
  code: string;
  title: string;
  summary?: string | null;
  department_id?: number | null;
  site_id?: number | null;
  process_id?: number | null;
  as_is_context?: string | null;
  pain_points?: string | null;
  desired_outcome?: string | null;
  sponsor?: string | null;
  business_owner?: string | null;
  technical_owner?: string | null;
  phase: string;
  status: string;
  answers: Record<string, unknown>;

  data_available: boolean;
  data_structured: boolean;
  data_quality: number;
  ground_truth_available: boolean;
  unstructured_text: boolean;
  image_or_video: boolean;
  content_generation: boolean;
  multi_step_autonomy: boolean;
  rule_based: boolean;
  repetitive_task: boolean;
  reporting_need: boolean;
  process_unstable: boolean;
  regulated_gxp: boolean;
  human_in_the_loop: boolean;
  volume_per_month?: number | null;

  impact_business: number;
  impact_financial: number;
  feasibility: number;
  alignment: number;
  readiness: number;
  synergies: number;
  risk_probability: number;
  risk_impact: number;

  priority_score: number;
  priority_rank?: number | null;
  wave?: number | null;
  expected_benefit_eur: number;
  estimated_cost_eur: number;

  recommendation?: Recommendation | null;
  department_name?: string | null;
  site_name?: string | null;
}

export interface ReferenceItem {
  code: string;
  label: string;
}

export interface Reference {
  ai_types: ReferenceItem[];
  phases: ReferenceItem[];
  statuses: ReferenceItem[];
  /** Poids en vigueur dans l'organisation, puis poids d'origine du modèle. */
  scoring_weights: Record<string, number>;
  default_scoring_weights: Record<string, number>;
}

export interface QuestionnaireQuestion {
  field: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "scale";
  required?: boolean;
  unit?: string;
  min?: number;
  max?: number;
}

export interface QuestionnaireSection {
  code: string;
  title: string;
  questions: QuestionnaireQuestion[];
}

export interface Questionnaire {
  family?: string | null;
  common: QuestionnaireSection[];
  specific?: QuestionnaireSection | null;
  available_families: string[];
}

export interface BusinessCase {
  horizon_years: number;
  tco_eur: number;
  capex_eur: number;
  opex_annual_eur: number;
  annual_benefit_eur: number;
  cumulated_benefit_eur: number;
  net_value_eur: number;
  roi_percent: number;
  payback_months?: number | null;
  pnl_breakdown: Record<string, number>;
}

export interface KpiProgress {
  id: number;
  code: string;
  name: string;
  unit?: string | null;
  direction: string;
  baseline_value?: number | null;
  target_value?: number | null;
  current_value?: number | null;
  baseline_label?: string | null;
  target_label?: string | null;
  progress_percent?: number | null;
  opportunity_id?: number | null;
  /** Relevés datés, du plus ancien au plus récent. Absents d'une fiche. */
  history?: { date: string; value: number }[];
}

export interface ValueDashboard {
  portfolio: S["PortfolioValue"];
  kpis: KpiProgress[];
  by_department: S["DepartmentValue"][];
  roi_ranking: {
    id: number;
    code: string;
    title: string;
    department_name?: string | null;
    tco_eur: number;
    annual_benefit_eur: number;
    roi_percent: number;
    payback_months?: number | null;
  }[];
}

export interface SheetRisk {
  title: string;
  category?: string | null;
  probability: number;
  impact: number;
  score: number;
  severity: string;
  mitigations: string[];
}

export interface ProjectSheet {
  code: string;
  title: string;
  generated_on: string;
  identity: {
    department_id?: number | null;
    sponsor?: string | null;
    business_owner?: string | null;
    technical_owner?: string | null;
    phase: string;
    status: string;
  };
  as_is: {
    context?: string | null;
    pain_points?: string | null;
    desired_outcome?: string | null;
  };
  recommendation: {
    ai_type?: string | null;
    ai_type_label?: string | null;
    solution_pattern?: string | null;
    rationale?: string | null;
    confidence?: number | null;
    alternatives: Alternative[];
    guardrails: string[];
    fired_rules: FiredRule[];
  };
  kpis: KpiProgress[];
  /** Absent sans droit financier. */
  business_case: BusinessCase | null;
  risks: SheetRisk[];
  priority: ScoreExplanation & {
    rank?: number | null;
    portfolio_size: number;
    portfolio_average: Record<string, number>;
    wave?: number | null;
  };
  document: { id: number; status: string; current_version: number } | null;
  project: {
    id?: number | null;
    code?: string | null;
    next_gate_label?: string | null;
    next_gate_date?: string | null;
  };
}

export interface DepartmentDashboard {
  scope: AccessScope & { department_names: string[] };
  kpis: KpiCardData[];
  phases: PhaseBucket[];
  opportunities: PortfolioRow[];
  /** Absent sans droit financier. */
  value: S["PortfolioValue"] | null;
  open_risks: S["RiskPoint"][];
  projects: {
    id: number;
    code: string;
    name: string;
    phase: string;
    phase_label: string;
    status: string;
    progress: number;
    next_gate_label?: string | null;
    next_gate_date?: string | null;
  }[];
  kpi_progress: KpiProgress[];
}
