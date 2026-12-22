# @org/cabinet-api-catalog

Locations (partner clinics where Dr. Ana works) and procedures (line of
work, usual length, price, follow-up interval) of the practice API.
Routes under `/api`, for any logged-in user, always within the user's
practice: `GET/POST /locations`, `PUT /locations/:id`, `GET/POST
/procedures`, `PUT /procedures/:id`. Rows are deactivated, not deleted,
because past appointments point to them. Validation lives in
`@org/cabinet-models`, shared with the app.
