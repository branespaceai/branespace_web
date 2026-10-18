import { For, createUniqueId } from 'solid-js';

import './SemanticOperatingLayerWheel.css';

export interface SemanticOperatingLayerWheelProps {
  /** Optional stable section id. A unique id is generated when omitted. */
  id?: string;
  /** Optional additional class on the section root. */
  class?: string;
  eyebrow?: string;
  heading?: string;
  description?: string;
}

type SemanticLayer = {
  name: string;
  shortDescription: string;
  examples: readonly [string, string];
  color: string;
  softColor: string;
};

type Principle = {
  title: string;
  description: string;
};

type Point = {
  x: number;
  y: number;
};

const VIEWBOX_SIZE = 1120;
const CENTER = VIEWBOX_SIZE / 2;
const SECTOR_COUNT = 6;
const INNER_RADIUS = 190;
const OUTER_RADIUS = 354;
const CATEGORY_RADIUS = 274;
const EXAMPLE_RADIUS = 452;
const EXAMPLE_ANGLE_OFFSET = 11.5;
const EXAMPLE_WIDTH = 132;
const EXAMPLE_HEIGHT = 38;

const LAYERS: readonly SemanticLayer[] = [
  {
    name: 'Models',
    shortDescription: 'Provider-pluggable AI',
    examples: ['Cloud providers', 'Local models'],
    color: '#5f83f7',
    softColor: '#edf1ff',
  },
  {
    name: 'Agents',
    shortDescription: 'Replaceable engines',
    examples: ['Coding, research', 'Workflows, twins'],
    color: '#8a74e8',
    softColor: '#f2efff',
  },
  {
    name: 'Memory',
    shortDescription: 'Plural strategies',
    examples: ['Observe', 'Recall'],
    color: '#d98598',
    softColor: '#fff0f4',
  },
  {
    name: 'Compute',
    shortDescription: 'Bound resources',
    examples: ['Local computer', 'Remote runtime'],
    color: '#d69b45',
    softColor: '#fff6e7',
  },
  {
    name: 'Software',
    shortDescription: 'Apps & capabilities',
    examples: ['CRM, ERP, apps', 'Tools, MCP'],
    color: '#49a894',
    softColor: '#eaf8f4',
  },
  {
    name: 'Devices',
    shortDescription: 'Embodied interfaces',
    examples: ['Sensors', 'Robots'],
    color: '#4e9fca',
    softColor: '#eaf7ff',
  },
] as const;

const PRINCIPLES: readonly Principle[] = [
  {
    title: 'Modular Intelligence',
    description:
      'Models, agent engines, Memory systems, compute providers and software remain replaceable.',
  },
  {
    title: 'Persistent Context',
    description:
      'The user’s branes and relationships outlive whichever provider or interface is active.',
  },
  {
    title: 'Unified Experience',
    description:
      'Independent applications and capabilities project into one coherent semantic operating space.',
  },
] as const;

function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function polarPoint(radius: number, angleDegrees: number): Point {
  const radians = degreesToRadians(angleDegrees);

  return {
    x: CENTER + Math.cos(radians) * radius,
    y: CENTER + Math.sin(radians) * radius,
  };
}

function sectorAngle(index: number): number {
  return -90 + (360 / SECTOR_COUNT) * index;
}

