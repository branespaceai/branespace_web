import { For, Show, createResource, createSignal, onCleanup, onMount } from 'solid-js';
import { A, useSearchParams } from '@solidjs/router';
import { INSTALLATION } from '@branespace/brand';
import { Icon, type IconName } from '../components/Icon';
import { SITE } from '../config/site';
import { copyText } from '../lib/clipboard';
import { CORE_FILES, CORE_RELEASE_PATH, publishedCoreRelease } from '../lib/coreRelease';
import { detectPlatform, installerAvailability, publishedHomebrew, WINDOWS_ARM64_INSTALLER, type Platform } from '../lib/installerAvailability';
import { usePageMeta } from '../meta';
import './GetStartedPage.css';

const PLATFORM_ORDER: readonly Platform[] = ['macos', 'linux', 'windows'];
const PLATFORMS: Record<Platform, { icon: IconName; label: string }> = {
  macos: { icon: 'apple', label: 'macOS' },
  linux: { icon: 'linux', label: 'Linux' },
  windows: { icon: 'windows', label: 'Windows' },
};

const STEPS = [
  { title: 'Set up Branespace.', copy: 'In the desktop app, choose Set up Branespace. Your browser opens the setup for this computer.' },
  { title: 'Create your workspace.', copy: 'Choose Personal SQLite, review the storage location, then create and open your workspace.' },
  { title: 'Start a conversation.', copy: 'Choose a model and profile to send your first message. You can finish setup later from Settings.' },
];

