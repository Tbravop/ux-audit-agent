import { z } from 'zod';

export const SeveritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export type Severity = z.infer<typeof SeveritySchema>;

export const NielsenSeveritySchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type NielsenSeverity = z.infer<typeof NielsenSeveritySchema>;

export function severityToNielsen(severity: Severity): 1 | 2 | 3 | 4 {
  switch (severity) {
    case 'critical':
      return 4;
    case 'high':
      return 3;
    case 'medium':
      return 2;
    case 'low':
      return 1;
  }
}

export const AuditDepthSchema = z.enum(['overview', 'deep']);
export type AuditDepth = z.infer<typeof AuditDepthSchema>;

export const UxCategorySchema = z.enum([
  'loading_state',
  'error_state',
  'empty_state',
  'success_feedback',
  'form_validation',
  'taxonomy',
  'navigation',
  'card_sorting',
  'accessibility',
  'heuristics',
  'visual_design',
  'design_polish',
  'motion_craft',
  'data_visualization',
  'mobile_responsive',
  'semantic_web',
  'ux_writing',
  'strategy_metrics',
]);
export type UxCategory = z.infer<typeof UxCategorySchema>;

export const GateTierSchema = z.enum(['floor', 'reflex', 'finish']);
export type GateTier = z.infer<typeof GateTierSchema>;

export const ComponentTypeIdSchema = z.enum([
  'button',
  'menu-navigation',
  'dropdown-select',
  'modal-dialog',
  'tabs',
  'form-input',
  'data-table',
  'tooltip-popover',
  'accordion',
  'toast-alert',
]);
export type ComponentTypeId = z.infer<typeof ComponentTypeIdSchema>;

export const UxFindingSchema = z.object({
  id: z.string(),
  severity: SeveritySchema,
  nielsenSeverity: NielsenSeveritySchema.optional(),
  gateTier: GateTierSchema.optional(),
  category: UxCategorySchema,
  topicId: z.string().optional(),
  heuristicId: z.string().optional(),
  componentType: ComponentTypeIdSchema.optional(),
  title: z.string(),
  description: z.string(),
  userImpact: z.string(),
  frameworkReference: z.string().optional(),
  source: z.enum(['static', 'live', 'ai']),
  location: z.object({
    file: z.string().optional(),
    line: z.number().optional(),
    url: z.string().optional(),
    selector: z.string().optional(),
  }),
  evidence: z.string().optional(),
  screenshotPath: z.string().optional(),
  recommendation: z.string(),
  codeSnippet: z.string().optional(),
});
export type UxFinding = z.infer<typeof UxFindingSchema>;

export const AuditCheckStatusSchema = z.enum(['pass', 'warn', 'fail', 'na']);
export type AuditCheckStatus = z.infer<typeof AuditCheckStatusSchema>;

export const HeuristicCheckItemSchema = z.object({
  label: z.string(),
  status: AuditCheckStatusSchema,
  nielsenSeverity: NielsenSeveritySchema.optional(),
  notes: z.string(),
  frameworkReference: z.string().optional(),
});
export type HeuristicCheckItem = z.infer<typeof HeuristicCheckItemSchema>;

export const HeuristicChecklistSectionSchema = z.object({
  title: z.string(),
  topicId: z.string().optional(),
  checks: z.array(HeuristicCheckItemSchema),
});
export type HeuristicChecklistSection = z.infer<typeof HeuristicChecklistSectionSchema>;

export const JtbdItemSchema = z.object({
  user: z.string(),
  situation: z.string(),
  motivation: z.string(),
  outcome: z.string(),
});
export type JtbdItem = z.infer<typeof JtbdItemSchema>;