function donutSectorPath(index: number): string {
  const centerAngle = sectorAngle(index);
  const startAngle = centerAngle - 27;
  const endAngle = centerAngle + 27;
  const outerStart = polarPoint(OUTER_RADIUS, startAngle);
  const outerEnd = polarPoint(OUTER_RADIUS, endAngle);
  const innerEnd = polarPoint(INNER_RADIUS, endAngle);
  const innerStart = polarPoint(INNER_RADIUS, startAngle);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 0 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${INNER_RADIUS} ${INNER_RADIUS} 0 0 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function connectorPath(index: number, exampleIndex: number): string {
  const angle = sectorAngle(index);
  const exampleAngle =
    angle + (exampleIndex === 0 ? -EXAMPLE_ANGLE_OFFSET : EXAMPLE_ANGLE_OFFSET);
  const start = polarPoint(OUTER_RADIUS - 8, angle);
  const control = polarPoint(EXAMPLE_RADIUS - 58, exampleAngle);
  const end = polarPoint(EXAMPLE_RADIUS - 17, exampleAngle);

  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} Q ${control.x.toFixed(2)} ${control.y.toFixed(2)} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function readableExamplePosition(index: number, exampleIndex: number): Point {
  const angle = sectorAngle(index);
  const exampleAngle =
    angle + (exampleIndex === 0 ? -EXAMPLE_ANGLE_OFFSET : EXAMPLE_ANGLE_OFFSET);

  return polarPoint(EXAMPLE_RADIUS, exampleAngle);
}

/**
 * Landing-page positioning infographic for apps/site.
 *
 * The wheel is generated with ordinary SVG geometry rather than D3, keeping
 * the public site lightweight and deterministic. Its central message remains
 * available as semantic HTML; the SVG is a complementary visual explanation.
 */
export function SemanticOperatingLayerWheel(
  props: SemanticOperatingLayerWheelProps,
) {
  const generatedId = createUniqueId();
  const sectionId = () => props.id ?? `semantic-wheel-${generatedId}`;
  const headingId = () => `${sectionId()}-heading`;
  const descriptionId = () => `${sectionId()}-description`;
  const glowId = `${generatedId}-wheel-glow`;
  const coreGradientId = `${generatedId}-core-gradient`;
  const spokeGradientId = `${generatedId}-spoke-gradient`;
  const ambientGradientId = `${generatedId}-ambient-gradient`;

  return (
    <section
      id={sectionId()}
      class={`bs-semantic-wheel${props.class ? ` ${props.class}` : ''}`}
      aria-labelledby={headingId()}
      aria-describedby={descriptionId()}
    >
      <div class="bs-semantic-wheel__shell">
        <header class="bs-semantic-wheel__header">
          <h2 id={headingId()} class="bs-semantic-wheel__heading">
            {props.heading ?? 'One persistent space. Replaceable capabilities.'}
          </h2>
        </header>

        <div class="bs-semantic-wheel__stage">
          <div
            class="bs-semantic-wheel__visual"
            role="img"
            aria-label="Six modular layers, models, agents, memory, compute, software and devices, connect through shared branes, relations and capabilities into one persistent branespace world."
          >
            <svg
              class="bs-semantic-wheel__svg"
              viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
              aria-hidden="true"
            >
              <defs>
                <filter id={glowId} x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="18" />
                </filter>

                <radialGradient id={coreGradientId} cx="35%" cy="28%" r="78%">
                  <stop offset="0" stop-color="#ffffff" />
                  <stop offset="0.48" stop-color="#f7fbf9" />
                  <stop offset="1" stop-color="#e7f2ef" />
                </radialGradient>

                <radialGradient id={ambientGradientId} cx="50%" cy="50%" r="50%">
                  <stop offset="0" stop-color="#85cabd" stop-opacity="0.18" />
                  <stop offset="0.55" stop-color="#91a9f5" stop-opacity="0.08" />
                  <stop offset="1" stop-color="#ffffff" stop-opacity="0" />
                </radialGradient>

                <linearGradient
                  id={spokeGradientId}
                  x1="560"
                  y1="560"
                  x2="560"
                  y2="160"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0" stop-color="#456b65" stop-opacity="0.42" />
                  <stop offset="1" stop-color="#456b65" stop-opacity="0.05" />
                </linearGradient>
              </defs>

              <circle
                cx={CENTER}
                cy={CENTER}
                r="496"
                fill={`url(#${ambientGradientId})`}
              />

              <circle
                class="bs-semantic-wheel__outer-guide"
                cx={CENTER}
                cy={CENTER}
                r="420"
              />
              <circle
                class="bs-semantic-wheel__middle-guide"
                cx={CENTER}
                cy={CENTER}
                r={OUTER_RADIUS + 18}
              />
              <circle
                class="bs-semantic-wheel__inner-guide"
                cx={CENTER}
                cy={CENTER}
                r={INNER_RADIUS - 18}
              />

              <For each={LAYERS}>
                {(layer, index) => {
                  const angle = () => sectorAngle(index());
                  const category = () => polarPoint(CATEGORY_RADIUS, angle());
                  const inner = () => polarPoint(INNER_RADIUS - 12, angle());
                  const outer = () => polarPoint(OUTER_RADIUS + 8, angle());

                  return (
                    <g class="bs-semantic-wheel__sector">
                      <path
                        class="bs-semantic-wheel__sector-shape"
                        d={donutSectorPath(index())}
                        fill={layer.softColor}
                        stroke={layer.color}
                      />

                      <path
                        class="bs-semantic-wheel__spoke"
                        d={`M ${inner().x.toFixed(2)} ${inner().y.toFixed(2)} L ${outer().x.toFixed(2)} ${outer().y.toFixed(2)}`}
                        stroke={`url(#${spokeGradientId})`}
                      />

                      <circle
                        class="bs-semantic-wheel__category-dot"
                        cx={category().x}
                        cy={category().y - 18}
                        r="7"
                        fill={layer.color}
                      />

                      <text
                        class="bs-semantic-wheel__category-name"
                        x={category().x}
                        y={category().y + 8}
                        text-anchor="middle"
                      >
                        {layer.name}
                      </text>
                      <text
                        class="bs-semantic-wheel__category-description"
                        x={category().x}
                        y={category().y + 31}
                        text-anchor="middle"
                      >
                        {layer.shortDescription}
                      </text>

                      <For each={layer.examples}>
                        {(example, exampleIndex) => {
                          const position = () =>
                            readableExamplePosition(index(), exampleIndex());

                          return (
                            <g class="bs-semantic-wheel__example">
                              <path
                                class="bs-semantic-wheel__example-connector"
                                d={connectorPath(index(), exampleIndex())}
                                stroke={layer.color}
                              />
                              <rect
                                x={position().x - EXAMPLE_WIDTH / 2}
                                y={position().y - EXAMPLE_HEIGHT / 2}
                                width={EXAMPLE_WIDTH}
                                height={EXAMPLE_HEIGHT}
                                rx="19"
                                fill="#ffffff"
                                stroke={layer.color}
                              />
                              <text
                                x={position().x}
                                y={position().y + 4}
                                text-anchor="middle"
                              >
                                {example}
                              </text>
                            </g>
                          );
                        }}
                      </For>
                    </g>
                  );
                }}
              </For>

              <circle
                class="bs-semantic-wheel__core-glow"
                cx={CENTER}
                cy={CENTER}
                r="178"
                fill="#72b9ad"
                filter={`url(#${glowId})`}
              />
              <circle
                class="bs-semantic-wheel__core-ring bs-semantic-wheel__core-ring--outer"
                cx={CENTER}
                cy={CENTER}
                r="168"
              />
              <circle
                class="bs-semantic-wheel__core-ring bs-semantic-wheel__core-ring--inner"
                cx={CENTER}
                cy={CENTER}
                r="150"
              />
              <circle
                class="bs-semantic-wheel__core"
                cx={CENTER}
                cy={CENTER}
                r="137"
                fill={`url(#${coreGradientId})`}
              />

              <text
                class="bs-semantic-wheel__core-kicker"
                x={CENTER}
                y={CENTER - 57}
                text-anchor="middle"
              >
                BRANESPACE
              </text>
              <text
                class="bs-semantic-wheel__core-title"
                x={CENTER}
                y={CENTER - 18}
                text-anchor="middle"
              >
                Semantic
              </text>
              <text
                class="bs-semantic-wheel__core-title"
                x={CENTER}
                y={CENTER + 17}
                text-anchor="middle"
              >
                operating space
              </text>
              <text
                class="bs-semantic-wheel__core-copy"
                x={CENTER}
                y={CENTER + 53}
                text-anchor="middle"
              >
                persistent · contextual · user-owned
              </text>

              <g class="bs-semantic-wheel__core-primitives">
                {/*<rect x="414" y="646" width="88" height="31" rx="15.5" />*/}
                <text x="558" y="666" text-anchor="middle">Branes</text>
                {/*<rect x="516" y="646" width="88" height="31" rx="15.5" />*/}
                <text x="590" y="638" text-anchor="middle">Relations</text>
                {/*<rect x="618" y="646" width="88" height="31" rx="15.5" />*/}
                <text x="529" y="638" text-anchor="middle">Capabilities</text>
              </g>
            </svg>
          </div>

          <div class="bs-semantic-wheel__mobile-key" aria-label="Modular layers">
            <For each={LAYERS}>
              {(layer) => (
                <article class="bs-semantic-wheel__mobile-layer">
                  <span style={{ 'background-color': layer.color }} aria-hidden="true" />
                  <div>
                    <strong>{layer.name}</strong>
                    <p>{layer.shortDescription}</p>
                    <small>{layer.examples.join(' · ')}</small>
                  </div>
                </article>
              )}
            </For>
          </div>
        </div>

        <div class="bs-semantic-wheel__principles">
          <For each={PRINCIPLES}>
            {(principle, index) => (
              <article class="bs-semantic-wheel__principle">
                <span class="bs-semantic-wheel__principle-number">
                  {String(index() + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3>{principle.title}</h3>
                  <p>{principle.description}</p>
                </div>
              </article>
            )}
          </For>
        </div>
      </div>
    </section>
  );
}

export default SemanticOperatingLayerWheel;
