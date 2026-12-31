import type {
  RuleSource,
  SafeFieldDescriptor,
  TaskGraph,
  TaskGraphCounts,
  TaskStep,
} from './schema';

interface MutableStepGroup {
  readonly key: string;
  readonly title: string;
  readonly formIndex: number;
  readonly isRepeatedGroup: boolean;
  readonly fields: SafeFieldDescriptor[];
}

/**
 * Builds a conservative, deterministic task graph from extracted safe field metadata.
 * Preserves DOM visual ordering, groups by form/section/repeated group,
 * links explicit dependencies, distinguishes blocking vs optional counts,
 * and surfaces next required / first invalid field.
 */
export function buildTaskGraph(fields: readonly SafeFieldDescriptor[]): TaskGraph {
  const ordered = [...fields].sort((a, b) => a.order - b.order);

  const groupMap = new Map<string, MutableStepGroup>();
  const orderedKeys: string[] = [];

  for (const field of ordered) {
    const baseSection = field.section.trim() || 'Form fields';
    const isRepeated = Boolean(field.repeatGroupKey);
    const stepKey = isRepeated
      ? `f${field.formIndex}:repeat:${field.repeatGroupKey}:${field.repeatIndex ?? 1}`
      : `f${field.formIndex}:section:${baseSection.toLowerCase()}`;
    const displayTitle = isRepeated
      ? `${baseSection} (#${field.repeatIndex ?? 1})`
      : baseSection;

    let group = groupMap.get(stepKey);
    if (!group) {
      group = {
        key: stepKey,
        title: displayTitle,
        formIndex: field.formIndex,
        isRepeatedGroup: isRepeated,
        fields: [],
      };
      groupMap.set(stepKey, group);
      orderedKeys.push(stepKey);
    }
    group.fields.push(field);
  }

  const steps: TaskStep[] = orderedKeys.map((key, idx) => {
    const group = groupMap.get(key)!;
    let requiredCount = 0;
    let completedRequiredCount = 0;
    let missingRequiredCount = 0;
    let invalidCount = 0;
    let unknownCount = 0;
    let hasInferred = false;
    const evidenceSet = new Set<string>();

    for (const f of group.fields) {
      if (f.constraints.required) {
        requiredCount += 1;
        if (f.status === 'valid') completedRequiredCount += 1;
        if (f.status === 'missing') missingRequiredCount += 1;
      }
      if (f.status === 'invalid') invalidCount += 1;
      if (f.status === 'unknown') unknownCount += 1;
      if (f.ruleSource === 'inferred') hasInferred = true;

      for (const ev of f.evidence) {
        if (
          ev.source === 'fieldset-legend' ||
          ev.source === 'aria-describedby' ||
          ev.source === 'aria-errormessage' ||
          ev.source === 'inline-hint'
        ) {
          if (evidenceSet.size < 3 && ev.text.trim()) {
            evidenceSet.add(ev.text);
          }
        }
      }
    }

    return {
      stepId: `step-${idx + 1}`,
      title: group.title,
      order: idx,
      formIndex: group.formIndex,
      fieldIds: group.fields.map((f) => f.fieldId),
      requiredCount,
      completedRequiredCount,
      missingRequiredCount,
      invalidCount,
      unknownCount,
      blockingCount: missingRequiredCount + invalidCount,
      isRepeatedGroup: group.isRepeatedGroup,
      ruleSource: hasInferred ? 'inferred' : 'site-provided',
      evidenceSummary: Array.from(evidenceSet),
    };
  });

  let requiredFields = 0;
  let optionalFields = 0;
  let completedRequired = 0;
  let missingRequired = 0;
  let invalidFields = 0;
  let invalidRequiredFields = 0;
  let unknownRequiredFields = 0;
  let unknownFields = 0;
  let validFields = 0;
  let nextRequiredFieldId: string | null = null;
  let firstInvalidFieldId: string | null = null;

  const dependencyEdges: { from: string; to: string; source: RuleSource }[] = [];
  const fieldById = new Map<string, SafeFieldDescriptor>();
  ordered.forEach((f) => fieldById.set(f.fieldId, f));

  for (const field of ordered) {
    if (field.constraints.required) {
      requiredFields += 1;
      if (field.status === 'valid') {
        completedRequired += 1;
      } else if (field.status === 'missing') {
        missingRequired += 1;
        if (nextRequiredFieldId === null) {
          nextRequiredFieldId = field.fieldId;
        }
      } else if (field.status === 'invalid') {
        invalidRequiredFields += 1;
      } else if (field.status === 'unknown') {
        unknownRequiredFields += 1;
        if (nextRequiredFieldId === null) {
          nextRequiredFieldId = field.fieldId;
        }
      }
    } else {
      optionalFields += 1;
    }

    if (field.status === 'valid') validFields += 1;
    if (field.status === 'invalid') {
      invalidFields += 1;
      if (firstInvalidFieldId === null) {
        firstInvalidFieldId = field.fieldId;
      }
    }
    if (field.status === 'unknown') unknownFields += 1;

    for (const depId of field.dependsOn) {
      if (fieldById.has(depId)) {
        dependencyEdges.push({
          from: depId,
          to: field.fieldId,
          source: 'site-provided',
        });
      }
    }
  }

  const allVisibleRequiredComplete =
    requiredFields > 0 &&
    completedRequired === requiredFields &&
    invalidRequiredFields === 0 &&
    unknownRequiredFields === 0;

  const counts: TaskGraphCounts = {
    totalFields: ordered.length,
    requiredFields,
    optionalFields,
    completedRequired,
    missingRequired,
    invalidFields,
    invalidRequiredFields,
    unknownRequiredFields,
    blockingFields: missingRequired + invalidFields + unknownRequiredFields,
    unknownFields,
    validFields,
  };

  return {
    steps,
    counts,
    // Prioritize invalid field first (fix broken input before moving on) or earliest missing/unknown required field.
    nextRequiredFieldId: firstInvalidFieldId ?? nextRequiredFieldId,
    firstInvalidFieldId,
    orderedFieldIds: ordered.map((f) => f.fieldId),
    dependencyEdges,
    manualReviewSections: [],
    allVisibleRequiredComplete,
  };
}
