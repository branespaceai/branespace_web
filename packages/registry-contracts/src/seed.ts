import type { CategorySummary, PluginDetail, PublisherSummary } from './types';

export const SEED_PUBLISHERS = [
  {
    "id": "ai.branespace",
    "slug": "branespace",
    "displayName": "branespace",
    "description": "The official open-source branespace project and standard plugin publisher.",
    "verification": "official",
    "websiteUrl": "https://branespace.ai",
    "sourceProfileUrl": "https://github.com/ivansivak"
  },
  {
    "id": "example-labs",
    "slug": "example-labs",
    "displayName": "Example Labs",
    "description": "A verified demonstration publisher used by the registry prototype.",
    "verification": "verified",
    "websiteUrl": "https://example.com",
    "sourceProfileUrl": "https://github.com/example"
  },
  {
    "id": "community-labs",
    "slug": "community-labs",
    "displayName": "Community Labs",
    "description": "Community-maintained open-source integrations for branespace.",
    "verification": "community",
    "websiteUrl": "https://example.org"
  },
  {
    "id": "home-lab-collective",
    "slug": "home-lab-collective",
    "displayName": "Home Lab Collective",
    "description": "Experimental local-first device and robotics extensions.",
    "verification": "community",
    "websiteUrl": "https://example.net"
  }
] as const satisfies readonly PublisherSummary[];

