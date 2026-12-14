/** The contact form's choices. The server accepts only these, so nothing a visitor types reaches an email. */
export const CONTACT_DEPARTMENTS = [
  { value: "General Inquiries", label: "General Inquiries (official@lhinigeria.org)" },
  { value: "Partnerships & Grants", label: "Partnerships & Grants" },
  { value: "Programs & Interventions", label: "Programs & Field Interventions" },
  { value: "Feedback & Safeguarding", label: "Feedback / PSEA Safeguarding" },
  { value: "Recruitment & Careers", label: "Recruitment & Careers" },
  { value: "Disability Fund", label: "Disability Fund Inquiries" },
] as const;

export const CONTACT_OFFICES = [
  { value: "Sokoto Headquarters", label: "Sokoto Headquarters (Eastern Byepass)" },
  { value: "Abuja Liaison Office", label: "Abuja Liaison Office (Gwarimpa)" },
  { value: "Maiduguri Field Office", label: "Maiduguri Field Office (Damboa Road, Borno)" },
  { value: "Other Field State", label: "Other State Field Office" },
] as const;

export const values = <T extends readonly { value: string }[]>(list: T) => list.map((o) => o.value) as unknown as [T[number]["value"], ...T[number]["value"][]];