export const UxBriefSchema = z.object({
  mode: z.enum(['none', 'express', 'full']).default('none'),
  userGoal: z.string().optional(),
  projectType: z.string().optional(),
  objectives: z.string().optional(),
  currentProblems: z.string().optional(),
  successMetrics: z.string().optional(),
  references: z.string().optional(),
  targetAudience: z.string().optional(),
  userActionsVerbs: z.string().optional(),
  hasExistingContent: z.string().optional(),
  hasStyleGuide: z.string().optional(),
  hasMaintenanceTeam: z.string().optional(),
  languages: z.string().optional(),
  freeformNotes: z.string().optional(),
});
export type UxBrief = z.infer<typeof UxBriefSchema>;

export const StateCoverageStatusSchema = z.enum([
  'present',
  'partial',
  'missing',
  'not_applicable',
]);
export type StateCoverageStatus = z.infer<typeof StateCoverageStatusSchema>;

export const ViewStateCoverageSchema = z.object({
  viewId: z.string(),
  sourcePath: z.string().optional(),
  url: z.string().optional(),
  hasAsyncOperations: z.boolean(),
  hasForms: z.boolean(),
  hasDataLists: z.boolean(),
  loadingState: StateCoverageStatusSchema,
  errorState: StateCoverageStatusSchema,
  emptyState: StateCoverageStatusSchema,
  successFeedback: StateCoverageStatusSchema,
  formValidation: StateCoverageStatusSchema,
  notes: z.array(z.string()),
});
export type ViewStateCoverage = z.infer<typeof ViewStateCoverageSchema>;

export const NavLinkItemSchema = z.object({
  label: z.string(),
  href: z.string(),
  normalizedTarget: z.string(),
  context: z.enum(['nav', 'header', 'footer', 'breadcrumb', 'body', 'tab', 'cta']),
  sourceView: z.string(),
  line: z.number().optional(),
});
export type NavLinkItem = z.infer<typeof NavLinkItemSchema>;

export const NavigationNodeSchema = z.object({
  id: z.string(),
  title: z.string(),
  path: z.string(),
  depth: z.number(), // -1 means unreachable / orphan
  inDegree: z.number(),
  outDegree: z.number(),
  hasBreadcrumb: z.boolean(),
  isOrphan: z.boolean(),
  isDeadEnd: z.boolean(),
  primaryNavItemsCount: z.number(),
});
export type NavigationNode = z.infer<typeof NavigationNodeSchema>;

export const NavigationEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string(),
  context: z.string(),
});
export type NavigationEdge = z.infer<typeof NavigationEdgeSchema>;

export const NavigationAnalysisSchema = z.object({
  entryNode: z.string(),
  nodes: z.array(NavigationNodeSchema),
  edges: z.array(NavigationEdgeSchema),
  maxDepth: z.number(),
  orphanPages: z.array(z.string()),
  deadEndPages: z.array(z.string()),
  cannotReturnToEntry: z.array(z.string()).default([]),
  disconnectedViewPairs: z
    .array(
      z.object({
        from: z.string(),
        to: z.string(),
      })
    )
    .default([]),
  isFullyConnected: z.boolean().default(true),
  overloadedMenus: z.array(
    z.object({
      viewId: z.string(),
      itemCount: z.number(),
      labels: z.array(z.string()),
    })
  ),
  currentMermaid: z.string(),
  proposedMermaid: z.string().optional(),
});
export type NavigationAnalysis = z.infer<typeof NavigationAnalysisSchema>;

export const TaxonomyLabelSchema = z.object({
  label: z.string(),
  context: z.string(),
  viewId: z.string(),
  href: z.string().optional(),
  issues: z.array(z.string()),
});
export type TaxonomyLabel = z.infer<typeof TaxonomyLabelSchema>;

export const CardSortItemSchema = z.object({
  cardId: z.string(),
  label: z.string(),
  currentCategory: z.string(),
  sourceView: z.string(),
  description: z.string(),
});
export type CardSortItem = z.infer<typeof CardSortItemSchema>;