export const SEED_PLUGINS = [
  {
    "id": "ai.branespace.standard.spatial",
    "slug": "spatial-workspace",
    "displayName": "Spatial Workspace",
    "summary": "The standard WebGPU semantic workspace, satellite field, reader, helix and sphere projections.",
    "publisher": {
      "id": "ai.branespace",
      "slug": "branespace",
      "displayName": "branespace",
      "description": "The official open-source branespace project and standard plugin publisher.",
      "verification": "official",
      "websiteUrl": "https://branespace.ai",
      "sourceProfileUrl": "https://github.com/ivansivak"
    },
    "currentVersion": "0.1.0",
    "releaseChannel": "stable",
    "trustMode": "trusted-native",
    "verification": "official",
    "categories": [
      "UI & Visualization",
      "Productivity"
    ],
    "tags": [
      "webgpu",
      "spatial",
      "semantic",
      "css3d"
    ],
    "iconUrl": "/icons/spatial.svg",
    "licenseSpdx": "Apache-2.0",
    "sourceRepositoryUrl": "https://github.com/ivansivak/branespace",
    "documentationUrl": "/docs/spatial-workspace",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-05T00:00:00.000Z",
    "featured": true,
    "official": true,
    "description": "The standard spatial host for branespace. It combines an accessible document-quality reader with a WebGPU semantic satellite field, declarative artifact HUDs and reversible helix or sphere projections. The plugin intentionally owns the scene, renderer, camera, LOD rules and spatial interaction contracts so domain plugins never need direct access to Three.js internals.",
    "screenshots": [
      "/screenshots/spatial-overview.svg",
      "/screenshots/spatial-helix.svg"
    ],
    "contributions": [
      {
        "kind": "host",
        "count": 1,
        "label": "Spatial view host"
      },
      {
        "kind": "presentation-context",
        "count": 4,
        "label": "Artifact presentation contexts"
      },
      {
        "kind": "command",
        "count": 3,
        "label": "Spatial mode commands"
      }
    ],
    "permissions": [
      {
        "id": "frontend.trusted-native",
        "title": "Trusted native frontend",
        "description": "Runs standard branespace rendering code in the Shell realm.",
        "risk": "high"
      },
      {
        "id": "gpu.webgpu",
        "title": "WebGPU rendering",
        "description": "Uses the local browser GPU for spatial rendering.",
        "risk": "medium"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.1.0",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Initial public prototype release.",
        "artifactSha256": "1560ddba13b9c1700d5a5226f310ed0b3010e8ec5b7b36289f2321cfab108ab2",
        "artifactSizeBytes": 829,
        "manifestSha256": "d7c477f0900a7dd0ec7e2642b2f313c18799fd721094a691e37e1de7d21e6727",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "ai.branespace.core.agentic-engine",
    "slug": "agentic-workspace",
    "displayName": "Agentic Workspace",
    "summary": "A Codex-like agentic conversation workspace with model routing, tools, runs and semantic artifacts.",
    "publisher": {
      "id": "ai.branespace",
      "slug": "branespace",
      "displayName": "branespace",
      "description": "The official open-source branespace project and standard plugin publisher.",
      "verification": "official",
      "websiteUrl": "https://branespace.ai",
      "sourceProfileUrl": "https://github.com/ivansivak"
    },
    "currentVersion": "0.1.0",
    "releaseChannel": "stable",
    "trustMode": "trusted-native",
    "verification": "official",
    "categories": [
      "Agentic Engines",
      "Development",
      "Productivity"
    ],
    "tags": [
      "agents",
      "conversation",
      "tools",
      "shell"
    ],
    "iconUrl": "/icons/agentic.svg",
    "licenseSpdx": "Apache-2.0",
    "sourceRepositoryUrl": "https://github.com/ivansivak/branespace",
    "documentationUrl": "/docs/agentic-workspace",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-05T00:00:00.000Z",
    "featured": true,
    "official": true,
    "description": "The reference agentic workspace for branespace. It owns conversational state, runs, branches, tool requests, the composer and model selection while consuming generic model, computer, memory and semantic capabilities through kernel bindings. Its frontend is hosted by the standard spatial plugin without the agentic engine owning the renderer.",
    "screenshots": [
      "/screenshots/agentic-reader.svg",
      "/screenshots/agentic-spatial.svg"
    ],
    "contributions": [
      {
        "kind": "view",
        "count": 1,
        "label": "Agentic workspace view"
      },
      {
        "kind": "extension-outlet",
        "count": 4,
        "label": "Public extension outlets"
      },
      {
        "kind": "capability",
        "count": 5,
        "label": "Agentic execution capabilities"
      }
    ],
    "permissions": [
      {
        "id": "computer.invoke",
        "title": "Computer tools",
        "description": "May invoke user-approved local computer capabilities.",
        "risk": "high"
      },
      {
        "id": "model.infer",
        "title": "Model inference",
        "description": "Routes prompts to a selected configured model provider.",
        "risk": "medium"
      },
      {
        "id": "brane.read-write",
        "title": "Conversation branes",
        "description": "Reads and writes conversation, run and artifact branes.",
        "risk": "medium"
      }
    ],
    "dependencies": [
      {
        "pluginId": "ai.branespace.standard.spatial",
        "versionRange": "^0.1.0",
        "optional": false
      }
    ],
    "versions": [
      {
        "version": "0.1.0",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Initial public prototype release.",
        "artifactSha256": "84ca3626dc7ec02d514c12dee1f642e59c7e0bd5524f7d36897b9601bde193bd",
        "artifactSizeBytes": 832,
        "manifestSha256": "1e1b00d147b44e67a589c92bbfe7570d98d11c34b0e13c96eab6cf6f39b405d4",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "ai.branespace.standard.memory",
    "slug": "standard-memory",
    "displayName": "Standard Memory",
    "summary": "A replaceable local-first memory engine and semantic retrieval profile for branespace.",
    "publisher": {
      "id": "ai.branespace",
      "slug": "branespace",
      "displayName": "branespace",
      "description": "The official open-source branespace project and standard plugin publisher.",
      "verification": "official",
      "websiteUrl": "https://branespace.ai",
      "sourceProfileUrl": "https://github.com/ivansivak"
    },
    "currentVersion": "0.1.0",
    "releaseChannel": "stable",
    "trustMode": "trusted-native",
    "verification": "official",
    "categories": [
      "Memory",
      "Data & Databases"
    ],
    "tags": [
      "memory",
      "semantic-index",
      "local-first"
    ],
    "iconUrl": "/icons/memory.svg",
    "licenseSpdx": "Apache-2.0",
    "sourceRepositoryUrl": "https://github.com/ivansivak/branespace",
    "documentationUrl": "/docs/memory",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-05T00:00:00.000Z",
    "featured": true,
    "official": true,
    "description": "A conservative first memory implementation built as a replaceable plugin. It demonstrates semantic projectors, versioned representations, retrieval policies and local persistence while keeping the kernel agnostic to memory theory.",
    "screenshots": [
      "/screenshots/memory.svg"
    ],
    "contributions": [
      {
        "kind": "capability",
        "count": 4,
        "label": "Memory capabilities"
      },
      {
        "kind": "semantic-projector",
        "count": 2,
        "label": "Semantic projectors"
      },
      {
        "kind": "view",
        "count": 1,
        "label": "Memory inspection view"
      }
    ],
    "permissions": [
      {
        "id": "brane.read",
        "title": "Read branes",
        "description": "Reads permitted branes to derive memory records.",
        "risk": "medium"
      },
      {
        "id": "semantic.index",
        "title": "Semantic index",
        "description": "Creates and queries derived semantic representations.",
        "risk": "medium"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.1.0",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Initial public prototype release.",
        "artifactSha256": "1f46fd13636eccf06593fb0e00e1479dc4a0de44cc2afed46f2ae4d0def4306c",
        "artifactSizeBytes": 808,
        "manifestSha256": "83e561800fc647eca78b6f2b2361527a0f38aa07ff26219222d8f08d97083d68",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "ai.branespace.provider.openai",
    "slug": "openai-provider",
    "displayName": "OpenAI Model Provider",
    "summary": "Model inference and embedding provider bindings for configured OpenAI projects.",
    "publisher": {
      "id": "ai.branespace",
      "slug": "branespace",
      "displayName": "branespace",
      "description": "The official open-source branespace project and standard plugin publisher.",
      "verification": "official",
      "websiteUrl": "https://branespace.ai",
      "sourceProfileUrl": "https://github.com/ivansivak"
    },
    "currentVersion": "0.1.0",
    "releaseChannel": "stable",
    "trustMode": "backend-only",
    "verification": "official",
    "categories": [
      "AI & Models"
    ],
    "tags": [
      "openai",
      "inference",
      "embeddings"
    ],
    "iconUrl": "/icons/openai.svg",
    "licenseSpdx": "Apache-2.0",
    "sourceRepositoryUrl": "https://github.com/ivansivak/branespace",
    "documentationUrl": "/docs/model-providers",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-05T00:00:00.000Z",
    "featured": false,
    "official": true,
    "description": "A backend-only provider that contributes configured model descriptors and implements model inference and embedding contracts. User-visible agentic workspaces consume the shared model catalog instead of importing this provider directly.",
    "screenshots": [
      "/screenshots/provider.svg"
    ],
    "contributions": [
      {
        "kind": "capability",
        "count": 2,
        "label": "Inference and embedding capabilities"
      },
      {
        "kind": "model-provider",
        "count": 1,
        "label": "Dynamic model catalog provider"
      }
    ],
    "permissions": [
      {
        "id": "network.openai.com",
        "title": "OpenAI network access",
        "description": "Connects to configured OpenAI API endpoints.",
        "risk": "medium"
      },
      {
        "id": "secrets.openai",
        "title": "Provider secret",
        "description": "Reads a user-managed OpenAI credential through the kernel secret store.",
        "risk": "high"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.1.0",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Initial public prototype release.",
        "artifactSha256": "fe02ec09fabccd3f2cc2dbb80dd49a1046f73c43083c11d2407d545be74b2d92",
        "artifactSizeBytes": 812,
        "manifestSha256": "2963a704dc2f511e1ec65c865feebcd6bb70bb066b9a633d7f1fbd0242e125d3",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "ai.branespace.provider.ollama",
    "slug": "ollama-provider",
    "displayName": "Ollama Local Models",
    "summary": "Discover and invoke locally running Ollama chat and embedding models.",
    "publisher": {
      "id": "ai.branespace",
      "slug": "branespace",
      "displayName": "branespace",
      "description": "The official open-source branespace project and standard plugin publisher.",
      "verification": "official",
      "websiteUrl": "https://branespace.ai",
      "sourceProfileUrl": "https://github.com/ivansivak"
    },
    "currentVersion": "0.1.0",
    "releaseChannel": "stable",
    "trustMode": "backend-only",
    "verification": "official",
    "categories": [
      "AI & Models"
    ],
    "tags": [
      "ollama",
      "local-models",
      "offline"
    ],
    "iconUrl": "/icons/ollama.svg",
    "licenseSpdx": "Apache-2.0",
    "sourceRepositoryUrl": "https://github.com/ivansivak/branespace",
    "documentationUrl": "/docs/model-providers",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-05T00:00:00.000Z",
    "featured": false,
    "official": true,
    "description": "A local-first provider that discovers models from a configured Ollama service and contributes them to the shared model catalog. It implements model inference and embedding contracts without owning any chat interface.",
    "screenshots": [
      "/screenshots/provider-local.svg"
    ],
    "contributions": [
      {
        "kind": "capability",
        "count": 2,
        "label": "Inference and embedding capabilities"
      },
      {
        "kind": "model-provider",
        "count": 1,
        "label": "Local model catalog provider"
      }
    ],
    "permissions": [
      {
        "id": "network.local-ollama",
        "title": "Local Ollama access",
        "description": "Connects to a user-configured local or LAN Ollama endpoint.",
        "risk": "low"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.1.0",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Initial public prototype release.",
        "artifactSha256": "78e404fade76a292bb6b79bfbf94a93b3605da6a19e274e1312a6527020ca47d",
        "artifactSizeBytes": 803,
        "manifestSha256": "1b0ad43007c14d984c8ba192f5e88885cfe6710c7268880e0766bf2025f85f38",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "com.example.simple-crm",
    "slug": "simple-crm",
    "displayName": "Simple CRM",
    "summary": "A semantic CRM demonstrating complete views, sandboxed apps, commands and satellite presentations.",
    "publisher": {
      "id": "example-labs",
      "slug": "example-labs",
      "displayName": "Example Labs",
      "description": "A verified demonstration publisher used by the registry prototype.",
      "verification": "verified",
      "websiteUrl": "https://example.com",
      "sourceProfileUrl": "https://github.com/example"
    },
    "currentVersion": "0.3.1",
    "releaseChannel": "stable",
    "trustMode": "trusted-native",
    "verification": "verified",
    "categories": [
      "CRM & ERP",
      "Productivity"
    ],
    "tags": [
      "crm",
      "pipeline",
      "contacts",
      "semantic"
    ],
    "iconUrl": "/icons/crm.svg",
    "licenseSpdx": "MIT",
    "sourceRepositoryUrl": "https://github.com/example/simple-crm",
    "documentationUrl": "/docs/plugin-example-crm",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-04T12:00:00.000Z",
    "featured": true,
    "official": false,
    "description": "A deliberately compact CRM that demonstrates the complete plugin model. It contributes a native pipeline, a sandboxed full application, commands, semantic projectors, agentic composer actions and declarative satellite presentations for contacts and opportunities.",
    "screenshots": [
      "/screenshots/crm-pipeline.svg",
      "/screenshots/crm-satellite.svg"
    ],
    "contributions": [
      {
        "kind": "view",
        "count": 2,
        "label": "Native and sandboxed CRM views"
      },
      {
        "kind": "presentation",
        "count": 6,
        "label": "Contact and opportunity presentations"
      },
      {
        "kind": "extension",
        "count": 2,
        "label": "Agentic view extensions"
      },
      {
        "kind": "command",
        "count": 5,
        "label": "CRM commands"
      }
    ],
    "permissions": [
      {
        "id": "crm.data.read-write",
        "title": "CRM records",
        "description": "Reads and updates CRM branes created by this plugin.",
        "risk": "medium"
      },
      {
        "id": "frontend.trusted-native",
        "title": "Trusted native frontend",
        "description": "Mounts a native pipeline view and lightweight extensions in the Shell.",
        "risk": "high"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.3.1",
        "channel": "stable",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Adds opportunity satellite presentations and a mediated sandbox application.",
        "artifactSha256": "8f0f37e0905df85bf3c9b0fff138f465551c93a01adf7b36d629722c3a660831",
        "artifactSizeBytes": 825,
        "manifestSha256": "3efb609019d38e7c9b086201d10553c52091a6e9a5b393a6afd803c780dc436a",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "io.community.github-context",
    "slug": "github-context",
    "displayName": "GitHub Context",
    "summary": "Bring repositories, issues and pull requests into agentic and spatial views.",
    "publisher": {
      "id": "community-labs",
      "slug": "community-labs",
      "displayName": "Community Labs",
      "description": "Community-maintained open-source integrations for branespace.",
      "verification": "community",
      "websiteUrl": "https://example.org"
    },
    "currentVersion": "0.2.0",
    "releaseChannel": "beta",
    "trustMode": "sandbox-only",
    "verification": "community",
    "categories": [
      "Development",
      "Integrations"
    ],
    "tags": [
      "github",
      "repositories",
      "issues",
      "pull-requests"
    ],
    "iconUrl": "/icons/github.svg",
    "licenseSpdx": "MIT",
    "sourceRepositoryUrl": "https://github.com/example/github-context",
    "documentationUrl": "/docs/community-plugins",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-08-01T08:30:00.000Z",
    "featured": false,
    "official": false,
    "description": "A sandbox-oriented integration that maps repositories, issues and pull requests into branes and exposes commands to agentic workspaces. It is included to demonstrate community-plugin metadata and a non-official trust path.",
    "screenshots": [
      "/screenshots/github-context.svg"
    ],
    "contributions": [
      {
        "kind": "brane-type",
        "count": 4,
        "label": "GitHub brane types"
      },
      {
        "kind": "view",
        "count": 1,
        "label": "Repository browser"
      },
      {
        "kind": "presentation",
        "count": 4,
        "label": "Spatial artifact presentations"
      }
    ],
    "permissions": [
      {
        "id": "network.github.com",
        "title": "GitHub network access",
        "description": "Connects to GitHub APIs after user authorization.",
        "risk": "medium"
      },
      {
        "id": "oauth.github",
        "title": "GitHub authorization",
        "description": "Requests an OAuth grant selected by the user.",
        "risk": "high"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.2.0",
        "channel": "beta",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Beta release with repository and pull-request branes.",
        "artifactSha256": "771c27529a376af220ba4a7581af4b3837e8b42f29ffe57df7ff1916541529fc",
        "artifactSizeBytes": 810,
        "manifestSha256": "42a6d08cf0811852462c1e436414d8e96c659de94f589914e31c00e5cef56a57",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  },
  {
    "id": "org.home.robot-bridge",
    "slug": "robot-bridge",
    "displayName": "Robot Bridge",
    "summary": "Experimental ROS and device branes for local robotics and embodied-agent workflows.",
    "publisher": {
      "id": "home-lab-collective",
      "slug": "home-lab-collective",
      "displayName": "Home Lab Collective",
      "description": "Experimental local-first device and robotics extensions.",
      "verification": "community",
      "websiteUrl": "https://example.net"
    },
    "currentVersion": "0.1.0-alpha.3",
    "releaseChannel": "alpha",
    "trustMode": "sandbox-only",
    "verification": "community",
    "categories": [
      "Robotics & Devices",
      "Integrations"
    ],
    "tags": [
      "ros",
      "robotics",
      "devices",
      "experimental"
    ],
    "iconUrl": "/icons/robot.svg",
    "licenseSpdx": "MPL-2.0",
    "sourceRepositoryUrl": "https://github.com/example/robot-bridge",
    "documentationUrl": "/docs/community-plugins",
    "compatibility": {
      "kernel": ">=0.1.0 <0.3.0",
      "frontendSdk": "^1.0.0",
      "backendSdk": "^1.0.0",
      "platforms": [
        "macOS",
        "Linux",
        "Windows"
      ]
    },
    "updatedAt": "2026-07-25T17:20:00.000Z",
    "featured": false,
    "official": false,
    "description": "An experimental bridge for local robots and devices. It models devices, sensors and tasks as branes while keeping direct hardware control behind explicit capabilities and user-approved bindings.",
    "screenshots": [
      "/screenshots/robot-bridge.svg"
    ],
    "contributions": [
      {
        "kind": "brane-type",
        "count": 5,
        "label": "Device and telemetry branes"
      },
      {
        "kind": "capability",
        "count": 4,
        "label": "Robot and sensor capabilities"
      },
      {
        "kind": "view",
        "count": 1,
        "label": "Device dashboard"
      }
    ],
    "permissions": [
      {
        "id": "network.local-ros",
        "title": "Local ROS network",
        "description": "Connects to an explicitly configured local ROS bridge.",
        "risk": "high"
      },
      {
        "id": "device.control",
        "title": "Device control",
        "description": "May issue user-approved commands to connected devices.",
        "risk": "high"
      }
    ],
    "dependencies": [],
    "versions": [
      {
        "version": "0.1.0-alpha.3",
        "channel": "alpha",
        "publishedAt": "2026-08-05T00:00:00.000Z",
        "changelog": "Experimental alpha fixture; not recommended for real hardware.",
        "artifactSha256": "654d88412ed9feef66560e69028ddee65f6390e48c60e0b86ca89adf6d48684d",
        "artifactSizeBytes": 831,
        "manifestSha256": "5142741761c9a5d91da7c9b444e6a5fa0c243c7af73f0833847dca197e9210fb",
        "signatureStatus": "prototype-unsigned",
        "compatibility": {
          "kernel": ">=0.1.0 <0.3.0",
          "frontendSdk": "^1.0.0",
          "backendSdk": "^1.0.0",
          "platforms": [
            "macOS",
            "Linux",
            "Windows"
          ]
        },
        "status": "published"
      }
    ]
  }
] as const satisfies readonly PluginDetail[];

export const SEED_CATEGORIES = [
  {
    "id": "ai-and-models",
    "name": "AI & Models",
    "description": "Inference, embedding and model-provider integrations.",
    "pluginCount": 2
  },
  {
    "id": "agentic-engines",
    "name": "Agentic Engines",
    "description": "Agent orchestration, runs, tools and autonomous workflows.",
    "pluginCount": 1
  },
  {
    "id": "memory",
    "name": "Memory",
    "description": "Replaceable memory and retrieval systems.",
    "pluginCount": 1
  },
  {
    "id": "data-and-databases",
    "name": "Data & Databases",
    "description": "Storage, indexing, synchronization and data infrastructure.",
    "pluginCount": 1
  },
  {
    "id": "development",
    "name": "Development",
    "description": "Developer tools, code intelligence and repository integrations.",
    "pluginCount": 2
  },
  {
    "id": "productivity",
    "name": "Productivity",
    "description": "General-purpose work and personal productivity extensions.",
    "pluginCount": 3
  },
  {
    "id": "crm-and-erp",
    "name": "CRM & ERP",
    "description": "Business objects, workflows and operational systems.",
    "pluginCount": 1
  },
  {
    "id": "media",
    "name": "Media",
    "description": "Image, audio, video and document workflows.",
    "pluginCount": 0
  },
  {
    "id": "robotics-and-devices",
    "name": "Robotics & Devices",
    "description": "Embodied agents, sensors and device control.",
    "pluginCount": 1
  },
  {
    "id": "integrations",
    "name": "Integrations",
    "description": "Connections to external services and local systems.",
    "pluginCount": 2
  },
  {
    "id": "security",
    "name": "Security",
    "description": "Security, policy, auditing and trust extensions.",
    "pluginCount": 0
  },
  {
    "id": "ui-and-visualization",
    "name": "UI & Visualization",
    "description": "Views, renderers and spatial presentation systems.",
    "pluginCount": 1
  }
] as const satisfies readonly CategorySummary[];

export const CATALOG_REVISION = 'prototype-2026-08-05.1';
