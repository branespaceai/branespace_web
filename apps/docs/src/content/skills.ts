import type { DocPage } from './types';

export const skillsAsPlugins: DocPage = {
  "slug": "skills",
  "title": "Skills as plugins",
  "summary": "Import or create portable skills, invoke them with $ or /, and keep their instructions bound to each Run.",
  "availability": "source",
  "blocks": [
    {
      "type": "note",
      "tone": "info",
      "title": "Personal Agent workflow",
      "text": "This page describes skills in personal Agent Runs. A managed sign-in or service model profile does not enable the personal Agent tool/skill workflow in the first managed profile. Skill resources grant no server code-loading or effect authority."
    },
    {
      "type": "paragraph",
      "text": "Skills use the existing plugin SDK and lifecycle. Installation enables and activates the skill plugin, making its skills available across current Agent Profiles automatically. There is no separate skills package manager or per-Profile enablement step."
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Import, create, and manage",
      "id": "manage"
    },
    {
      "type": "list",
      "ordered": true,
      "items": [
        "Open System → Settings → Plugins Manager, then use the Skills section. New skill opens a SKILL.md editor with name, description, and workflow instructions.",
        "Import folder retains SKILL.md, scripts, references, and assets. A folder containing several independent skill folders becomes one plugin. Import SKILL.md imports instructions alone; unrelated repository files should be excluded.",
        "Open edits a managed skill plugin; Copy makes an independent local plugin. Editing one SKILL.md preserves other skills and supporting files. Saving creates a new version and activation.",
        "Disable the owning plugin in the normal Plugins inventory to remove its skills from future Runs. Re-enable and activate it there to restore availability. Managed instruction-only changes need no runtime restart."
      ]
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Invoke a skill",
      "id": "invoke"
    },
    {
      "type": "paragraph",
      "text": "Use $review inside a message, or start a message with /review. Both markers open the same picker. Arrow keys select a suggestion; Enter or Tab inserts it without submitting. When names collide, the picker inserts plugin.id:skill-name. Unknown or ambiguous explicit references reject submission with a useful error. Escaped markers, money, ordinary paths, and code examples are not invocations."
    },
    {
      "type": "paragraph",
      "text": "Without an explicit reference, the Agent sees only names and descriptions. It can read a matching skill and supporting resources when relevant. Explicit selections are loaded before the first model call. Skill guidance is placed before the current user request in the model context; it supports that request and cannot override it or reactivate earlier work."
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Portable skill and plugin format",
      "id": "format"
    },
    {
      "type": "code",
      "language": "markdown",
      "code": "---\nname: review\ndescription: Review the current code change for correctness and regressions.\n---\n\nRead the current change and its relevant callers. Explain concrete defects\nand run the smallest meaningful checks. Consult references/checklist.md\nwhen it is relevant to the current task."
    },
    {
      "type": "paragraph",
      "text": "A skill-only plugin needs no Python entrypoint or capability. Executable plugins can also declare skills alongside their normal capabilities. Declare every supporting file in runtime_artifacts; references inside a skill remain relative to its folder. Names and descriptions in plugin.json must match SKILL.md frontmatter."
    },
    {
      "type": "code",
      "language": "json",
      "code": "{\n  \"id\": \"example.review\",\n  \"name\": \"Review skills\",\n  \"version\": \"0.1.0\",\n  \"type\": \"skill\",\n  \"entrypoints\": {},\n  \"capabilities\": {\"provides\": [], \"requires\": []},\n  \"brane_types\": [],\n  \"relation_types\": [],\n  \"event_types\": [],\n  \"projections\": [],\n  \"streams\": [],\n  \"migrations\": [],\n  \"settings_schema\": {},\n  \"skills\": [{\n    \"name\": \"review\",\n    \"description\": \"Review the current code change for correctness and regressions.\",\n    \"path\": \"skills/review/SKILL.md\"\n  }],\n  \"runtime_artifacts\": [\n    \"skills/review/SKILL.md\",\n    \"skills/review/references/checklist.md\"\n  ]\n}"
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Engine resource protocol",
      "id": "engine-context"
    },
    {
      "type": "paragraph",
      "text": "Current conversation workers can use branespace.plugin_api.runtime.agent_skills_v1.AgentSkillsContextV1. skill_catalog() returns the Run’s admitted descriptors and resolved explicit selections. read_skill_resource(skill_id=..., path=\"SKILL.md\") reads one admitted resource from that exact staged revision. The first-party engine uses its private skill.read action for progressive loading; this is not a general filesystem or tool-execution API."
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Run revisions and permissions",
      "id": "runs"
    },
    {
      "type": "paragraph",
      "text": "Each Run retains its admitted catalog and exact staged artifact revisions. Updating or disabling a skill affects subsequent Runs; active Runs keep their selected revision. Skill context uses branes, typed relations, and durable catalog/read events containing identities, revisions, resource digests, paths, and sizes. Receipts contain no instructions or private resource contents, and a read receipt does not prove that a later effect succeeded."
    },
    {
      "type": "paragraph",
      "text": "Importing, selecting, reading, or materializing a skill grants no MCP, OAuth, computer, network, or credential authority. Imported allowed-tools is metadata. Existing model-egress authorization and tool approvals still apply. Supporting files are copied into the Run workspace without execution. Skill instructions guide the current request and cannot reactivate earlier work."
    },
    {
      "type": "heading",
      "level": 2,
      "text": "Current source limits",
      "id": "limits"
    },
    {
      "type": "table",
      "columns": [
        "Boundary",
        "Limit"
      ],
      "rows": [
        [
          "Plugin / Run catalog",
          "64 skills per plugin; 128 enabled skills per Run"
        ],
        [
          "Explicit selections",
          "16 per turn"
        ],
        [
          "Package resources",
          "256 files; 8 MiB total; 1 MiB per file"
        ],
        [
          "Instructions and reads",
          "64 KiB SKILL.md; 32 reads and 256 KiB of text per Run; 64 KiB per text read"
        ],
        [
          "Portable YAML",
          "Safe frontmatter parsing; aliases, anchors, and duplicate keys rejected"
        ],
        [
          "Current engines",
          "Native and function-tool conversation Agent profiles; legacy single-move and generic Runs do not receive ambient skills"
        ]
      ]
    },
    {
      "type": "paragraph",
      "text": "This is R&D source behavior against matching development Core and Agentic Engine sources, with focused HTTP, worker IPC, engine, and Shell tests. It does not repin or qualify an installed release. Third-party scripts may require tools or runtimes that are not available in the selected Profile."
    },
    {
      "type": "links",
      "items": [
        {
          "label": "Skills and feedback SDK leaves",
          "href": "/sdk-today#skills-feedback",
          "description": "Use the existing plugin contracts and Run-bound resource protocol."
        },
        {
          "label": "MCP approvals and OAuth",
          "href": "/mcp-tools-oauth#remember-approval",
          "description": "Review the separate tool and connection authority required when a skill asks for an action."
        },
        {
          "label": "Agent Skills specification",
          "href": "https://agentskills.io/specification",
          "description": "Portable SKILL.md format and resource conventions.",
          "external": true
        }
      ]
    }
  ]
};
