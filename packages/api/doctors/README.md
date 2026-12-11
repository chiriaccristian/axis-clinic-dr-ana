# @org/api-doctors

The dental laboratory's clients (doctors and clinics): list, create, edit,
deactivate, and import a list of names pasted from a spreadsheet. Routes are
listed in `src/lib/http.ts`; validation and name matching live in
`@org/models` (`doctor.model.ts`). Contact details are personal data: never
log them.
