import { For, Show, createResource, createSignal, onCleanup, onMount } from 'solid-js';
import { A } from '@solidjs/router';
import { INSTALLATION } from '@branespace/brand';
import { Icon, type IconName } from '../components/Icon';
import { SITE } from '../config/site';
import { copyText } from '../lib/clipboard';
import { installerAvailability, type Platform } from '../lib/installerAvailability';
import { usePageMeta } from '../meta';
import './GetStartedPage.css';

const PLATFORM_ORDER: readonly Platform[] = ['macos', 'linux', 'windows'];
const PLATFORMS: Record<Platform, { icon: IconName; label: string; shell: string; prompt: string }> = {
  macos: { icon: 'apple', label: 'macOS', shell: 'Terminal', prompt: '$' },
  linux: { icon: 'linux', label: 'Linux', shell: 'Terminal', prompt: '$' },
  windows: { icon: 'windows', label: 'Windows', shell: 'PowerShell', prompt: '>' },
};

const STEPS = [
  { title: 'Create your space.', copy: 'Follow the Core installation guide to initialize a personal home and check it with branespace doctor. A personal instance uses a local identity and bundled SQLite.' },
  { title: 'Open the Web Shell.', copy: 'Launch Branespace and open its local Web Shell. For a source installation, use the one-time link printed by Core.' },
  { title: 'Add your tools.', copy: 'Choose your model and plugins, then review the permissions for the work you want them to do.' },
];

const NEXT: { title: string; copy: string; href: string; external?: boolean }[] = [
  { title: 'Documentation', copy: 'Set up storage, run a personal instance and explore the plugin SDK.', href: `${SITE.docsOrigin}/overview`, external: true },
  { title: 'Plugin registry', copy: 'Browse plugin releases, compatibility and permissions.', href: `${SITE.registryOrigin}/`, external: true },
  { title: 'braneID', copy: 'Sign in to your account for participating Branespace services.', href: 'https://id.branespace.ai/sign-in', external: true },
  { title: 'Enterprise', copy: 'Private deployments on your database, identity and network.', href: '/enterprise' },
];

/** The visitor's desktop system, if the browser says so. Phones and tablets get no guess. */
function detectPlatform(): Platform | undefined {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || nav.platform || '';
  const agent = nav.userAgent || '';
  if (/android|iphone|ipad|ipod/i.test(agent)) return;
  if (/win/i.test(platform) || /windows/i.test(agent)) return 'windows';
  if (/mac/i.test(platform) || /mac os/i.test(agent)) return 'macos';
  if (/linux|x11|cros/i.test(platform) || /linux/i.test(agent)) return 'linux';
}

