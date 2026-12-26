/**
 * Dépôt et modification d'une opportunité, étape par étape.
 *
 * Le questionnaire vient du backend : un tronc commun, plus un volet propre au métier du
 * département. À la création, la saisie est gardée sur l'appareil jusqu'à l'envoi.
 */
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type { Opportunity, QuestionnaireSection } from "@/api/types";
import { Page, PageHeader } from "@/app/Layout";
import { ErrorState, Loading } from "@/components/ui";
import { useDepartments, useSites } from "@/features/admin/queries";
import { useAuth } from "@/features/auth/auth";
import { formatNumber } from "@/lib/format";
import { DeleteOpportunity } from "./DeleteOpportunity";
import { QuestionField } from "./QuestionField";
import { fieldErrors, payloadOf, problem, readDraft, valuesOf, writeDraft } from "./formState";
import type { FormValue, Values } from "./formState";
import { useCreateOpportunity, useOpportunity, useQuestionnaire, useUpdateOpportunity } from "./queries";

function Questions({
  section,
  values,
  errors,
  onChange,
}: {
  section: QuestionnaireSection;
  values: Values;
  errors: Record<string, string>;
  onChange: (field: string, value: FormValue) => void;
}) {
  const checks = section.questions.filter((question) => question.type === "boolean");
  const fields = section.questions.filter((question) => question.type !== "boolean");
  const render = (question: (typeof fields)[number]) => (
    <QuestionField
      key={question.field}
      question={question}
      value={values[question.field] ?? null}
      error={errors[question.field]}
      onChange={(value) => onChange(question.field, value)}
    />
  );
  return (
    <>
      {checks.length > 0 && (
        <fieldset className="checks">
          <legend>Cochez ce qui s'applique</legend>
          {checks.map(render)}
        </fieldset>
      )}
      {fields.length > 0 && <div className="form-grid">{fields.map(render)}</div>}
    </>
  );
}

function Recap({
  sections,
  values,
  place,
  onEdit,
}: {
  sections: QuestionnaireSection[];
  values: Values;
  place: string;
  onEdit: (step: number) => void;
}) {
  const show = (value: FormValue) =>
    typeof value === "boolean" ? "Oui" : typeof value === "number" ? formatNumber(value) : value;
  return (
    <>
      {sections.map((section, index) => {
        const answered = section.questions.filter(({ field }) => ![null, undefined, "", false].includes(values[field] as null));
        return (
          <section className="recap" key={section.code}>
            <header>
              <h3>{section.title}</h3>
              <button type="button" className="btn btn-quiet" onClick={() => onEdit(index)}>
                Modifier<span className="visually-hidden"> : {section.title}</span>
              </button>
            </header>
            <dl className="facts">
              {index === 0 && (
                <div>
                  <dt>Rattachement</dt>
                  <dd>{place}</dd>
                </div>
              )}
              {answered.map(({ field, label, unit }) => (
                <div key={field}>
                  <dt>{label}</dt>
                  <dd>
                    {show(values[field])} {unit}
                  </dd>
                </div>
              ))}
            </dl>
            {answered.length === 0 && index > 0 && <p className="muted">Rien de renseigné.</p>}
          </section>
        );
      })}
    </>
  );
}

