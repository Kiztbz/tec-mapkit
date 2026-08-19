/**
 * GENERATED FILE — do not edit. Run `node scripts/gen-overlays.mjs` instead.
 * Source of truth: data/trails.json.
 *
 * Trek routes as a FeatureCollection of LineStrings. `distanceMeters` is
 * measured from the geometry at build time, so it can never disagree with the
 * line it describes.
 */
export const CAMPUS_TRAILS = {
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "id": "bidholi-ridge-loop",
        "name": "The Warden’s Round",
        "difficulty": "easy",
        "color": "#8FBF6A",
        "description": "The circuit the ridge warden walked twice a day for forty years. Wide, gentle, and never once shown on a printed map of the estate.",
        "distanceMeters": 1487
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [
            77.96795,
            30.41585
          ],
          [
            77.96702,
            30.41693
          ],
          [
            77.96648,
            30.41822
          ],
          [
            77.96712,
            30.41948
          ],
          [
            77.96884,
            30.4201
          ],
          [
            77.97062,
            30.41971
          ],
          [
            77.97158,
            30.41846
          ],
          [
            77.97121,
            30.41702
          ],
          [
            77.96968,
            30.41612
          ],
          [
            77.96795,
            30.41585
          ]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": {
        "id": "doon-scholar-ascent",
        "name": "The Scholar’s Climb",
        "difficulty": "moderate",
        "color": "#E8C979",
        "description": "Cut by students who wanted the library open later than it was. Steady all the way up, loose underfoot after rain — boots, not trainers.",
        "distanceMeters": 1841
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [
            77.96912,
            30.41042
          ],
          [
            77.97016,
            30.4121
          ],
          [
            77.97088,
            30.41398
          ],
          [
            77.97204,
            30.41577
          ],
          [
            77.97318,
            30.41802
          ],
          [
            77.97402,
            30.42055
          ],
          [
            77.97488,
            30.42341
          ],
          [
            77.97531,
            30.42596
          ]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": {
        "id": "shikhar-falls-track",
        "name": "The Long Silence",
        "difficulty": "hard",
        "color": "#C77DC4",
        "description": "Unmarked past the third stream crossing and genuinely exposed on the final ridge. Named for what the last stretch does to conversation. Go in company, start early.",
        "distanceMeters": 2426
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [
            77.97531,
            30.42596
          ],
          [
            77.9774,
            30.42812
          ],
          [
            77.97996,
            30.43015
          ],
          [
            77.98204,
            30.43288
          ],
          [
            77.98351,
            30.43602
          ],
          [
            77.98588,
            30.43871
          ],
          [
            77.98842,
            30.44096
          ],
          [
            77.99087,
            30.44285
          ]
        ]
      }
    }
  ]
};
