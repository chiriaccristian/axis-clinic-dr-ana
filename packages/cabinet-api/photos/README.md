# @org/cabinet-api-photos

Clinical photos in a patient's record. Images go straight from the browser
to a private Cloud Storage bucket through short-lived signed links; object
names hold ids only. Clinical photos belong to the medical record, so no
separate consent gates uploads; whether images may be published comes from
the signed consent forms (`GET /api/patients/:id/image-consent`). Every view,
upload and delete is audited as `photo`.

Run the tests with `npx nx test @org/cabinet-api-photos`.