export const CardSortCategoryProposalSchema = z.object({
  categoryName: z.string(),
  rationale: z.string(),
  subcategories: z.array(
    z.object({
      name: z.string(),
      items: z.array(z.string()),
    })
  ),
  items: z.array(z.string()),
});
export type CardSortCategoryProposal = z.infer<typeof CardSortCategoryProposalSchema>;

export const CardSortMovementSchema = z.object({
  item: z.string(),
  currentLocation: z.string(),
  proposedLocation: z.string(),
  rationale: z.string(),
});
export type CardSortMovement = z.infer<typeof CardSortMovementSchema>;

export const CardSortingAnalysisSchema = z.object({
  cards: z.array(CardSortItemSchema),
  proposedCategories: z.array(CardSortCategoryProposalSchema),
  movements: z.array(CardSortMovementSchema),
  methodologyNote: z.string(),
});
export type CardSortingAnalysis = z.infer<typeof CardSortingAnalysisSchema>;

export const TaxonomyAnalysisSchema = z.object({
  totalLabels: z.number(),
  ambiguousLabels: z.array(TaxonomyLabelSchema),
  inconsistentGroups: z.array(
    z.object({
      concept: z.string(),
      variants: z.array(z.string()),
      recommendedLabel: z.string(),
    })
  ),
  technicalJargon: z.array(TaxonomyLabelSchema),
  allLabels: z.array(TaxonomyLabelSchema),
});
export type TaxonomyAnalysis = z.infer<typeof TaxonomyAnalysisSchema>;

export const AccessibilityTreeSummarySchema = z.object({
  interactiveNodesTotal: z.number().default(0),
  namelessControlsCount: z.number().default(0),
  namelessControlSamples: z.array(z.string()).default([]),
  missingDynamicStateCount: z.number().default(0),
  missingDynamicStateSamples: z.array(z.string()).default([]),
  ariaSnapshotExcerpt: z.string().optional(),
});
export type AccessibilityTreeSummary = z.infer<typeof AccessibilityTreeSummarySchema>;

export const ChartAuditSummarySchema = z.object({
  chartsDetected: z.number().default(0),
  chartsWithoutAccessibleName: z.number().default(0),
  crowdedPieChartsCount: z.number().default(0),
  samples: z.array(z.string()).default([]),
});
export type ChartAuditSummary = z.infer<typeof ChartAuditSummarySchema>;

export const LiveFlowStepSchema = z.object({
  action: z.enum([
    'keyboard_tab',
    'click_control',
    'modal_escape',
    'form_validation',
    'spa_navigation',
    'filter_select',
    'filter_search',
    'filter_toggle',
    'filter_popover',
  ]),
  target: z.string(),
  outcome: z.enum(['pass', 'warn', 'fail']),
  detail: z.string(),
  screenshotPath: z.string().optional(),
});
export type LiveFlowStep = z.infer<typeof LiveFlowStepSchema>;

export const LiveFlowSummarySchema = z.object({
  controlsTested: z.number().default(0),
  deadControlsCount: z.number().default(0),
  deadControlSamples: z.array(z.string()).default([]),
  filtersTestedCount: z.number().default(0),
  brokenFiltersCount: z.number().default(0),
  brokenFilterSamples: z.array(z.string()).default([]),
  searchWithoutEmptyStateCount: z.number().default(0),
  keyboardTabStopsCount: z.number().default(0),
  invisibleFocusStopsCount: z.number().default(0),
  modalsOpenedCount: z.number().default(0),
  modalsWithoutEscapeCount: z.number().default(0),
  formsTestedCount: z.number().default(0),
  formsWithoutValidationCount: z.number().default(0),
  steps: z.array(LiveFlowStepSchema).default([]),
});
export type LiveFlowSummary = z.infer<typeof LiveFlowSummarySchema>;