const NEXT: { title: string; copy: string; href: string; external?: boolean }[] = [
  { title: 'Documentation', copy: 'Set up storage, run a personal instance and explore the plugin SDK.', href: `${SITE.docsOrigin}/overview`, external: true },
  { title: 'Plugin registry', copy: 'Browse plugin releases, compatibility and permissions.', href: `${SITE.registryOrigin}/`, external: true },
  { title: 'braneID', copy: 'Sign in to your account for participating Branespace services.', href: 'https://id.branespace.ai/sign-in', external: true },
  { title: 'Enterprise', copy: 'Private deployments on your database, identity and network.', href: '/enterprise' },
];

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
  const [search, setSearch] = useSearchParams();
  const platform = (): Platform => PLATFORM_ORDER.find(value => value === search.platform) ?? detected ?? 'macos';
  const setPlatform = (value: Platform) => setSearch({ platform: value }, { replace: true, scroll: false });
  const [availability, { refetch }] = createResource(platform, value => installerAvailability(value));
  const [homebrew, { refetch: refetchHomebrew }] = createResource(() => platform() === 'macos', () => publishedHomebrew());
  const [coreRelease, { refetch: refetchCore }] = createResource(() => platform() === 'windows', () => publishedCoreRelease());
  const refresh = () => {
    void refetch();
    if (platform() === 'macos') void refetchHomebrew();
    if (platform() === 'windows') void refetchCore();
  };
  const direct = () => availability.loading ? undefined : availability()?.direct;
  const offer = () => availability.loading ? undefined : availability();
  const macTerminal = () => platform() === 'macos' && direct() === 'available' && offer()?.architectures.includes('arm64');
  const hasDesktop = () => Boolean(offer()?.macImage || macTerminal() || (platform() === 'macos' && !homebrew.loading && homebrew()) || offer()?.linuxPackages?.length ||
    (platform() === 'windows' && (direct() === 'available' || offer()?.chocolatey === 'available')));
  const hasCore = () => platform() === 'windows' && !coreRelease.loading && coreRelease();
  const hasMethod = () => hasDesktop() || hasCore();
  const checking = () => availability.loading || (platform() === 'macos' && homebrew.loading) ||
    (platform() === 'windows' && coreRelease.loading);
  const tabs: HTMLButtonElement[] = [];
  onMount(() => {
    const refreshVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', refreshVisible);
    onCleanup(() => document.removeEventListener('visibilitychange', refreshVisible));
  });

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
        <p class="bs-start-lead">Choose a desktop app or a developer download. Your personal workspace runs on your computer.</p>
      </header>

      <section class="bs-start-installer" aria-labelledby="bs-start-installer-title">
        <h2 id="bs-start-installer-title" class="sr-only">Downloads by operating system</h2>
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
          <Show when={platform() === 'macos' && offer()?.macImage} keyed>{image =>
            <div class="bs-start-download">
              <a class="button button-primary" href={image} download="Branespace.dmg"><Icon name="download" />Download for macOS</a>
              <p>For Apple Silicon. Open the downloaded DMG in Finder and double-click Branespace. Choose <strong>Install in Applications</strong>.</p>
            </div>
          }</Show>
          <Show when={macTerminal()}>
            <div class="bs-start-managers">
              <h3>Terminal</h3>
              <Command command={INSTALLATION.macos} prompt="$" />
            </div>
          </Show>
          <Show when={platform() === 'macos' && !homebrew.loading && homebrew()}>
            <div class="bs-start-managers">
              <h3>Homebrew</h3>
              <Command command="brew install --cask branespaceai/tap/branespace" prompt="$" />
            </div>
          </Show>
          <Show when={platform() === 'linux' && offer()?.linuxPackages?.length}>
            <h3>Linux packages</h3>
            <ul class="bs-start-linux-packages">
              <For each={offer()?.linuxPackages}>{row =>
                <li><strong>{row.label}</strong> · {row.manager} · {row.architectures.join(', ')}</li>
              }</For>
            </ul>
            <p>Check your running kernel with <code>uname -r</code>. These packages require a stable 7.0.x kernel on Ubuntu 24.04 and 26.04, or 6.12.x on CentOS Stream 10 and Red Hat Enterprise Linux 10.3.</p>
            <p>On a fresh system, set up the signed repository and install Branespace.</p>
            <Command command={INSTALLATION.linux} prompt="$" />
            <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#linux`}>Linux installation guide <Icon name="arrow" /></a>
            <p>If your Branespace repository is already configured, use its package manager.</p>
            <Show when={offer()?.linuxPackages?.some(row => row.manager === 'APT')}><Command command="sudo apt install branespace" prompt="$" /></Show>
            <Show when={offer()?.linuxPackages?.some(row => row.manager === 'DNF')}><Command command="sudo dnf install branespace" prompt="$" /></Show>
          </Show>
          <Show when={platform() === 'windows' && direct() === 'available'}>
            <div class="bs-start-download">
              <Show when={offer()?.architectures.includes('x86_64')}>
                <a class="button button-primary" href="/install.ps1" download="install.ps1"><Icon name="download" />Download for Windows x64 (Intel or AMD)</a>
              </Show>
              <Show when={offer()?.architectures.includes('arm64')}>
                <a class="button button-primary" href={WINDOWS_ARM64_INSTALLER} download="install.ps1"><Icon name="download" />Download for Windows on Arm</a>
              </Show>
              <p>Find your processor under <strong>Settings → System → About → System type</strong>. The <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#windows`}>PowerShell guide</a> has a copyable command for each installer.</p>
              <p>If you already verified the signed file and your policy allows it, run this command from its administrator-protected folder in 64-bit administrator Windows PowerShell.</p>
              <Command command={INSTALLATION.windowsVerifiedFile} prompt=">" />
            </div>
          </Show>
          <Show when={platform() === 'windows' && offer()?.chocolatey === 'available'}>
            <div class="bs-start-managers">
              <h3>Chocolatey</h3>
              <a class="bs-start-link" href={offer()?.chocolateyPackage} download="">Download the signed Windows x64 Chocolatey package</a>
              <p>With Chocolatey installed, save the package from Branespace in an empty folder. Open 64-bit administrator Windows PowerShell there and install from that folder.</p>
              <Command command={INSTALLATION.chocolateyLocal} prompt=">" />
            </div>
          </Show>
          <Show when={hasCore()}>
            <div class="bs-start-download bs-start-core">
              <h3>Core CLI for developers</h3>
              <p>Use 64-bit Python 3.14 to create a local SQLite workspace and check its health from the command line. The graphical workspace is part of the desktop app.</p>
              <div class="bs-start-core__links">
                <a class="button button-primary" href={CORE_RELEASE_PATH + CORE_FILES.wheel.name} download={CORE_FILES.wheel.name}><Icon name="download" />Download Core 0.1.0 hotfix 3 for Python</a>
                <a class="bs-start-link" href={CORE_RELEASE_PATH + CORE_FILES.source.name} download={CORE_FILES.source.name}>Source archive</a>
              </div>
              <p>For a new installation, download the wheel into an empty folder and open PowerShell there as your ordinary user.</p>
              <Command prompt="PS>" command={String.raw`python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --no-compile ".\branespace-0.1.0-py3-none-any.whl[server]"
.\.venv\Scripts\python.exe -m branespace --version`} />
              <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#windows-core-cli`}>Initialize and run local Core <Icon name="arrow" /></a>
              <details>
                <summary>Upgrade an existing Core CLI workspace</summary>
                <p>Stop Core and use the Python environment that already runs your workspace. These wheels all report version 0.1.0, so reinstall the hotfix explicitly.</p>
                <Command prompt="PS>" command={String.raw`.\.venv\Scripts\python.exe -m pip install --no-compile --force-reinstall --no-deps "${SITE.origin}${CORE_RELEASE_PATH}${CORE_FILES.wheel.name}#sha256=${CORE_FILES.wheel.sha256}"`} />
                <p>For an existing Personal SQLite workspace, run <code>storage-maintain</code> on the same home while Core is stopped. The guide includes the command.</p>
                <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#upgrade-core-cli`}>Reopen your existing Core home <Icon name="arrow" /></a>
              </details>
            </div>
          </Show>
          <div class="bs-start-launch">
            <h3>Launch the desktop app</h3>
            <Show when={platform() === 'macos'}><p>In Finder, open <strong>Applications → Branespace</strong>.</p></Show>
            <Show when={platform() === 'linux'}><p>Open <strong>Applications → Branespace</strong>. On Ubuntu, you can press the Super key and search for Branespace. From a terminal, run <code>/opt/branespace/bin/branespace-desktop</code>.</p></Show>
            <Show when={platform() === 'windows'}>
              <p>After installation, close administrator PowerShell. From your normal desktop, open <code>C:\Program Files\Branespace\bin\Branespace.exe</code> in File Explorer. Intel and AMD PCs require Windows 11 23H2 (build 22631) or later.</p>
              <p>If you use a standard account outside the Administrators group, select <strong>Use Windows PowerShell</strong> when setup offers it. You can review each proposed command before it runs. If you use an administrator account, choose <strong>Chat only</strong> when Personal setup offers it. Computer access stays off in Chat only.</p>
            </Show>
            <p>Choose <strong>Set up Branespace</strong> the first time. To return to the same workspace, choose <strong>Open Branespace</strong>.</p>
            <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#personal-desktop-updates`}>How desktop updates keep your Personal workspace <Icon name="arrow" /></a>
          </div>
          <Show when={!hasMethod()}>
            <p role="status">{checking() ? 'Checking downloads…' : direct() === 'unavailable' || offer()?.chocolatey === 'unavailable'
              ? 'Downloads could not be checked. Try again or use the installation guide.'
              : platform() === 'windows' ? 'See the installation guide for Windows requirements, or choose another operating system.'
              : 'Choose another operating system to view its downloads, or follow the guide to build from source.'}</p>
          </Show>
          <p class="bs-start-panel__meta">
            <Show when={!hasMethod() && !checking()}>
              <button type="button" class="bs-start-copy" onClick={refresh}>Check again</button>
            </Show>
            <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation`}>Installation guide <Icon name="external" /></a>
          </p>
        </div>
      </section>

      <Show when={hasDesktop()}>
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
