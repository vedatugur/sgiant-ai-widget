/**
 * "E-MAIL OR PHONE: AT LEAST ONE" (3.11.0): a business's form may ask for
 * one way to reach the visitor without asking for a particular one.
 *
 * A form in the forms read may carry `contactRule: "email_or_phone"`
 * (absent: no rule). The server's rule, mirrored here so the visitor is
 * told before anything is sent: when no e-mail field and no phone field of
 * the form has a non-blank answer, the submit is refused 400 `FIELDS` with
 * `problems: { <each e-mail and phone field not required by itself>:
 * "emailOrPhone" }`; a field required by itself keeps its own "required".
 * Once one of them is given, each is judged as itself (a wrong e-mail is
 * still wrong).
 *
 * Kept apart from ./site-form so the form's drawing stays as it was: the
 * form asks this file which fields the rule covers, what to show on them,
 * and what it holds back.
 */
import { PREFIX } from "./prefix";

export type ContactRule = "email_or_phone";

/** The one rule the platform sends, or undefined. */
export function readContactRule(value: unknown): ContactRule | undefined {
  return value === "email_or_phone" ? value : undefined;
}

interface RuleField {
  id: string;
  type: string;
  required: boolean;
}

interface RuleForm {
  fields: readonly RuleField[];
  contactRule?: ContactRule;
}

/** The fields the rule is about: every e-mail and phone field of a form
 *  that carries it; none otherwise. */
export function contactRuleFields<F extends RuleField>(def: { fields: readonly F[]; contactRule?: ContactRule }): F[] {
  if (def.contactRule !== "email_or_phone") return [];
  return def.fields.filter((f) => f.type === "email" || f.type === "phone");
}

/**
 * Whether `field` is drawn as the rule's: not "(optional)", with the
 * rule's sentence under it. Only where the rule decides something: when
 * one of its fields is required by itself, the rule is met whenever that
 * one is, and the others are optional as they say.
 */
export function coveredByContactRule(def: RuleForm, field: RuleField): boolean {
  const fields = contactRuleFields(def);
  return !fields.some((f) => f.required) && fields.some((f) => f.id === field.id);
}

/**
 * What the rule holds back, as the server would say it: `{}` when the form
 * has no rule or one of its e-mail and phone fields has an answer; else
 * `"emailOrPhone"` for each of them not required by itself.
 */
export function contactRuleProblems(
  def: RuleForm,
  answers: Readonly<Record<string, unknown>>
): Record<string, "emailOrPhone"> {
  const fields = contactRuleFields(def);
  if (!fields.length) return {};
  const given = fields.some((f) => {
    const v = answers[f.id];
    return typeof v === "string" && v.trim() !== "";
  });
  if (given) return {};
  const out: Record<string, "emailOrPhone"> = {};
  for (const f of fields) if (!f.required) out[f.id] = "emailOrPhone";
  return out;
}

/** The class of the hint a covered field carries, in place of "(optional)". */
export const CONTACT_RULE_HINT = `${PREFIX}-site-form-rule`;

/** The hint under a covered field: the rule's own sentence, said before
 *  anything is wrong (hidden while the field shows it as an error). */
export function contactRuleHint(sentence: string): HTMLElement {
  const h = document.createElement("div");
  h.className = `${PREFIX}-site-form-help ${CONTACT_RULE_HINT}`;
  h.textContent = sentence;
  return h;
}