function Form({ existing }: { existing: Opportunity | null }) {
  const navigate = useNavigate();
  const { can, user, isOrganizationWide } = useAuth();
  const userId = user!.id;
  const { data: allDepartments } = useDepartments(can("department.read"));
  const { data: sites } = useSites(can("site.read"));

  // Un responsable ne dépose que pour ses départements : les autres seraient refusés.
  const own = user!.scope.department_ids;
  const departments = allDepartments?.filter((item) => isOrganizationWide || own.includes(item.id));

  const [initial] = useState(() => (existing ? valuesOf(existing) : null));
  const [draft] = useState(() => (existing ? null : readDraft(userId)));
  const blank = { human_in_the_loop: true };
  const defaultDepartment = own.length === 1 && !isOrganizationWide ? String(own[0]) : "";
  const [values, setValues] = useState<Values>(initial ?? draft?.values ?? blank);
  const [departmentId, setDepartmentId] = useState(
    existing ? String(existing.department_id ?? "") : (draft?.departmentId ?? defaultDepartment),
  );
  const [siteId, setSiteId] = useState(existing ? String(existing.site_id ?? "") : (draft?.siteId ?? ""));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [resumed, setResumed] = useState(draft !== null);
  const [deleting, setDeleting] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const { data: questionnaire, error: loadError } = useQuestionnaire(departmentId ? Number(departmentId) : undefined);
  const create = useCreateOpportunity();
  const update = useUpdateOpportunity();
  const pending = create.isPending || update.isPending;

  const sections = questionnaire
    ? [...questionnaire.common, ...(questionnaire.specific ? [questionnaire.specific] : [])]
    : [];
  const titles = [...sections.map((section) => section.title), "Vérification"];
  const last = titles.length - 1;
  const section = sections[step];

  const changes = {
    ...payloadOf(values, initial),
    ...(!existing || departmentId !== String(existing.department_id ?? "")
      ? { department_id: departmentId ? Number(departmentId) : null }
      : {}),
    ...(!existing || siteId !== String(existing.site_id ?? "") ? { site_id: siteId ? Number(siteId) : null } : {}),
  };
  const dirty = existing ? Object.keys(changes).length > 0 : Object.keys(payloadOf(values, blank)).length > 0;

  useEffect(() => {
    if (!existing && dirty) writeDraft(userId, { values, departmentId, siteId });
  }, [existing, dirty, userId, values, departmentId, siteId]);

  function setValue(field: string, value: FormValue) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors(({ [field]: _fixed, ...others }) => others);
  }

  function go(next: number) {
    setStep(next);
    // Le titre de l'étape reçoit le focus : lecteurs d'écran et défilement suivent.
    requestAnimationFrame(() => heading.current?.focus());
  }

  /** Vérifie les sections données ; ouvre la première qui contient une erreur. */
  function check(upTo: number): boolean {
    const found: Record<string, string> = {};
    let target = -1;
    sections.slice(0, upTo + 1).forEach((item, index) => {
      for (const question of item.questions) {
        const message = problem(question, values[question.field]);
        if (message) found[question.field] = message;
      }
      if (index === 0 && !departmentId && departments?.length) found.department = "Choisissez le département concerné.";
      if (target < 0 && Object.keys(found).length) target = index;
    });
    setErrors(found);
    if (target < 0) return true;
    setStep(target);
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid]")?.focus());
    return false;
  }

  async function save() {
    if (!check(sections.length - 1)) return;
    setFailure(null);
    try {
      const saved = existing
        ? await update.mutateAsync({ id: existing.id, ...changes })
        : await create.mutateAsync(changes);
      if (!existing) writeDraft(userId, null);
      navigate(`/fiches/${saved.id}`);
    } catch (error) {
      const refused = fieldErrors(error);
      const target = sections.findIndex((item) => item.questions.some(({ field }) => refused[field]));
      if (target >= 0) {
        setErrors(refused);
        go(target);
      }
      setFailure(error);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step === last) void save();
    else if (check(step)) go(step + 1);
  }

  function restart() {
    writeDraft(userId, null);
    setValues(blank);
    setDepartmentId(defaultDepartment);
    setSiteId("");
    setErrors({});
    setResumed(false);
    setStep(0);
  }

  const nameOf = (items: { id: number; name: string }[] | undefined, id: string) =>
    items?.find((item) => String(item.id) === id)?.name;
  const place = [nameOf(departments, departmentId), nameOf(sites, siteId)].filter(Boolean).join(", ") || "Non précisé";

  return (
    <>
      <PageHeader
        title={existing?.title ?? "Nouvelle opportunité"}
        subtitle={existing ? `${existing.code}, modification` : "Décrivez le besoin ; la solution et le score en découlent"}
        actions={
          existing && (
            <>
              <button type="button" className="btn" onClick={() => setDeleting(true)}>
                Supprimer
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty || pending || !questionnaire}>
                {pending ? "Enregistrement" : "Enregistrer"}
              </button>
            </>
          )
        }
      />
      <Page>
        {resumed && (
          <div className="notice-box row">
            <span>Votre brouillon a été repris.</span>
            <button type="button" className="btn btn-quiet" onClick={restart}>
              Repartir de zéro
            </button>
          </div>
        )}
        {loadError && <ErrorState error={loadError} />}
        {!questionnaire && !loadError && <Loading />}
        {questionnaire && (
          <div className="wizard">
            <nav aria-label="Étapes">
              <p className="wizard-count">
                Étape {step + 1} sur {titles.length}
              </p>
              <ol>
                {titles.map((title, index) => (
                  <li key={title}>
                    <button
                      type="button"
                      aria-current={index === step ? "step" : undefined}
                      onClick={() => (index <= step || check(index - 1)) && go(index)}
                    >
                      {title}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <form onSubmit={submit} noValidate>
              <h2 ref={heading} tabIndex={-1}>
                {titles[step]}
              </h2>
              {step === 0 && (
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="form-department">Département</label>
                    <select
                      id="form-department"
                      className="select"
                      value={departmentId}
                      aria-invalid={errors.department ? true : undefined}
                      aria-describedby={errors.department ? "form-department-error" : "form-department-help"}
                      onChange={(event) => {
                        setDepartmentId(event.target.value);
                        setErrors(({ department: _fixed, ...others }) => others);
                      }}
                    >
                      <option value="">Choisir</option>
                      {departments?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    {errors.department ? (
                      <span className="field-error" id="form-department-error">
                        {errors.department}
                      </span>
                    ) : (
                      <span className="help" id="form-department-help">
                        Il ajoute quelques questions propres au métier.
                      </span>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="form-site">Site</label>
                    <select id="form-site" className="select" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
                      <option value="">Tous les sites</option>
                      {sites?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              {section ? (
                <Questions section={section} values={values} errors={errors} onChange={setValue} />
              ) : (
                <Recap sections={sections} values={values} place={place} onEdit={go} />
              )}
              {failure != null && <ErrorState error={failure} />}
              <div className="wizard-foot">
                {step > 0 && (
                  <button type="button" className="btn" onClick={() => go(step - 1)}>
                    Précédent
                  </button>
                )}
                {(step < last || !existing) && (
                  <button type="submit" className="btn btn-primary" disabled={pending}>
                    {step < last ? "Continuer" : pending ? "Création" : "Créer l'opportunité"}
                  </button>
                )}
                {!existing && dirty && <span className="muted">Brouillon gardé sur cet appareil</span>}
              </div>
            </form>
          </div>
        )}
      </Page>
      {deleting && existing && (
        <DeleteOpportunity
          opportunity={existing}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate("/opportunites", { replace: true })}
        />
      )}
    </>
  );
}

export default function OpportunityForm() {
  const id = Number(useParams().id) || undefined;
  const { data, error } = useOpportunity(id);
  if (id && !data) {
    return (
      <>
        <PageHeader title="Modifier l'opportunité" />
        <Page>{error ? <ErrorState error={error} /> : <Loading />}</Page>
      </>
    );
  }
  return <Form key={id ?? "new"} existing={id && data ? data : null} />;
}
