import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import { A } from '@solidjs/router';
import { Icon, type IconName } from '../components/Icon';
import { SITE } from '../config/site';
import { copyText } from '../lib/clipboard';
import { usePageMeta } from '../meta';
import './GetStartedPage.css';

type Platform = 'macos' | 'linux' | 'windows';

const PLATFORM_ORDER: readonly Platform[] = ['macos', 'linux', 'windows'];
const PLATFORMS: Record<Platform, { icon: IconName; label: string; shell: string; prompt: string }> = {
  macos: { icon: 'apple', label: 'macOS', shell: 'Terminal', prompt: '$' },
  linux: { icon: 'linux', label: 'Linux', shell: 'Terminal', prompt: '$' },
  windows: { icon: 'windows', label: 'Windows', shell: 'PowerShell', prompt: '>' },
};

// Every channel installs the same release of the package called branespace. The commands live here, in one
// place: confirm the Homebrew tap, the PowerShell script path and the APT/DNF repository setup before release.
const INSTALL = {
  // Where an installed branespace opens on the user's own computer. Confirm against the installer's default port.
  localUrl: 'http://127.0.0.1:5173',
  script: `${SITE.origin}/install/script.sh`,
  powershell: `${SITE.origin}/install/script.ps1`,
  homebrew: 'brew install branespaceai/tap/branespace',
  apt: 'sudo apt install branespace',
  dnf: 'sudo dnf install branespace',
  chocolatey: 'choco install branespace',
};

const PRIMARY: Record<Platform, { command: string; script: string }> = {
  macos: { command: `curl -fsSL ${INSTALL.script} | sh`, script: INSTALL.script },
  linux: { command: `curl -fsSL ${INSTALL.script} | sh`, script: INSTALL.script },
  windows: { command: `irm ${INSTALL.powershell} | iex`, script: INSTALL.powershell },
};

const MANAGERS: { id: string; name: string; platforms: Platform[]; command: string; note: string }[] = [
  { id: 'homebrew', name: 'Homebrew', platforms: ['macos', 'linux'], command: INSTALL.homebrew, note: 'From the branespace tap, which we maintain.' },
  { id: 'apt', name: 'APT', platforms: ['linux'], command: INSTALL.apt, note: 'Debian and Ubuntu, from the signed branespace repository.' },
  { id: 'dnf', name: 'DNF', platforms: ['linux'], command: INSTALL.dnf, note: 'Fedora and the RHEL family, from the signed branespace repository.' },
  { id: 'chocolatey', name: 'Chocolatey', platforms: ['windows'], command: INSTALL.chocolatey, note: 'Built from the same release files.' },
];

const STEPS: { title: string; copy: string; open?: { url: string; help: { label: string; href: string } } }[] = [
  { title: 'Run the installer.', copy: 'It picks the right release for your system and verifies it before anything is installed. Package managers deliver the same release.' },
  {
    title: 'Open your space.',
    copy: 'branespace runs on your own computer. Open it in your browser at the address below. It works offline with a bundled SQLite database and a local identity, so there is no account to create.',
    open: { url: INSTALL.localUrl, help: { label: 'How to set a custom port', href: `${SITE.docsOrigin}/` } },
  },
  { title: 'Add what you need.', copy: 'Browse the plugin registry for models, agents, Memory, tools and complete applications. Swap any of them later without losing your conversations or data.' },
];

const NEXT: { title: string; copy: string; href: string; external?: boolean }[] = [
  { title: 'Documentation', copy: 'Supported platforms, storage, security and every workflow.', href: `${SITE.docsOrigin}/`, external: true },
  { title: 'Plugin registry', copy: 'Hundreds of plugins, and an SDK for building your own.', href: `${SITE.registryOrigin}/`, external: true },
  { title: 'Source on GitHub', copy: 'All of branespace, licensed under AGPL-3.0-only.', href: SITE.githubUrl, external: true },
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
    title: 'Install branespace on macOS, Linux and Windows',
    path: '/get-started',
    description: 'Install branespace with one command on macOS, Linux or Windows, or use Homebrew, APT, DNF or Chocolatey. The package is called branespace everywhere.',
  }));

  const [platform, setPlatform] = createSignal<Platform>('macos');
  const [detected, setDetected] = createSignal<Platform>();
  const tabs: HTMLButtonElement[] = [];
  onMount(() => {
    const guess = detectPlatform();
    if (guess) {
      setDetected(guess);
      setPlatform(guess);
    }
  });

  const current = () => PLATFORMS[platform()];
  const managers = () => MANAGERS.filter((manager) => manager.platforms.includes(platform()));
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
        <h1>Install branespace. <span>One command. Your machine.</span></h1>
        <p class="bs-start-lead">branespace runs on macOS, Linux and Windows. Pick your system and copy the line. The installer chooses the right release for your machine and verifies it before anything is installed.</p>
      </header>

      <section class="bs-start-installer" aria-labelledby="bs-start-installer-title">
        <h2 id="bs-start-installer-title" class="sr-only">Install commands</h2>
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
          <Show when={detected() === platform()}>
            <p class="bs-start-detected">Chosen to match this browser.</p>
          </Show>
        </div>

        <div class="bs-start-panel" id="bs-start-panel" role="tabpanel" aria-labelledby={`bs-start-tab-${platform()}`}>
          <p class="bs-start-panel__label"><Icon name="terminal" />{current().shell}</p>
          <Command command={PRIMARY[platform()].command} prompt={current().prompt} large />
          <p class="bs-start-panel__meta">
            <a class="bs-start-link" href={PRIMARY[platform()].script} target="_blank" rel="noreferrer">Read the script first <Icon name="external" /></a>
            <span>Every channel installs the same release.</span>
          </p>

          <div class="bs-start-managers">
            <h3>Prefer a package manager? The package is called branespace everywhere.</h3>
            <ul>
              <For each={managers()}>
                {(manager) => (
                  <li class="bs-start-manager">
                    <strong>{manager.name}</strong>
                    <span>{manager.note}</span>
                    <Command command={manager.command} prompt={current().prompt} />
                  </li>
                )}
              </For>
            </ul>
          </div>
        </div>
      </section>

      <section class="bs-start-steps" aria-labelledby="bs-start-steps-title">
        <h2 id="bs-start-steps-title">What happens next.</h2>
        <ol>
          <For each={STEPS}>
            {(step) => (
              <li>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
                <Show when={step.open}>
                  {(open) => (
                    <p class="bs-start-steps__open">
                      <a class="bs-start-local" href={open().url} target="_blank" rel="noreferrer">{open().url}</a>
                      <a class="bs-start-link" href={open().help.href} target="_blank" rel="noreferrer">{open().help.label} <Icon name="external" /></a>
                    </p>
                  )}
                </Show>
              </li>
            )}
          </For>
        </ol>
      </section>

      <section class="bs-start-next" aria-labelledby="bs-start-next-title">
        <h2 id="bs-start-next-title">Go further.</h2>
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
