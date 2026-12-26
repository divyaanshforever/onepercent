# Attribution and reference material

The repository's copyright notice covers the original OnePercent work. Each dependency retains its own terms. See [package-lock.json](../package-lock.json) for pinned versions and package license metadata.

- [CDC extended BMI data](https://www.cdc.gov/growthcharts/extended-bmi-data-files.htm) supplies the sex, age, L, M, S, sigma and 95th percentile columns in [lib/cdc.json](../lib/cdc.json). The app converts the CSV rows to numeric arrays. No CDC endorsement is implied.
- [Health Canada energy equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) and [nutrient reference tables](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html) inform the calculator. The [pilot guide](../PHASE-3.5.md) distinguishes source data from provisional product settings.
- The interface uses [Lucide icons](https://lucide.dev/license), [Inter](https://github.com/rsms/inter) and [Manrope](https://github.com/sharanda/manrope). Screenshots show fictional journal entries.
- The install script copies the [PDF.js](https://github.com/mozilla/pdf.js) worker from its installed package. The generated copy is excluded from Git.
