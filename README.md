# Stroom

Rijden door België in een elektrische auto, op de echte kaart. Met autopiloot, navigatie met stem, verkeer, trajectcontroles, flitspalen, tankstations en automatisch parkeren.

## Spelen

De website staat in de map `docs`. Zet GitHub Pages aan via Settings, Pages, "Deploy from a branch", tak `main`, map `/docs`. Op iPad: open de link in Safari en kies "Zet op beginscherm".

| Toets | Wat |
|---|---|
| Pijltjes of WASD | rijden en sturen |
| E | autopiloot |
| C | camera |
| K | parkeren |
| R | iets melden |
| V | indeling van het scherm |
| M | realistisch of schermmodus |
| H | claxon |

## Zelf bouwen

```bash
npm install
```

```bash
npm run build
```

## Gegevens

Kaart, limieten, rijstroken, borden, flitspalen, trajectcontroles, parkings en tankstations komen van [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Ze zijn niet volledig en alleen bedoeld voor dit spel, niet om echt mee te rijden. Hoogtes: Terrain Tiles op AWS (onder meer SRTM en EU-DEM). Kaarttegels: OpenFreeMap. Routes: OSRM. Zoeken: Photon en Nominatim. Weer: Open-Meteo.
