# Pulse Rent

Is this Chicago building safe to rent? Part of the [Pulse suite](https://firelordray.github.io/pulse/), next to
[Pulse](https://firelordray.github.io/city-scorecard/) (neighborhoods) and [Pulse Schools](https://firelordray.github.io/pulse-schools/).

- **Building report** (home): type an address and see the building's grade (A to F), open and past code violations,
  violations by year, 311 building complaints, the Building Code Scofflaw list and city-supported affordable housing.
  Before anyone types, the home page shows the city at a glance: a map of every neighborhood's grade, city-wide totals
  and the buildings with the most open violations, each one tap away from its report.
- **Neighborhoods** (`#neighborhoods`): all 77 community areas graded A to F on open code violations from the last
  two years per 1,000 residents, with a sortable table.
- **Neighborhood page** (`#area/<id>`): one area's numbers, its buildings with the most open violations, its scofflaw
  buildings, and a link to the same neighborhood on Pulse.
- **Scofflaw list** (`#scofflaw`): every building on the list, searchable by address or neighborhood.

Building reports are live from the City of Chicago Data Portal; the address is geocoded with OpenStreetMap and never
stored or put in the link. The city-wide views read `public/city.json`, saved by `npm run snapshot`.

| What | Dataset |
|---|---|
| Code violations | Building Violations `22u3-xenr` (grouped by `property_group`, so all addresses of a building count; placed in neighborhoods with the portal's Community Areas region, `vrxf-vc4k`) |
| 311 complaints | 311 Service Requests `v6vf-nfxy` |
| Scofflaw list | Building Code Scofflaw List `crg5-4zyp` |
| Affordable housing | Affordable Rental Housing Developments `s6ha-ppgi` |
| Neighborhoods, population | Community Areas `igwz-8jzy`, American Community Survey `t68z-cikk` |

```
npm install
npm run dev
npm test
npm run snapshot   # refresh the city-wide numbers
```