export const ComponentAuditSummarySchema = z.object({
  componentType: ComponentTypeIdSchema,
  displayName: z.string(),
  instancesDetected: z.number().default(0),
  status: AuditCheckStatusSchema,
  findingsCount: z.number().default(0),
  criticalCount: z.number().default(0),
  highCount: z.number().default(0),
  apgReference: z.string(),
  keyNotes: z.string(),
});
export type ComponentAuditSummary = z.infer<typeof ComponentAuditSummarySchema>;

export const NonComponentizedPatternSchema = z.object({
  componentType: ComponentTypeIdSchema,
  displayName: z.string(),
  occurrences: z.number(),
  files: z.array(z.string()).default([]),
  reason: z.string(),
  statesAtRisk: z.array(z.string()).default([]),
});
export type NonComponentizedPattern = z.infer<typeof NonComponentizedPatternSchema>;

export const ProjectDesignSystemInventorySchema = z.object({
  componentizationStatus: z.enum(['none', 'partial', 'mature']),
  hasDesignMd: z.boolean().default(false),
  designMdPath: z.string().optional(),
  hasComponentsMd: z.boolean().default(false),
  componentsMdPath: z.string().optional(),
  hasCustomOverridesFile: z.boolean().default(false),
  uiLibrariesDetected: z.array(z.string()).default([]),
  reusableComponentsFound: z
    .array(
      z.object({
        name: z.string(),
        relativePath: z.string(),
      })
    )
    .default([]),
  nonComponentizedPatterns: z.array(NonComponentizedPatternSchema).default([]),
  consistencyObservation: z.string(),
  designDocsExcerpt: z.string().optional(),
});
export type ProjectDesignSystemInventory = z.infer<typeof ProjectDesignSystemInventorySchema>;

export const ViewArchetypeSchema = z.enum([
  'dashboard',
  'list-catalog',
  'form-creation',
  'wizard-flow',
  'detail',
  'auth',
  'landing',
  'general',
]);
export type ViewArchetype = z.infer<typeof ViewArchetypeSchema>;

export const DesignDecisionSkillIdSchema = z.enum([
  'filter-placement',
  'wizard-progress',
  'progressive-form',
  'modal-vs-drawer',
  'dashboard-density',
  'navigation-layout',
  'control-proportion',
  'peer-alignment',
  'truncation-guard',
  'variant-consistency',
  'view-connectivity',
  'design-polish',
  'motion-craft',
]);
export type DesignDecisionSkillId = z.infer<typeof DesignDecisionSkillIdSchema>;

