# @org/api-works

The dental laboratory's work register (what used to be one row in the monthly
Excel sheet): a work for a doctor, with its items (catalog service × number of
elements, price kept as it was when saved), its technicians and its status.
Routes are listed in `src/lib/http.ts`; validation and totals live in
`@org/models` (`work.model.ts`). The patient name is personal data: never log
it, and never put it in a URL.