/** One command with its own copy button. The prompt is drawn by CSS, so copying never includes it. */
function Command(props: { command: string; prompt: string; large?: boolean }) {
  const [copied, setCopied] = createSignal(false);
  let code!: HTMLElement;
  let timer: number | undefined;
  onCleanup(() => window.clearTimeout(timer));
  const copy = async () => {
    try {
      await copyText(props.command);
    } catch {
      // No clipboard access: leave the command selected so a keyboard copy still works.
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    setCopied(true);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div class="bs-start-command" classList={{ 'is-large': props.large }}>
      <pre tabindex="0"><code ref={code} data-prompt={props.prompt}>{props.command}</code></pre>
      <button type="button" class="bs-start-copy" classList={{ 'is-copied': copied() }} onClick={() => void copy()} aria-label={copied() ? 'Copied' : `Copy: ${props.command}`}>
        <Icon name={copied() ? 'check' : 'copy'} />
        <span aria-hidden="true">{copied() ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

export function GetStartedPage() {
  usePageMeta(() => ({
    title: 'Get started with Branespace',
    path: '/get-started',
    description: 'Install Branespace on macOS, Linux or Windows and set up your personal workspace.',
  }));

  const detected = detectPlatform();
  const [platform, setPlatform] = createSignal<Platform>(detected ?? 'macos');
  const [availability, { refetch }] = createResource(platform, value => installerAvailability(value));
  const direct = () => availability.loading ? undefined : availability()?.direct;
  const chocolatey = () => availability.loading ? undefined : availability()?.chocolatey;
  const tabs: HTMLButtonElement[] = [];
  onMount(() => {
    const refreshVisible = () => { if (!document.hidden) void refetch(); };
    document.addEventListener('visibilitychange', refreshVisible);
    onCleanup(() => document.removeEventListener('visibilitychange', refreshVisible));
  });

  const current = () => PLATFORMS[platform()];
  const onTabKey = (event: KeyboardEvent) => {
    const index = PLATFORM_ORDER.indexOf(platform());
    let next: number | undefined;
    if (event.key === 'ArrowRight') next = (index + 1) % PLATFORM_ORDER.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + PLATFORM_ORDER.length) % PLATFORM_ORDER.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = PLATFORM_ORDER.length - 1;
    const target = next === undefined ? undefined : PLATFORM_ORDER[next];
    if (next === undefined || !target) return;
    event.preventDefault();
    setPlatform(target);
    tabs[next]?.focus();
  };

  return (
    <div class="bs-start">
      <header class="bs-start-hero">
        <h1>Get started with Branespace.</h1>
        <p class="bs-start-lead">Choose your operating system to see available downloads. Your personal workspace runs on your computer.</p>
      </header>

      <section class="bs-start-installer" aria-labelledby="bs-start-installer-title">
        <h2 id="bs-start-installer-title" class="sr-only">Desktop installers</h2>
        <div class="bs-start-installer__head">
          <div class="bs-start-os" role="tablist" aria-label="Operating system" onKeyDown={onTabKey}>
            <For each={PLATFORM_ORDER}>
              {(id, index) => (
                <button
                  type="button"
                  role="tab"
                  id={`bs-start-tab-${id}`}
                  ref={(element) => { tabs[index()] = element; }}
                  aria-selected={platform() === id}
                  aria-controls="bs-start-panel"
                  tabindex={platform() === id ? 0 : -1}
                  onClick={() => setPlatform(id)}
                >
                  <Icon name={PLATFORMS[id].icon} />{PLATFORMS[id].label}
                </button>
              )}
            </For>
          </div>
          <Show when={detected === platform()}>
            <p class="bs-start-detected">Chosen to match this browser.</p>
          </Show>
        </div>

        <div class="bs-start-panel" id="bs-start-panel" role="tabpanel" aria-labelledby={`bs-start-tab-${platform()}`}>
          <Show when={direct() === 'available'} fallback={
            <p role="status">{direct() === 'pending' ? `The ${current().label} installer is pending publication.` :
              direct() === 'unavailable' ? `We couldn’t verify the ${current().label} installer. Try again.` :
                `Checking the ${current().label} installer…`}</p>
          }>
            <Show when={platform() === 'macos' && availability()?.macImage} keyed>{image =>
              <div class="bs-start-mac-download">
                <a class="button button-primary" href={image} download="Branespace.dmg"><Icon name="download" />Download for macOS</a>
                <p>For Apple Silicon. Open the downloaded DMG in Finder and double-click Branespace. Choose <strong>Install in Applications</strong>, then <strong>Set up Branespace</strong>.</p>
              </div>
            }</Show>
            <p class="bs-start-panel__label"><Icon name="terminal" />{current().shell} · {availability()?.architectures.join(', ')}</p>
            <Command command={INSTALLATION[platform()]} prompt={current().prompt} large />
            <Show when={platform() === 'windows'}>
              <p>Install with 64-bit administrator Windows PowerShell. Choose Run once if Windows asks about the verified publisher.</p>
            </Show>
          </Show>
          <Show when={platform() === 'windows' && chocolatey() === 'available'}>
            <div class="bs-start-managers">
              <h3>Chocolatey</h3>
              <a class="bs-start-link" href={INSTALLATION.chocolateyPackage}>Download the signed Windows x64 Chocolatey package</a>
              <p>Save it in an empty folder. Open administrator PowerShell there and run <code>choco install branespace --source .</code>.</p>
            </div>
          </Show>
          <Show when={platform() === 'windows' && (direct() === 'available' || chocolatey() === 'available')}>
            <p>After installation, run Branespace in a standard Windows account outside the Administrators group.</p>
          </Show>
          <Show when={platform() === 'windows' && direct() === 'available' && chocolatey() !== 'available'}>
            <p role="status">{chocolatey() === 'pending' ? 'The Chocolatey package is pending publication.' : 'We couldn’t verify the Chocolatey package. Try again.'}</p>
          </Show>
          <p class="bs-start-panel__meta">
            <Show when={direct() !== 'available' || (platform() === 'windows' && chocolatey() !== 'available')}>
              <button type="button" class="bs-start-copy" disabled={availability.loading} onClick={() => void refetch()}>Check again</button>
            </Show>
            <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation`} target="_blank" rel="noreferrer">{platform() === 'macos' ? 'Installation guide and Homebrew' : 'Installation guide and package managers'} <Icon name="external" /></a>
          </p>
        </div>
      </section>

      <Show when={direct() === 'available' || chocolatey() === 'available'}>
        <section class="bs-start-steps" aria-labelledby="bs-start-steps-title">
          <h2 id="bs-start-steps-title">What happens next.</h2>
          <ol>
            <For each={STEPS}>
              {(step) => (
                <li>
                  <h3>{step.title}</h3>
                  <p>{step.copy}</p>
                </li>
              )}
            </For>
          </ol>
        </section>
      </Show>

      <section class="bs-start-next" aria-labelledby="bs-start-next-title">
        <h2 id="bs-start-next-title">Branespace services</h2>
        <div class="bs-start-next__grid">
          <For each={NEXT}>
            {(item) => item.external ? (
              <a href={item.href} target="_blank" rel="noreferrer">
                <strong>{item.title} <Icon name="external" /></strong>
                <span>{item.copy}</span>
              </a>
            ) : (
              <A href={item.href}>
                <strong>{item.title} <Icon name="arrow" /></strong>
                <span>{item.copy}</span>
              </A>
            )}
          </For>
        </div>
      </section>
    </div>
  );
}
