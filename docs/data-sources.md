# Data Sources

All sources were checked live on 14 Nov 2026, those of the 3D city on 25 Dec 2026. Only one needs a key: the free NASA Earthdata Login token used by the offline pipeline. The web app itself needs no keys.

| Source | URL | What we use it for | Access/key needed |
|--------|-----|--------------------|-------------------|
| NISAR L2 GUNW (geocoded unwrapped interferogram) | https://nisar-docs.asf.alaska.edu/gunw/ | Venezuela earthquakes: line-of-sight ground motion (cm), coherence | Earthdata Login token (offline pipeline only) |
| NISAR L2 GCOV (geocoded backscatter, HH/HV) | https://nisar-docs.asf.alaska.edu/gcov/ | Mozambique floods (dB change, water masks); Krasheninnikov time series | Earthdata Login token (offline pipeline only) |
| NISAR browse images (official PNG quicklooks) | https://nisar.asf.earthdatacloud.nasa.gov/BROWSE/ | Before/after imagery for the events measured with NISAR, no login | None |
| ASF SearchAPI | https://api.daac.asf.alaska.edu/services/search/param | Finding granules; live "what NISAR data exists here?" coverage probe in the app | None |
| NISAR data availability (BETA / PROVISIONAL / VALIDATED tiers) | https://nisar-docs.asf.alaska.edu/availability-overview/ | Data-tier badges and gap explanations | None |
| USGS earthquake catalog | https://earthquake.usgs.gov/fdsnws/event/1/ | Context markers (M6.3+, past 12 months) | None |
| NASA EONET v3 | https://eonet.gsfc.nasa.gov/docs/v3 | Context markers (volcanoes, floods, landslides, wildfires) | None |
| EOX Sentinel-2 cloudless 2024 | https://s2maps.eu | Photoreal globe imagery (CC BY-NC-SA 4.0, non-commercial) | None |
| Landsat WELD global mosaics (NASA GIBS) | https://gibs.earthdata.nasa.gov | Globe pictures for the years 1984 to 2001, from the nearest of three sets (1984-86, 1989-91, 1999-2001) | None |
| MODIS Terra 8-day surface reflectance (NASA GIBS) | https://gibs.earthdata.nasa.gov | Globe pictures for the years 2002 to 2017: the middle value of three summer dates, which removes most clouds | None |
| Open-Meteo | https://open-meteo.com | Weather tool, wind and ground heights (daily limit per network) | None |
| MET Norway Locationforecast | https://api.met.no | Weather tool, only when Open-Meteo does not answer (CC BY 4.0) | None |
| IMERG half-hour precipitation, NASA GPM (NASA GIBS) | https://gibs.earthdata.nasa.gov | Weather map: rain and snow, a few hours behind | None |
| NASA POWER climatology | https://power.larc.nasa.gov | Climate chart: monthly means 2001–2025 of one clicked place | None |
| Plate boundaries, Peter Bird (2003) via fraxen/tectonicplates, ODC-By | https://github.com/fraxen/tectonicplates | Geography class: plate lines (`web/public/data/plates.json`) | None |
| Natural Earth (public domain) and mledoze/countries (ODbL) | https://www.naturalearthdata.com, https://github.com/mledoze/countries | Countries, true size, mountains and rivers (`web/scripts/build-geo-data.py`) | None |
| Köppen-Geiger map, Kottek et al. (2006) | https://koeppen-geiger.vu-wien.ac.at | Climate zones | None |
| GPWv4 population density 2020 (NASA SEDAC, via NASA GIBS) | https://gibs.earthdata.nasa.gov | Population map | None |
| Esri World Imagery | https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer | Close-up photo imagery; roof colours and tree positions in the 3D city | None |
| AWS Terrain Tiles (Terrarium) | https://registry.opendata.aws/terrain-tiles/ | 3D terrain; ground height under the 3D city | None |
| OpenFreeMap / OpenStreetMap | https://openfreemap.org | Borders and place labels; streets, railways and water in the 3D city | None |
| Overture Maps, buildings theme (OpenStreetMap, Microsoft, Google) | https://docs.overturemaps.org/guides/buildings/ | 3D city of Türkiye: building outlines, names, and heights, floors and roof shapes where mapped (ODbL 1.0) | None |
| Photon geocoder (komoot) | https://photon.komoot.io | Place search | None |

## 3D city of Türkiye
Nothing is stored or hosted by us. The browser reads the tiles around the viewer straight from the sources above, and builds the 3D model itself. The newest Overture release is looked up on each visit, because old ones are deleted after about two months.

| Shown | Where it comes from |
|-------|---------------------|
| Building outlines | Mapped. In a sample of 12 places (61,714 buildings, 25 Dec 2026) 87% came from OpenStreetMap and 13% from Microsoft's outlines detected in aerial photos |
| Building heights | Mapped height, else mapped number of floors x 3.1 m, else **estimated** from nearby buildings and footprint. Tested on 3,900 known heights in 19 Turkish towns: mean error 3 to 6 m in most, about 10 m where little is mapped. The card of a clicked building says which of the three it is |
| Streets, railways, water | Mapped centre lines; the widths are typical values for the kind of road, narrowed where houses stand closer |
| Roof colours | The aerial photo, where one sharp enough exists |
| Windows, balconies, rooftop objects, trees | **Drawn**, not surveyed. Trees are placed where the aerial photo is green |

Buildings that overlap a road or each other in the source data are cut back, so an outline can differ from the mapped one by some metres.

## References used to validate our results
- NASA Earth Observatory, Venezuela earthquakes: https://science.nasa.gov/earth/earth-observatory/where-venezuelas-earthquakes-shifted-the-ground/
- UCSD/JPL line-of-sight displacement grids: https://topex.ucsd.edu/VNZ_7.5/index.html
- NASA SVS 5661, Mozambique floods: https://svs.gsfc.nasa.gov/5661
- NASA SVS 5675, Krasheninnikov time-lapse: https://svs.gsfc.nasa.gov/5675

## Credit line
NISAR L-band data: NASA/JPL-Caltech & ISRO, distributed by ASF DAAC (EOSDIS open data policy).

3D city: Overture Maps Foundation, (c) OpenStreetMap contributors, Microsoft, Google (ODbL 1.0).

| World Settlement Footprint Evolution (DLR, https://geoservice.dlr.de/web/datasets/wsf_evo) | Which year each spot in Türkiye was first built up, 1985–2015, so the 3D city follows the timeline | CC BY 4.0 |
