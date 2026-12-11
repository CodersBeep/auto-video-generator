# Map data

Outlines and places for region maps (tools/stickman/maps.py, drawn by tools/animator/src/documentary/RegionMap.tsx),
cut from [Natural Earth](https://www.naturalearthdata.com/) 1:10m, version 5.1.2. Natural Earth is in the public
domain: no permission or attribution is needed. Rebuild with `python3 tools/stickman/build_assets.py maps`; the
downloads are checked against the sha256 pinned in build_assets.py.

| File | Source | What it keeps |
|---|---|---|
| countries-10m.json | ne_10m_admin_0_countries | 248 countries: name, ISO code, other names, label point, outer rings simplified to 0.01° |
| states-10m.json | ne_10m_admin_1_states_provinces | 4,430 states and provinces with their country |
| places-10m.json | ne_10m_populated_places_simple | 7,342 cities and towns: names, country, region, position, population |
| lines-10m.json | ne_10m_admin_0_boundary_lines_land | the 76 lines that are not plain international borders: lines of control, disputed and indefinite borders |

Borders are Natural Earth's de facto lines, and disputed areas follow its default point of view, not any one
country's official map.