export const ViewDesignTelemetrySchema = z.object({
  viewId: z.string(),
  sourcePath: z.string().optional(),
  url: z.string().optional(),
  archetype: ViewArchetypeSchema.default('general'),
  filterLayout: z
    .object({
      position: z.enum(['top', 'left', 'right', 'drawer', 'none']).default('none'),
      filterCount: z.number().default(0),
      heightPx: z.number().default(0),
      widthPx: z.number().default(0),
      wrapsMultipleRows: z.boolean().default(false),
      hasActiveFilterChips: z.boolean().default(false),
      hasClearFilters: z.boolean().default(false),
    })
    .default({}),
  navigationLayout: z
    .object({
      hasLeftSidebar: z.boolean().default(false),
      leftSidebarWidthPx: z.number().default(0),
      topNavItemCount: z.number().default(0),
      hasDoubleSidebar: z.boolean().default(false),
      mainContentWidthRatio: z.number().default(1),
    })
    .default({}),
  formComplexity: z
    .object({
      formCount: z.number().default(0),
      maxFieldsInSingleForm: z.number().default(0),
      requiredFieldsCount: z.number().default(0),
      optionalFieldsCount: z.number().default(0),
      fieldsetCount: z.number().default(0),
      hasMultiColumnInputs: z.boolean().default(false),
      formHeightToViewportRatio: z.number().default(0),
      modalFormFieldsCount: z.number().default(0),
      modalHasInternalScroll: z.boolean().default(false),
      hasStepControls: z.boolean().default(false),
      hasBackStepControl: z.boolean().default(false),
      hasProgressIndicator: z.boolean().default(false),
      hasReviewStep: z.boolean().default(false),
      detectedStepCount: z.number().default(0),
    })
    .default({}),
  dataDensity: z
    .object({
      tableCount: z.number().default(0),
      maxTableColumns: z.number().default(0),
      chartCount: z.number().default(0),
      kpiCardCount: z.number().default(0),
    })
    .default({}),
  visualCraft: z
    .object({
      disproportionateDropdowns: z
        .array(
          z.object({
            label: z.string(),
            selector: z.string(),
            containerWidthPx: z.number(),
            contentWidthPx: z.number(),
            fillRatio: z.number(),
          })
        )
        .default([]),
      crampedControlSpacing: z
        .array(
          z.object({
            issueType: z.enum(['icon-edge-cramped', 'asymmetric-padding', 'icon-label-cramped']),
            label: z.string(),
            selector: z.string(),
            measuredPx: z.number(),
            oppositePx: z.number().optional(),
            detail: z.string(),
          })
        )
        .default([]),
      misalignedPeerGroups: z
        .array(
          z.object({
            groupType: z.enum(['toolbar-controls', 'kpi-cards', 'sibling-buttons']),
            sampleLabels: z.array(z.string()),
            verticalOffsetPx: z.number(),
            heightDeltaPx: z.number(),
            detail: z.string(),
          })
        )
        .default([]),
      truncatedElements: z
        .array(
          z.object({
            context: z.enum(['table-cell', 'button-tab', 'heading-title', 'label-badge']),
            text: z.string(),
            selector: z.string(),
            hasTooltip: z.boolean(),
            overflowPx: z.number(),
          })
        )
        .default([]),
      controlStyleSamples: z
        .array(
          z.object({
            role: z.enum(['button', 'input-select', 'badge', 'tab', 'header']),
            normalizedLabel: z.string(),
            selector: z.string(),
            heightPx: z.number(),
            borderRadiusPx: z.number(),
            radiusShape: z.enum(['square', 'rounded', 'pill']),
            fontSizePx: z.number(),
            fontWeight: z.string().optional(),
            paddingX: z.number(),
            backgroundColor: z.string().optional(),
            borderColor: z.string().optional(),
            textColor: z.string().optional(),
          })
        )
        .default([]),
      designPolish: z
        .object({
          wrappedControls: z
            .array(
              z.object({
                label: z.string(),
                selector: z.string(),
                lines: z.number(),
                viewport: z.string(),
              })
            )
            .default([]),
          thinSmallTexts: z
            .array(
              z.object({
                text: z.string(),
                selector: z.string(),
                fontSizePx: z.number(),
                fontWeight: z.number(),
              })
            )
            .default([]),
          shiftedActiveNavItems: z
            .array(
              z.object({
                label: z.string(),
                selector: z.string(),
                shiftPx: z.number(),
              })
            )
            .default([]),
          excessAlignmentAxes: z
            .array(
              z.object({
                container: z.string(),
                axesCount: z.number(),
                detail: z.string(),
              })
            )
            .default([]),
          muddyColoredShadows: z
            .array(
              z.object({
                selector: z.string(),
                backgroundColor: z.string(),
                boxShadow: z.string(),
              })
            )
            .default([]),
          fadedOverlapGroups: z
            .array(
              z.object({
                selector: z.string(),
                childCount: z.number(),
              })
            )
            .default([]),
          unhungQuotes: z
            .array(
              z.object({
                selector: z.string(),
                text: z.string(),
              })
            )
            .default([]),
          brokenImagesCount: z.number().default(0),
          lazyLcpImagesCount: z.number().default(0),
        })
        .optional(),
      motionCraft: z
        .object({
          transitionAllCount: z.number().default(0),
          layoutAnimatingCount: z.number().default(0),
          animatedFocusRingCount: z.number().default(0),
          hasReducedMotionMedia: z.boolean().default(false),
          hasMotionRules: z.boolean().default(false),
          unmutedAutoplayVideosCount: z.number().default(0),
          samples: z.array(z.string()).default([]),
        })
        .optional(),
    })
    .optional(),
});
export type ViewDesignTelemetry = z.infer<typeof ViewDesignTelemetrySchema>;

