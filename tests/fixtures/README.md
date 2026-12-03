# Fixtures

`site-page.v1.json`, `site-page.v1.de.json`, `site-page.off.json` and
`site-page.moved.json` are byte-for-byte copies of the platform's assistant
page contract fixtures (`docs/contracts/fixtures/` in the platform repository,
sgiant-platform#725), taken at platform commit **508c5cc9** ("a page says its
working hours", 3.7.0; first taken at ef411b29, step 7.0). The hotel in them is invented.

Do not edit them here. When the platform changes them, copy them again and
update the commit above; `the-page-draws-the-contract.test.ts` holds what the
widget draws from each, and that `examples/page-fixtures/` carries the same
bytes.
