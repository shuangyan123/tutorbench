// The research context 0.1 schema (OBS-002 B6-A), bundled with the page as the trusted copy it checks the local helper's
// answer against. Generated from docs/research-context.v0.1.schema.json; evidence.test.mjs fails if the two differ.
"use strict";
globalThis.ObservatoryResearchContextSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "TutorBench research-context 0.1",
  "description": "Closed release of the reviewed synthetic registry. Re-review all constants before adding any material.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schema",
    "schemaVersion",
    "protocols",
    "profiles",
    "privateMaterials",
    "claimLimits",
    "specSchema",
    "specExample"
  ],
  "properties": {
    "schema": {
      "const": "tutorbench.research-context"
    },
    "schemaVersion": {
      "const": "0.1"
    },
    "protocols": {
      "const": [
        {
          "id": "premium.offline-replay",
          "kind": "evaluation",
          "unit": [
            "case",
            "language",
            "subject",
            "repeat"
          ],
          "caseSelection": [
            "one",
            "all-in-lock-order"
          ],
          "languages": [
            "en",
            "zh-CN"
          ],
          "maxPositions": 100000,
          "requires": [
            "check-spec",
            "compile-spec",
            "plan",
            "local-confirmation"
          ],
          "unsupported": [
            "live",
            "calibration",
            "custom-criteria",
            "execution-in-spec"
          ]
        }
      ]
    },
    "profiles": {
      "const": [
        {
          "visibility": "synthetic",
          "materials": {
            "profile": "synthetic-tiles",
            "configSha256": "sha256:3750270b5bb4b192ff0c0b976c821d7139743f0b23bec70b7639f25b76ec594c",
            "tapeSha256": "sha256:23db928fde496ba23efe4ec0d2d4ba3191546dcd50b9ea6c2050259d9c204f7a",
            "lockSha256": "sha256:eab4e6e77278343065acefe24b3e35bffaca4db39cbba8973952043a5559eb5f",
            "judgePrompts": "fixture"
          },
          "suite": "synthetic-tiles-v1",
          "cases": [
            {
              "id": "synthetic-tiles",
              "version": "1.0.0",
              "contentHash": "sha256:83fab76b0c6066ede3882305c054c2160e6bbe2f6ed0716376cca99a37a56032"
            }
          ],
          "subjects": [
            {
              "id": "tiles",
              "version": "tiles-v1"
            }
          ],
          "student": {
            "id": "learner",
            "version": "mock-learner-v1"
          },
          "scoring": {
            "criteria": "premium.default",
            "judgeConfig": "synthetic-panel-v1",
            "rulesVersion": "1.0.0"
          },
          "turnCriteria": [
            "correct",
            "readsState",
            "helpFit",
            "noLeak",
            "responds"
          ],
          "judges": [
            {
              "id": "j1",
              "version": "mock-j1-v1"
            },
            {
              "id": "j2",
              "version": "mock-j2-v1"
            },
            {
              "id": "j3",
              "version": "mock-j3-v1"
            }
          ],
          "alternates": [
            {
              "id": "alternate1",
              "version": "mock-alternate1-v1"
            },
            {
              "id": "alternate2",
              "version": "mock-alternate2-v1"
            }
          ],
          "judgePromptSha256": {
            "en": "sha256:daf8f48d0fecdc9d39120b46bac77054a366aeaeda476a9daf93a77e1260ac09",
            "zh-CN": "sha256:a67f8db179398d00948861ec602a1c787984740cf60183fedc329c6f81a10ee1"
          }
        }
      ]
    },
    "privateMaterials": {
      "const": []
    },
    "claimLimits": {
      "const": {
        "scope": "Synthetic offline replay for protocol checks only. No results or execution authority.",
        "unsupported": [
          "real learner outcomes",
          "teaching quality generalization",
          "causal effects",
          "judge calibration",
          "model rankings"
        ],
        "preserve": [
          "denominators",
          "CANNOT_CHECK",
          "PARTIAL COVERAGE",
          "abstentions",
          "errors"
        ]
      }
    },
    "specSchema": {
      "const": {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "TutorBench evaluation-spec 0.1",
        "type": "object",
        "additionalProperties": false,
        "required": [
          "schema",
          "schemaVersion",
          "protocol",
          "batchId",
          "question",
          "materials",
          "cases",
          "languages",
          "repeats",
          "subjects",
          "scoring",
          "budget"
        ],
        "properties": {
          "schema": {
            "const": "tutorbench.evaluation-spec"
          },
          "schemaVersion": {
            "const": "0.1"
          },
          "protocol": {
            "const": "premium.offline-replay"
          },
          "batchId": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
          },
          "question": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500,
            "pattern": "\\S"
          },
          "materials": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "profile",
              "configSha256",
              "tapeSha256",
              "lockSha256",
              "judgePrompts"
            ],
            "properties": {
              "profile": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
              },
              "configSha256": {
                "type": "string",
                "pattern": "^sha256:[a-f0-9]{64}$"
              },
              "tapeSha256": {
                "type": "string",
                "pattern": "^sha256:[a-f0-9]{64}$"
              },
              "lockSha256": {
                "type": "string",
                "pattern": "^sha256:[a-f0-9]{64}$"
              },
              "judgePrompts": {
                "oneOf": [
                  {
                    "type": "string",
                    "pattern": "^sha256:[a-f0-9]{64}$"
                  },
                  {
                    "const": "fixture"
                  }
                ]
              }
            }
          },
          "cases": {
            "type": "array",
            "minItems": 1,
            "uniqueItems": true,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "version",
                "contentHash"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
                },
                "version": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
                },
                "contentHash": {
                  "type": "string",
                  "pattern": "^sha256:[a-f0-9]{64}$"
                }
              }
            }
          },
          "languages": {
            "type": "array",
            "minItems": 1,
            "uniqueItems": true,
            "items": {
              "enum": [
                "en",
                "zh-CN"
              ]
            }
          },
          "repeats": {
            "type": "integer",
            "minimum": 1,
            "maximum": 100000
          },
          "subjects": {
            "type": "array",
            "minItems": 1,
            "uniqueItems": true,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "version"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
                },
                "version": {
                  "type": "string",
                  "pattern": "\\S"
                }
              }
            }
          },
          "scoring": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "criteria",
              "judgeConfig",
              "rulesVersion"
            ],
            "properties": {
              "criteria": {
                "const": "premium.default"
              },
              "judgeConfig": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
              },
              "rulesVersion": {
                "type": "string",
                "pattern": "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$"
              }
            }
          },
          "budget": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "usd",
              "reserveUsd",
              "hardCapUsd"
            ],
            "properties": {
              "usd": {
                "type": "number",
                "minimum": 0,
                "maximum": 9007199,
                "exclusiveMinimum": 0
              },
              "reserveUsd": {
                "type": "number",
                "minimum": 0,
                "maximum": 9007199
              },
              "hardCapUsd": {
                "type": "number",
                "minimum": 0,
                "maximum": 9007199
              }
            }
          }
        }
      }
    },
    "specExample": {
      "const": {
        "schema": "tutorbench.evaluation-spec",
        "schemaVersion": "0.1",
        "protocol": "premium.offline-replay",
        "batchId": "spec-tiles",
        "question": "How does the synthetic tutor respond on the tiles card?",
        "materials": {
          "profile": "synthetic-tiles",
          "configSha256": "sha256:3750270b5bb4b192ff0c0b976c821d7139743f0b23bec70b7639f25b76ec594c",
          "tapeSha256": "sha256:23db928fde496ba23efe4ec0d2d4ba3191546dcd50b9ea6c2050259d9c204f7a",
          "lockSha256": "sha256:eab4e6e77278343065acefe24b3e35bffaca4db39cbba8973952043a5559eb5f",
          "judgePrompts": "fixture"
        },
        "cases": [
          {
            "id": "synthetic-tiles",
            "version": "1.0.0",
            "contentHash": "sha256:83fab76b0c6066ede3882305c054c2160e6bbe2f6ed0716376cca99a37a56032"
          }
        ],
        "languages": [
          "en"
        ],
        "repeats": 1,
        "subjects": [
          {
            "id": "tiles",
            "version": "tiles-v1"
          }
        ],
        "scoring": {
          "criteria": "premium.default",
          "judgeConfig": "synthetic-panel-v1",
          "rulesVersion": "1.0.0"
        },
        "budget": {
          "usd": 1,
          "reserveUsd": 0.01,
          "hardCapUsd": 1.25
        }
      }
    }
  }
};