export const DesignDecisionVerdictSchema = z.object({
  id: z.string(),
  skillId: DesignDecisionSkillIdSchema,
  skillName: z.string(),
  viewId: z.string(),
  archetype: ViewArchetypeSchema,
  status: z.enum(['aligned', 'adjust', 'critical_adjust']),
  severity: SeveritySchema,
  currentPattern: z.string(),
  recommendedPattern: z.string(),
  measuredSignals: z.array(z.string()).default([]),
  rationale: z.string(),
  tradeoffSummary: z.string(),
  frameworkReference: z.string(),
  location: z
    .object({
      file: z.string().optional(),
      url: z.string().optional(),
    })
    .default({}),
});
export type DesignDecisionVerdict = z.infer<typeof DesignDecisionVerdictSchema>;

export const LiveViewCaptureSchema = z.object({
  url: z.string(),
  routePath: z.string(),
  title: z.string(),
  desktopScreenshot: z.string().optional(),
  mobileScreenshot: z.string().optional(),
  loadingSimulationScreenshot: z.string().optional(),
  errorSimulationScreenshot: z.string().optional(),
  loadingIndicatorDetectedOnDelay: z.boolean(),
  errorUiDetectedOnHttp500: z.boolean(),
  consoleErrors: z.array(z.string()),
  contrastWarnings: z.array(
    z.object({
      selector: z.string(),
      text: z.string(),
      ratio: z.number(),
      foreground: z.string(),
      background: z.string(),
    })
  ),
  smallTouchTargets: z.array(
    z.object({
      selector: z.string(),
      text: z.string(),
      width: z.number(),
      height: z.number(),
    })
  ),
  horizontalOverflowPx: z.number().default(0),
  crowdedTouchTargetsCount: z.number().default(0),
  tinyTextWarnings: z
    .array(
      z.object({
        selector: z.string(),
        text: z.string(),
        fontSizePx: z.number(),
      })
    )
    .default([]),
  missingPointerCursorCount: z.number().default(0),
  hasCurrentNavIndicator: z.boolean().default(false),
  colorOnlyLinksCount: z.number().default(0),
  blockingMobileModalsCount: z.number().default(0),
  accessibilityTreeSummary: AccessibilityTreeSummarySchema.optional(),
  chartAudit: ChartAuditSummarySchema.optional(),
  liveFlowSummary: LiveFlowSummarySchema.optional(),
  componentCounts: z.record(z.string(), z.number()).optional(),
  designTelemetry: ViewDesignTelemetrySchema.optional(),
  navLinks: z.array(NavLinkItemSchema),
  headings: z.array(z.object({ level: z.number(), text: z.string() })),
  hasBreadcrumb: z.boolean(),
  hasMainLandmark: z.boolean(),
  hasNavLandmark: z.boolean(),
});
export type LiveViewCapture = z.infer<typeof LiveViewCaptureSchema>;

export const FileFixPatchSchema = z.object({
  id: z.string(),
  findingId: z.string(),
  severity: SeveritySchema,
  title: z.string(),
  rationale: z.string(),
  filePath: z.string(),
  searchBlock: z.string(),
  replaceBlock: z.string(),
});
export type FileFixPatch = z.infer<typeof FileFixPatchSchema>;

export const FixPlanSchema = z.object({
  generatedAt: z.string(),
  targetSrc: z.string().optional(),
  summary: z.string(),
  patches: z.array(FileFixPatchSchema),
});
export type FixPlan = z.infer<typeof FixPlanSchema>;

