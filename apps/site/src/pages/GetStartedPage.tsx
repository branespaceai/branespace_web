import { For, Show, createResource, createSignal, onCleanup, onMount } from 'solid-js';
import { A, useSearchParams } from '@solidjs/router';
import { INSTALLATION } from '@branespace/brand';
import { Icon, type IconName } from '../components/Icon';
import { SITE } from '../config/site';
import { copyText } from '../lib/clipboard';
import { publishedCoreRelease } from '../lib/coreRelease';
import { detectPlatform, installerAvailability, publishedHomebrew, type Platform } from '../lib/installerAvailability';
import { usePageMeta } from '../meta';
import './GetStartedPage.css';

const PLATFORM_ORDER: readonly Platform[] = ['macos', 'linux', 'windows'];
const PLATFORMS: Record<Platform, { icon: IconName; label: string }> = {
  macos: { icon: 'apple', label: 'macOS' },
  linux: { icon: 'linux', label: 'Linux' },
  windows: { icon: 'windows', label: 'Windows' },
};

const STEPS = [
  { title: 'Set up Branespace.', copy: 'In the desktop app, choose Set up Branespace. Your browser opens. On later visits, choose Open Branespace to return to your conversations.' },
  { title: 'Create your workspace.', copy: 'Choose Personal and keep SQLite. Review the location, choose Create database storage, then Open Branespace.' },
  { title: 'Send your first message.', copy: 'Choose a provider and chat model. Select Save and review permissions, review the requested access, then choose Finish setup. Type a message and click Send.' },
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
            <Show when={offer()?.linuxPackages?.some(row => row.manager === 'APT')}>
              <p>On Ubuntu, install the download and signature verification tools first if they’re missing.</p>
              <Command command="sudo apt update && sudo apt install ca-certificates curl gpg gpgv" prompt="$" />
              <p>On Ubuntu, piping the installer through <code>tee</code> can leave APT suspended.</p>
            </Show>
            <p>On a fresh system, run these commands directly in a terminal. The installer sets up the signed repository and installs Branespace.</p>
            <Command command={INSTALLATION.linux} prompt="$" />
            <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#linux`}>Linux installation guide <Icon name="arrow" /></a>
            <p>If your Branespace repository is already configured, use its package manager.</p>
            <Show when={offer()?.linuxPackages?.some(row => row.manager === 'APT')}><Command command="sudo apt install branespace" prompt="$" /></Show>
            <Show when={offer()?.linuxPackages?.some(row => row.manager === 'DNF')}><Command command="sudo dnf install branespace" prompt="$" /></Show>
          </Show>
          <Show when={platform() === 'windows'}>
            <Show when={offer()?.windowsSetup} keyed>{setup =>
              <div class="bs-start-download">
                <a class="button button-primary" href={setup} download="BranespaceSetup.exe"><Icon name="download" />Download for Windows</a>
                <p>Requires Windows 11 23H2 or later (build 22631 or newer) on an Intel or AMD PC. Close Branespace, then double-click <strong>BranespaceSetup.exe</strong> and approve the Windows prompt.</p>
              </div>
            }</Show>
            <Show when={offer()?.chocolatey === 'available'}>
              <div class="bs-start-download">
                <h3>Install with Chocolatey</h3>
                <p>On an Intel or AMD PC with Windows 11 (23H2 or later) and Chocolatey, open PowerShell as administrator.</p>
                <Show when={offer()?.chocolateyCommunity} fallback={
                  <>
                    <p>Save the signed package in an empty folder and run this command there.</p>
                    <a class="bs-start-link" href={offer()?.chocolateyPackage} download="">Download the signed Windows x64 Chocolatey package</a>
                    <Command command={INSTALLATION.chocolateyLocal} prompt="PS>" large />
                  </>
                }>
                  <Command command={INSTALLATION.chocolateyCommunity} prompt="PS>" large />
                </Show>
              </div>
            </Show>
            <div class="bs-start-panel__meta">
              <a class="bs-start-link" href={`${SITE.docsOrigin}/windows-installation#windows-runtime`}>Missing or outdated MSVCP140.dll? <Icon name="arrow" /></a>
              <Show when={offer()?.architectures.includes('x86_64')}>
                <a class="bs-start-link" href={`${SITE.docsOrigin}/windows-installation#windows-x64`}>Install without Chocolatey <Icon name="arrow" /></a>
              </Show>
              <Show when={offer()?.architectures.includes('arm64')}>
                <a class="bs-start-link" href={`${SITE.docsOrigin}/windows-installation#windows-arm64`}>Install on Windows 11 Arm <Icon name="arrow" /></a>
              </Show>
            </div>
          </Show>
          <Show when={platform() !== 'windows' || hasDesktop()}>
            <div class="bs-start-launch">
              <h3>Launch the desktop app</h3>
              <Show when={platform() === 'macos'}><p>Press <strong>Command–Space</strong>, type <strong>Branespace</strong> in Spotlight and press Return.</p></Show>
              <Show when={platform() === 'linux'}><p>Search your Applications menu for <strong>Branespace</strong>. On Ubuntu, press Super, type Branespace and press Enter. From a terminal in your desktop session, run <code>/opt/branespace/bin/branespace-desktop</code>.</p></Show>
              <Show when={platform() === 'windows'}>
                <p>Press <strong>Start</strong>, type <strong>Branespace</strong>, open it, then click <strong>Open Branespace</strong> (or paste <code>%ProgramFiles%\Branespace\bin\Branespace.exe</code> into File Explorer on older installs).</p>
              </Show>
              <a class="bs-start-link" href={`${SITE.docsOrigin}/source-installation#first-launch`}>First launch walkthrough <Icon name="arrow" /></a>
            </div>
          </Show>
          <Show when={platform() === 'windows' && (offer()?.chocolateyCommunity || hasCore())}>
            <details class="bs-start-other">
              <summary>Other Windows downloads</summary>
              <Show when={offer()?.chocolateyCommunity}>
                <p><a class="bs-start-link" href={offer()?.chocolateyPackage} download="">Download the signed Windows x64 Chocolatey package</a></p>
                <a class="bs-start-link" href={`${SITE.docsOrigin}/windows-installation#local-chocolatey`}>Install a downloaded package <Icon name="arrow" /></a>
              </Show>
              <Show when={hasCore()}>
                <p><a class="bs-start-link" href={`${SITE.docsOrigin}/windows-installation#windows-core-cli`}>Core CLI for developers <Icon name="arrow" /></a></p>
              </Show>
            </details>
          </Show>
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
