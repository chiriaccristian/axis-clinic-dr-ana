import { t } from '@org/cabinet-app-util-i18n';
import {
  isCodeField,
  type ConsentBlock,
  type PracticeProfile,
} from '@org/cabinet-models';
import type { ChangeEvent, FocusEvent } from 'react';

type Answer = string | string[] | undefined;
type Filled = Extract<ConsentBlock, { type: 'choice' | 'multi' | 'field' }>;

const inputClass =
  'mt-1 block min-h-[52px] w-full rounded-xl border border-line bg-white px-3 text-[17px] text-ink focus:border-wine focus:outline-none disabled:bg-ivory';

const optionClass =
  'flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 text-[17px] has-[:checked]:border-wine has-[:checked]:bg-ivory';

/** A required answer still missing after Următorul: as on the patient form. */
const invalidInputClass =
  'mt-1 block min-h-[52px] w-full rounded-xl border-2 border-alert bg-alert-soft px-3 text-[17px] text-ink focus:outline-none';
const invalidOptionClass =
  'flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border-2 border-alert bg-alert-soft px-4 text-[17px]';

/** The line under a highlighted answer that says what to do. */
export function MissingHint({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} className="mt-1 text-[14px] font-medium text-alert">
      {text}
    </p>
  );
}

/** The company and doctor, from Settings, as the form prints them. */
export function ProviderBlock({ practice }: { practice: PracticeProfile }) {
  const rows = [
    ['consents.provider.legalName', practice.legalName],
    ['consents.provider.taxId', practice.taxId],
    ['consents.provider.tradeRegister', practice.tradeRegister],
    ['consents.provider.phone', practice.phone],
    ['consents.provider.address', practice.address],
  ] as const;
  const doctor = practice.doctorName
    ? [practice.doctorName, practice.doctorTitle].filter(Boolean).join(', ')
    : null;
  return (
    <div>
      <h3 className="font-semibold text-ink">{t('consents.provider.title')}</h3>
      <ul className="mt-1 text-ink">
        {rows.map(
          ([label, value]) =>
            value && (
              <li key={label}>
                {t(label)}: {value}
              </li>
            ),
        )}
        {doctor && (
          <li>
            {t('consents.provider.doctor')}: {doctor}
          </li>
        )}
      </ul>
    </div>
  );
}

function Label({ block }: { block: Filled }) {
  const required = block.type !== 'multi' && block.required;
  return (
    <>
      {block.label}
      {required && (
        <span className="ml-1 text-[13px] font-normal text-wine">
          ({t('consents.required')})
        </span>
      )}
    </>
  );
}

/**
 * One block that takes an answer. `editable` says whether the person
 * holding the tablet may change it; otherwise the answer is only shown.
 */
export function AnswerBlock({
  block,
  value,
  editable,
  invalid = false,
  onChange,
  onCommit,
}: {
  block: Filled;
  value: Answer;
  editable: boolean;
  /** Required, still unanswered, and the patient already tried to go on. */
  invalid?: boolean;
  /** Every keystroke or tap. */
  onChange: (value: string | string[]) => void;
  /** When the answer is final enough to save (tap, or leaving a text box). */
  onCommit: (value: string | string[]) => void;
}) {
  if (block.type === 'field') {
    const text = typeof value === 'string' ? value : '';
    // The form's code comes from the server; it is shown, never typed.
    if (isCodeField(block))
      return (
        <label className="block font-medium text-ink">
          {block.label}
          <input
            type="text"
            value={text}
            readOnly
            aria-readonly="true"
            className={`${inputClass} cursor-default bg-ivory text-muted`}
          />
        </label>
      );
    if (!editable)
      return (
        <div>
          <p className="font-medium text-ink">{block.label}</p>
          <p className="whitespace-pre-line text-ink">
            {text || t('consents.notFilled')}
          </p>
        </div>
      );
    const hintId = `missing-${block.id}`;
    const base = invalid ? invalidInputClass : inputClass;
    const shared = {
      value: text,
      className: block.multiline ? `${base} py-2` : base,
      'aria-invalid': invalid ? true : undefined,
      'aria-describedby': invalid ? hintId : undefined,
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        onChange(e.target.value),
      onBlur: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        onCommit(e.target.value),
    };
    return (
      <div>
        <label
          className={`block font-medium ${invalid ? 'text-alert' : 'text-ink'}`}
        >
          <Label block={block} />
          {block.multiline ? (
            <textarea rows={3} {...shared} />
          ) : (
            <input type="text" {...shared} />
          )}
        </label>
        {invalid && <MissingHint id={hintId} text={t('consents.fillField')} />}
      </div>
    );
  }

  const picked = Array.isArray(value) ? value : value ? [value] : [];
  const toggle = (optionId: string) => {
    if (block.type === 'choice') return optionId;
    return picked.includes(optionId)
      ? picked.filter((id) => id !== optionId)
      : [...picked, optionId];
  };
  const hintId = `missing-${block.id}`;
  return (
    <fieldset
      aria-invalid={invalid ? true : undefined}
      aria-describedby={invalid ? hintId : undefined}
    >
      <legend className={`font-medium ${invalid ? 'text-alert' : 'text-ink'}`}>
        <Label block={block} />
      </legend>
      <div className="mt-2 space-y-2">
        {block.options.map((option) => (
          <label
            key={option.id}
            className={invalid ? invalidOptionClass : optionClass}
          >
            <input
              type={block.type === 'choice' ? 'radio' : 'checkbox'}
              name={block.id}
              className="size-6 accent-wine"
              checked={picked.includes(option.id)}
              disabled={!editable}
              onChange={() => {
                const next = toggle(option.id);
                onChange(next);
                onCommit(next);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
      {invalid && <MissingHint id={hintId} text={t('consents.pickOption')} />}
    </fieldset>
  );
}
