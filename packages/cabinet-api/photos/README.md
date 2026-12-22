# @org/cabinet-api-photos

Clinical photos in a patient's record. Images go straight from the browser
to a private Cloud Storage bucket through short-lived signed links; object
names hold ids only. Uploads need the patient's paper consent date
(`photoConsentOn`). Every view, upload and delete is audited as `photo`.

Run the tests with `npx nx test @org/cabinet-api-photos`.