export const ScoreBandSchema = z.enum([
  'critico',
  'insuficiente',
  'aprobado',
  'solido',
  'referente',
]);
export type ScoreBand = z.infer<typeof ScoreBandSchema>;

export const TopicScoreSchema = z.object({
  topicId: z.string(),
  topicName: z.string(),
  depth: AuditDepthSchema.default('deep'),
  score: z.number().min(0).max(10),
  maxScore: z.literal(10).default(10),
  band: ScoreBandSchema,
  findingsCount: z.number(),
  criticalCount: z.number(),
  highCount: z.number(),
  rationale: z.string(),
});
export type TopicScore = z.infer<typeof TopicScoreSchema>;

export const UxScoresSchema = z.object({
  scale: z.literal(10).default(10),
  overall: z.number().min(0).max(10),
  band: ScoreBandSchema,
  selectedTopics: z.array(z.string()),
  topicScores: z.array(TopicScoreSchema),
});
export type UxScores = z.infer<typeof UxScoresSchema>;

export const UxWaiverEntrySchema = z.object({
  file: z.string(),
  line: z.number(),
  marker: z.enum(['ux-waiver', 'shortcut']),
  ruleOrScope: z.string(),
  reason: z.string(),
  upgradeTrigger: z.string().optional(),
  hasNoTrigger: z.boolean(),
});
export type UxWaiverEntry = z.infer<typeof UxWaiverEntrySchema>;

export const UxAuditReportSchema = z.object({
  metadata: z.object({
    generatedAt: z.string(),
    toolVersion: z.string(),
    sourceDir: z.string().optional(),
    targetUrl: z.string().optional(),
    aiEnabled: z.boolean(),
    aiModel: z.string().optional(),
    filesScanned: z.number(),
    liveViewsScanned: z.number(),
    activeSkills: z.array(z.string()).default([]),
    defaultDepth: AuditDepthSchema.default('deep'),
  }),
  brief: UxBriefSchema.optional(),
  executiveSummary: z.string(),
  scores: UxScoresSchema,
  jtbd: z.array(JtbdItemSchema).default([]),
  heuristicChecklist: z.array(HeuristicChecklistSectionSchema).default([]),
  componentAudit: z.array(ComponentAuditSummarySchema).default([]),
  projectDesignSystem: ProjectDesignSystemInventorySchema.optional(),
  designDecisions: z.array(DesignDecisionVerdictSchema).default([]),
  waivers: z.array(UxWaiverEntrySchema).optional(),
  notChecked: z.array(z.string()).optional(),
  findings: z.array(UxFindingSchema),
  stateCoverage: z.array(ViewStateCoverageSchema),
  navigation: NavigationAnalysisSchema,
  taxonomy: TaxonomyAnalysisSchema,
  cardSorting: CardSortingAnalysisSchema,
  liveCaptures: z.array(LiveViewCaptureSchema),
  quickWins: z.array(z.string()),
  structuralImprovements: z.array(z.string()),
});
export type UxAuditReport = z.infer<typeof UxAuditReportSchema>;

export interface StaticFileAnalysis {
  filePath: string;
  relativePath: string;
  viewId: string;
  isView?: boolean;
  fileType: 'html' | 'jsx' | 'tsx' | 'vue' | 'svelte' | 'angular' | 'css';
  title: string;
  headings: Array<{ level: number; text: string; line?: number }>;
  navLinks: NavLinkItem[];
  labels: TaxonomyLabel[];
  cards: CardSortItem[];
  hasBreadcrumb: boolean;
  primaryNavCount: number;
  stateCoverage: ViewStateCoverage;
  componentCounts?: Partial<Record<ComponentTypeId, number>>;
  designTelemetry?: ViewDesignTelemetry;
  findings: UxFinding[];
  snippetPreview: string;
}
