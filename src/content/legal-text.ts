/**
 * Consent to personal-data processing (152-ФЗ). DRAFT text — the university, as the data
 * operator, must approve the final wording. Bump PD_POLICY_VERSION whenever the text changes.
 * Client-safe (no Node APIs); the hash lives in ./legal.ts.
 */
export const PD_POLICY_VERSION = "2026-12-draft-1";

export const PD_CONSENT_TEXT = `Я даю согласие на обработку моих персональных данных (фамилия, имя, адрес электронной почты, псевдоним, результаты обучения) в целях организации обучения по дисциплине «Лидерство в IT» на платформе «CatHead». Данные хранятся на серверах в Российской Федерации и не передаются третьим лицам. В публичном рейтинге отображаются только псевдоним и игровой аватар. Согласие действует до окончания обучения и может быть отозвано в настройках профиля.`;
