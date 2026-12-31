import type { FieldConstraints, FieldKind, FieldStatus } from './schema';

export interface FieldValidationOutcome {
  readonly status: FieldStatus;
  readonly reason: string;
  readonly hasValue: boolean;
}

/**
 * Evaluates a non-sensitive form control's completion/validity state WITHOUT returning its value.
 * Callers MUST verify the control is non-sensitive before calling this helper.
 */
export function evaluateFieldStatus(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  kind: FieldKind,
  constraints: FieldConstraints,
  radioGroupChecked?: boolean,
  hasVisibleSiteError?: boolean
): FieldValidationOutcome {
  const siteInvalid = el.getAttribute('aria-invalid') === 'true' || el.validity?.customError;
  if (el.validity?.badInput) return { status: 'invalid', reason: 'Invalid value format', hasValue: false };
  if (kind === 'radio') {
    const checked = radioGroupChecked ?? (el instanceof HTMLInputElement ? el.checked : false);
    if (hasVisibleSiteError || siteInvalid) {
      return { status: 'invalid', reason: hasVisibleSiteError ? 'Visible site error message shown' : 'Marked invalid by the site', hasValue: checked };
    }
    if (checked) {
      return { status: 'valid', reason: 'Selection made', hasValue: true };
    }
    if (constraints.required) {
      return { status: 'missing', reason: 'Required selection is empty', hasValue: false };
    }
    return { status: 'unknown', reason: 'Optional selection not set', hasValue: false };
  }

  if (kind === 'checkbox') {
    const checked = el instanceof HTMLInputElement ? el.checked : false;
    if (hasVisibleSiteError || siteInvalid) {
      return { status: 'invalid', reason: hasVisibleSiteError ? 'Visible site error message shown' : 'Marked invalid by the site', hasValue: checked };
    }
    if (checked) {
      return { status: 'valid', reason: 'Checked', hasValue: true };
    }
    if (constraints.required) {
      return { status: 'missing', reason: 'Required checkbox is unchecked', hasValue: false };
    }
    return { status: 'unknown', reason: 'Optional checkbox unchecked', hasValue: false };
  }

  if (siteInvalid || hasVisibleSiteError) {
    const nonEmpty =
      el instanceof HTMLSelectElement
        ? el.selectedIndex >= 0 && (el.options[el.selectedIndex]?.value.trim() ?? '') !== ''
        : el.value.trim().length > 0;
    return {
      status: 'invalid',
      reason: hasVisibleSiteError ? 'Visible site error message shown' : 'Marked invalid by the site',
      hasValue: nonEmpty,
    };
  }

  if (el instanceof HTMLSelectElement) {
    const selectedIndex = el.selectedIndex;
    const selectedOption = selectedIndex >= 0 ? el.options[selectedIndex] : undefined;
    const isPlaceholderOption =
      selectedIndex < 0 ||
      selectedOption?.disabled === true ||
      selectedOption?.value.trim() === '';
    if (isPlaceholderOption) {
      if (constraints.required) {
        return { status: 'missing', reason: 'Required choice not selected', hasValue: false };
      }
      return { status: 'unknown', reason: 'Optional choice not selected', hasValue: false };
    }
    return { status: 'valid', reason: 'Choice selected', hasValue: true };
  }

  const rawLength = el.value.trim().length;
  const hasValue = rawLength > 0;

  if (!hasValue) {
    if (constraints.required) {
      return { status: 'missing', reason: 'Required field is empty', hasValue: false };
    }
    return { status: 'unknown', reason: 'Optional field is empty', hasValue: false };
  }

  const validity = el.validity;
  if (validity) {
    if (validity.typeMismatch) {
      return { status: 'invalid', reason: formatTypeMismatchReason(kind), hasValue: true };
    }
    if (validity.patternMismatch) {
      return { status: 'invalid', reason: 'Does not match the required format', hasValue: true };
    }
    if (validity.tooShort) {
      return {
        status: 'invalid',
        reason: constraints.minLength
          ? `Too short (minimum ${constraints.minLength} characters)`
          : 'Entry is shorter than required',
        hasValue: true,
      };
    }
    if (validity.tooLong) {
      return {
        status: 'invalid',
        reason: constraints.maxLength
          ? `Too long (maximum ${constraints.maxLength} characters)`
          : 'Entry exceeds maximum length',
        hasValue: true,
      };
    }
    if (validity.rangeUnderflow) {
      return {
        status: 'invalid',
        reason: constraints.min !== undefined ? `Below minimum (${constraints.min})` : 'Value is below minimum',
        hasValue: true,
      };
    }
    if (validity.rangeOverflow) {
      return {
        status: 'invalid',
        reason: constraints.max !== undefined ? `Above maximum (${constraints.max})` : 'Value is above maximum',
        hasValue: true,
      };
    }
    if (validity.stepMismatch) {
      return { status: 'invalid', reason: 'Value does not match allowed step', hasValue: true };
    }
    if (validity.badInput) {
      return { status: 'invalid', reason: 'Invalid value format', hasValue: true };
    }
    if (validity.customError) {
      return { status: 'invalid', reason: 'Site validation flagged an error', hasValue: true };
    }
    if (!validity.valid && !validity.valueMissing) {
      return { status: 'invalid', reason: 'Format check failed', hasValue: true };
    }
  }

  if (constraints.minLength !== undefined && rawLength < constraints.minLength) {
    return {
      status: 'invalid',
      reason: `Too short (minimum ${constraints.minLength} characters)`,
      hasValue: true,
    };
  }

  return { status: 'valid', reason: 'Meets visible field checks', hasValue: true };
}

function formatTypeMismatchReason(kind: FieldKind): string {
  switch (kind) {
    case 'email':
      return 'Enter a valid email address format';
    case 'url':
      return 'Enter a valid web address (starting with https://)';
    case 'number':
      return 'Enter a valid number';
    default:
      return 'Format does not match expected field type';
  }
}

export function deriveFormatHint(
  el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  kind: FieldKind,
  hintText = ''
): string | undefined {
  if (kind === 'email') return 'Email format (name@example.com)';
  if (kind === 'tel') {
    if (/\+\d{1,3}|country\s*code|international/i.test(hintText)) {
      return 'International phone number (include country code if asked)';
    }
    return 'Phone number';
  }
  if (kind === 'url') return 'Web address (https://...)';
  if (kind === 'date') {
    if (/dd\/mm\/yyyy/i.test(hintText)) return 'Date (DD/MM/YYYY)';
    if (/mm\/dd\/yyyy/i.test(hintText)) return 'Date (MM/DD/YYYY)';
    if (/yyyy-mm-dd/i.test(hintText)) return 'Date (YYYY-MM-DD)';
    return 'Date';
  }
  if (kind === 'time') return 'Time';
  if (kind === 'number') {
    const min = el.getAttribute('min');
    const max = el.getAttribute('max');
    if (min !== null && max !== null) return `Number between ${min} and ${max}`;
    if (min !== null) return `Number at least ${min}`;
    if (max !== null) return `Number at most ${max}`;
    return 'Number';
  }
  if (el instanceof HTMLInputElement && el.hasAttribute('pattern')) {
    return 'Site specifies a custom format';
  }
  return undefined;
}
