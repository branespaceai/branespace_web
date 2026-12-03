import { INSTALLATION } from '@branespace/brand';
import type { DocPage } from './types';

const coreHotfixRoot = 'https://branespace.ai/releases/core/0.1.0-hotfix.3/';
const coreHotfixWheel = coreHotfixRoot + 'branespace-0.1.0-py3-none-any.whl';
const verifiedHotfixWheel = coreHotfixWheel + '#sha256=f7478b91f04c6d639df0bc44f11e47672c35e8e2e66e32ddd9162c5f9c63714d';

export const overview: DocPage = {
  slug: 'overview',
  title: 'What is branespace?',
  summary: 'A personal, local-first AI operating space where everything is a plugin.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'branespace is a personal, local-first AI operating space. Plugins provide everything, from new AI capabilities to complete applications, while a small kernel underneath keeps them connected. Models, agents, Memory, computer resources, apps and interfaces all plug in through defined contracts, so you can swap any of them without losing your conversations, artifacts or data.',
    },
    {
      type: 'paragraph',
      text: 'It starts on your own computer. A new install works offline with a bundled SQLite database and a local identity, so you don’t need an account. When you set up a new instance, you can choose PostgreSQL, Oracle, SQL Server or MySQL instead. Teams can run a shared deployment with administrator controls and permissions, and you can join one while keeping your personal space separate.',
    },
    {
      type: 'paragraph',
      text: 'branespace is open source, licensed under AGPL-3.0-only.',
    },
    { type: 'heading', level: 2, text: 'Six ideas behind branespace', id: 'the-compact-mental-model' },
    {
      type: 'table',
      columns: ['Term', 'What it means'],
      rows: [
        ['Brane', 'Anything meaningful in your space, such as a conversation, a file, a model or an agent run. It keeps a lasting identity, its history and its connections.'],
        ['Relation', 'A typed link between two branes.'],
        ['Event', 'A permanent record that something happened. Events are the source of truth.'],
        ['Capability', 'Something a plugin or agent can do. It’s registered with the kernel and governed by permissions.'],
        ['Projection', 'A derived view of retained source data, such as a search index or summary. Its owner manages how it is refreshed or rebuilt.'],
        ['Plugin', 'A replaceable module that provides real behavior through the kernel’s contracts.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'A CRM lead, a memory scope or a device can be a brane too. The kernel doesn’t need to understand any of them. Plugins own that meaning and work together through the kernel, using events, branes, relations, capabilities, projections, policies and streams.',
    },
    { type: 'heading', level: 2, text: 'What you can do', id: 'personal-source-workflows' },
    {
      type: 'list',
      items: [
        'Chat with Basic Inference, Agent or Router profiles, using local or cloud models, Memory and computer use.',
        'Paste files and images, queue prompts while a turn is running, steer a running job, and see the time, tokens and tools behind each turn. Common LaTeX renders as math.',
        'Let an Agent generate images and search the Web when its profile includes those tools.',
        'Give Agents MCP and typed tools, with OAuth sign-in, approvals you can remember per conversation or per profile, and optional filters that check a response before it’s saved.',
        'Import, create, edit and copy skills as plugins. Agents pick them up automatically, and you can call one directly with $name or /name.',
        'Schedule tasks to run once or on a recurring calendar with the Local Scheduler, in a new conversation each time or in the same one.',
        'See related messages from your other conversations, and tell branespace what’s useful with thumbs up or down.',
        'Install application plugins, such as a CRM, with their own records, forms and sandboxed views. Tool results can open as interactive mini-apps, and you can set any card to open only when you click it.',
        'Get approval badges, optional desktop alerts in your browser, and a System → Restart action.',
        'Keep everything in a private local home: conversations, files, settings and agent work (Jobs, Runs and Moves), with a durable history of what happened.',
        'Discover, install, enable and activate plugins as separate steps, with permissions and bindings you can inspect at any time.',
        'Find relevant context across plugins and data sources, with each source ranking its own data where it lives.',
        'Pass responses through a chain of plugin operators before they’re saved (Construction History).',
        'Use the local HTTP API that the Web Shell is built on, with authenticated routes for commands and private data.',
        'Back up a personal instance’s selected database and referenced files. Verify the backup and review an explicit restore to the same instance.',
      ],
    },
    { type: 'heading', level: 2, text: 'Databases and team deployments', id: 'storage-identity-and-managed-use' },
    {
      type: 'paragraph',
      text: 'branespace can keep its data in SQLite, PostgreSQL, Oracle, SQL Server or MySQL, and each has its own driver and setup steps. Team deployments currently cover private conversations, model runs, file attachments and prompt queues. Tools, computer use, Memory, related messages, channels and schedules stay personal for now; sharing a database doesn’t make them team features.',
    },
    {
      type: 'links',
      items: [
        { label: 'Choose Core storage', href: '/storage', description: 'Compare databases, set one up, and learn about accounts, maintenance and recovery.' },
        { label: 'Use Managed Hosts', href: '/managed-hosts', description: 'Keep your personal space separate and join a private team deployment.' },
        { label: 'Understand braneID', href: '/identity', description: 'Sign-in for team deployments, and why personal use needs no account.' },
      ],
    },
    {
      type: 'links',
      items: [
        {
          label: 'Use the conversation workspace',
          href: '/conversation-workspace',
          description: 'Paste files, queue prompts, check activity, turn on alerts and restart.',
        },
        {
          label: 'Work with the Agent in an app',
          href: '/agent-in-apps',
          description: 'Ask for changes to an open document and preview them in the editor.',
        },
        {
          label: 'Schedule a task',
          href: '/scheduled-tasks',
          description: 'Pick instructions, a profile, a time and how conversations are reused.',
        },
        {
          label: 'Use related messages and feedback',
          href: '/related-messages',
          description: 'Explore messages and records in the spatial view, preview results, and rate what’s useful.',
        },
        {
          label: 'Import or create skills',
          href: '/skills',
          description: 'Manage plugin-packaged instructions and call them with $ or /.',
        },
        {
          label: 'Try MCP tools and OAuth',
          href: '/mcp-tools-oauth',
          description: 'Connect a service, add its tools to a profile, and manage approvals and filters.',
        },
      ],
    },
  ],
};

export const statusAndSupport: DocPage = {
  slug: 'status-and-support',
  title: 'Supported platforms',
  summary: 'Where branespace runs, how to install it, and what personal and team deployments include.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Get Started lists the desktop installers currently available for macOS, Linux and Windows. Match the operating-system version and CPU architecture to your computer.',
    },
    { type: 'heading', level: 2, text: 'At a glance' },
    {
      type: 'table',
      columns: ['Area', 'What you get'],
      rows: [
        ['Personal use', 'Works offline with a local identity and SQLite. You choose the models, agents, tools and plugins for each profile.'],
        ['Operating systems', 'macOS, Linux and Windows.'],
        ['Installation', 'Get Started lists the desktop downloads and signed package repositories for your operating system. Developers can also run Core from source.'],
        ['Plugins', 'Browse the releases available from your configured sources. The SDK describes how to build your own.'],
        ['Databases', 'SQLite by default, or PostgreSQL, Oracle, SQL Server or MySQL.'],
        ['Team deployments', 'Private conversations, model runs, attachments and queues, with sign-in run by your administrator. Tools, computer use, Memory, related messages, channels and schedules are personal features for now.'],
        ['Identity', 'Personal use needs no online account. A team member signs in with the deployment’s configured identity provider and needs separate access to join.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Good to know' },
    {
      type: 'list',
      items: [
        'Personal branespace listens only on your own computer. A team deployment is a separate service with TLS and sign-in, so opening your personal instance to the network won’t turn it into one.',
        'Interrupted work stays visible, so you can always see what happened. If branespace can’t tell whether an action went through, it never repeats it on its own, whether after a reconnect, a new sign-in, a restore or a queue resume.',
        'Personal instance backups include the selected database and referenced files. Team deployments and braneID each have a separate operator recovery procedure.',
      ],
    },
    {
      type: 'links',
      items: [
        { label: 'Install branespace', href: '/source-installation', description: 'Install scripts, package managers and building from source.' },
        { label: 'Core storage and recovery', href: '/storage', description: 'Database requirements, backups and maintenance.' },
        { label: 'Managed Hosts', href: '/managed-hosts', description: 'What team deployments include today.' },
        { label: 'Security model', href: '/security', description: 'How permissions, approvals and secrets are protected.' },
      ],
    },
  ],
};

export const sourceInstallation: DocPage = {
  slug: 'source-installation',
  title: 'Install branespace',
  summary: 'Install a personal instance on macOS, Linux or Windows, or build Core from source.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Choose your operating system and CPU on Get Started. After installing the desktop app, open it from the account you’ll use for your workspace.',
    },
    { type: 'links', items: [{ label: 'Choose a desktop download', href: 'https://branespace.ai/get-started', description: 'See the current installers and package managers for each platform.', external: true }] },
    { type: 'heading', level: 2, text: 'macOS' },
    { type: 'paragraph', text: 'On Apple silicon, choose Download for macOS. Open the disk image in Finder, double-click Branespace and choose Install in Applications. For a Terminal installation, run the following command as your ordinary user.' },
    { type: 'code', language: 'shell', code: INSTALLATION.macos },
    { type: 'paragraph', text: 'After installing with the disk image, Homebrew or the script, open Finder → Applications and double-click Branespace. You can also launch it from Terminal.' },
    { type: 'code', language: 'shell', code: 'open -a Branespace' },
    { type: 'heading', level: 2, text: 'Linux' },
    { type: 'paragraph', text: 'On Get Started, match your Linux distribution, release and CPU. Before installing, run uname -r to check the running kernel. Branespace desktop packages require a stable 7.0.x kernel on Ubuntu 24.04 and 26.04, or 6.12.x on CentOS Stream 10 and Red Hat Enterprise Linux 10.3.' },
    { type: 'paragraph', text: 'On a matching system, the following command configures the signed repository and installs Branespace using APT on Ubuntu or DNF 4 on CentOS Stream and Red Hat Enterprise Linux.' },
    { type: 'code', language: 'shell', code: INSTALLATION.linux },
    { type: 'paragraph', text: 'Open your desktop’s Applications menu and search for Branespace. On Ubuntu, press Super, type Branespace and press Enter. To open the same app from a terminal in your desktop session, run this as your normal user.' },
    { type: 'code', language: 'shell', code: '/opt/branespace/bin/branespace-desktop' },
    { type: 'links', items: [{ label: 'Update an existing Ubuntu installation', href: '/source-installation#ubuntu-arm64-onboarding', description: 'Get the onboarding fixes and continue in your existing workspace.' }] },
    { type: 'heading', level: 2, text: 'Windows' },
    { type: 'paragraph', text: 'Find your processor under Settings → System → About → System type, then choose its installer on Get Started. The Windows x64 desktop targets Intel and AMD PCs running Windows 11 23H2 (build 22631) or later. The release owner waived the end-to-end installation check on that hardware for the initial 0.1.0 release. The Chocolatey download is for x64.' },
    { type: 'paragraph', text: 'Run the command for your download in 64-bit administrator Windows PowerShell. It verifies the SHA-256 and timestamped publisher signature before installation. On a new unmanaged PC it uses AllSigned only for this process. Choose Run once if Windows asks about the verified publisher. If a configured policy blocks the script, use your organization’s approved installation route.' },
    { type: 'heading', level: 3, text: 'Windows x64 (Intel or AMD)', id: 'windows-x64' },
    { type: 'code', language: 'powershell', code: INSTALLATION.windows },
    { type: 'heading', level: 3, text: 'Windows on Arm', id: 'windows-arm64' },
    { type: 'paragraph', text: 'Windows 11 in Parallels on an Apple silicon Mac normally uses Arm64. When Get Started offers “Download for Windows on Arm”, use this command for that installer.' },
    { type: 'code', language: 'powershell', code: INSTALLATION.windowsArm64 },
    { type: 'heading', level: 3, text: 'Run a verified download' },
    { type: 'paragraph', text: 'If you already verified the downloaded install.ps1 against the checksum from the official download and the publisher certificate fingerprint above, open 64-bit administrator Windows PowerShell in its administrator-protected folder. When your policy permits the signed script, you can run it directly.' },
    { type: 'code', language: 'powershell', code: INSTALLATION.windowsVerifiedFile },
    { type: 'heading', level: 3, text: 'Open the installed Windows app' },
    { type: 'paragraph', text: 'After installation, close administrator PowerShell. Sign in to your local Windows desktop, open File Explorer, paste the following path into its address bar and press Enter to launch Branespace normally.' },
    { type: 'code', language: 'File Explorer', code: '%ProgramFiles%\\Branespace\\bin\\Branespace.exe' },
    { type: 'paragraph', text: 'If your standard account is outside the Administrators group and setup offers Use Windows PowerShell, select it and choose Save PowerShell choice. Each proposed command needs your approval. Review the full script, arguments and working directory, then choose Approve once or Deny.' },
    { type: 'paragraph', text: 'If you use an administrator account, open Branespace normally from your local desktop. Choose Chat only when Personal setup offers it. Select a provider and chat model, then choose Save and review permissions. You can chat with that model while computer execution stays off.' },
    { type: 'paragraph', text: 'After upgrading an x64 workspace to Windows desktop package revision 3, open System → Settings → Plugins Manager and look under Release changes. Choose Update all to review the available releases, then confirm if you want all the listed changes. This update includes Core Agentic Engine 0.3.48 and Local Windows Computer Provider 0.1.3. The review shows which plugins will be active or enabled afterward. If the Windows provider was only enabled before and you want to use it, open its details, choose Activate, then Confirm activation.' },
    { type: 'paragraph', text: 'If your existing conversation asks for permission after the Engine update, open System → Settings → Onboarding Wizard and choose Review setup permissions. Open Chat with your provider, then View exact permissions to inspect Conversation context. Choose Allow conversation profile if you agree. You can continue in the same conversation. If the composer offers Review Windows PowerShell, use it to inspect and save the computer choice for that Agent.' },
    { type: 'paragraph', text: 'If the installer reports MSVCP140.dll is missing, install Microsoft’s Visual C++ v14 Redistributable for the architecture of your Branespace download.' },
    { type: 'heading', level: 3, text: 'Recover an interrupted Windows update', id: 'windows-update-recovery' },
    { type: 'paragraph', text: 'If PowerShell reports “Native installer exit 75” at “phase=inventory”, an earlier operation may still own the installation. Keep its files in place. The error can show the ID of the newer attempt. The status report can read the original request ID from a retained reservation even if you closed its PowerShell window.' },
    { type: 'paragraph', text: 'The read-only status check is included starting with revision 3 on Windows x64 and revision 1 on Windows on Arm. When Get Started offers the installer for your processor, download it and verify its checksum and timestamped publisher as above. From the download folder, run the following command in ordinary 64-bit Windows PowerShell. For a custom application folder, add the same -ApplicationDirectory you used to install.' },
    { type: 'code', language: 'powershell', code: '.\\install.ps1 -Action Status' },
    { type: 'links', items: [{ label: 'Read-only Windows installer status script', href: 'https://github.com/branespaceai/branespace/blob/b04ebcbf76b5090da4cf55ccf8afd5924724bbff/tools/web_shell/windows/delivery/inspect_pending.ps1', description: 'Open the script in the official Core repository and choose Download raw file.', external: true }] },
    { type: 'paragraph', text: 'For an earlier x64 installation, the pinned status script above provides the same report. Run it from its download folder if your local PowerShell policy permits. Use the same -ApplicationDirectory for a custom installation.' },
    { type: 'code', language: 'powershell', code: '.\\inspect_pending.ps1' },
    { type: 'paragraph', text: 'If the report lists RecoveryInstaller and RepairArguments, download that exact signed installer. Check its timestamped Branespace publisher signature as on first installation. From administrator PowerShell, run the verified script with the displayed arguments and your original application folder. If either field is absent, follow Guidance and keep the retained files.' },
    { type: 'paragraph', text: 'After the package operation settles, open Branespace from your original Windows account and keep the same workspace folder. If database creation was interrupted, choose Check setup status. When Personal storage is ready, choose Open Branespace to continue.' },
    { type: 'paragraph', text: 'If you upgraded from Windows x64 revision 2 and a provider asks for its API key, re-enter it in Branespace from your original Windows account. Revision 3 uses Windows data protection to save the key for that account.' },
    { type: 'heading', level: 3, text: 'Where does the Chocolatey package come from?' },
    { type: 'paragraph', text: 'The signed .nupkg on Get Started comes from Branespace. The local-source command below installs that downloaded package. To use the shorter “choco install branespace” command with the default Chocolatey Community source, that source must be enabled and the version must have passed Community moderation.' },
    { type: 'heading', level: 3, text: 'Windows Core CLI', id: 'windows-core-cli' },
    { type: 'paragraph', text: 'For a new command-line workspace, install 64-bit CPython 3.14 and download the Core 0.1.0 hotfix 3 wheel into an empty folder. Open PowerShell there as your normal user. These commands create an isolated Python environment and a local SQLite workspace, then check its health.' },
    { type: 'links', items: [
      { label: 'Download the Core 0.1.0 hotfix 3 wheel', href: coreHotfixWheel, description: 'Python package for the CLI.', external: true },
      { label: 'Download the hotfix 3 source archive', href: coreHotfixRoot + 'branespace-0.1.0.tar.gz', description: 'Source distribution for the same build.', external: true },
    ] },
    { type: 'code', language: 'powershell', code: 'python -m venv .venv\n.\\.venv\\Scripts\\python.exe -m pip install --no-compile ".\\branespace-0.1.0-py3-none-any.whl[server]"\n.\\.venv\\Scripts\\python.exe -m branespace init --home .\\branespace-data\n.\\.venv\\Scripts\\python.exe -m branespace doctor --home .\\branespace-data' },
    { type: 'paragraph', text: 'To use the local Core API, start the server in the same PowerShell window. Leave it running and open http://127.0.0.1:8765/api/v1/status in your browser to see the workspace health checks.' },
    { type: 'code', language: 'powershell', code: '.\\.venv\\Scripts\\python.exe -m branespace serve --home .\\branespace-data --host 127.0.0.1 --port 8765' },
    { type: 'heading', level: 3, text: 'Upgrade an existing Core CLI workspace', id: 'upgrade-core-cli' },
    { type: 'paragraph', text: 'Stop the running Core server, then open a terminal in your usual workspace folder. The original release and its hotfixes all report Python package version 0.1.0. Use the existing environment with its server dependencies installed and explicitly reinstall the hotfix wheel. Replace the example environment and home paths with the ones you already use. On macOS or Linux, the environment’s interpreter is .venv/bin/python.' },
    { type: 'code', language: 'powershell', code: `.\\.venv\\Scripts\\python.exe -m pip install --no-compile --force-reinstall --no-deps "${verifiedHotfixWheel}"` },
    { type: 'paragraph', text: 'Replacing a standalone Python wheel with pip updates the program files. For an existing Personal SQLite workspace, keep Core stopped and run storage-maintain on that same home to finish the upgrade. Then run doctor and check that storage is ready and the kernel is healthy.' },
    { type: 'code', language: 'powershell', code: '.\\.venv\\Scripts\\python.exe -m branespace storage-maintain --home .\\branespace-data\n.\\.venv\\Scripts\\python.exe -m branespace doctor --home .\\branespace-data' },
    { type: 'paragraph', text: 'Restart Core with your usual serve command and the same home path.' },
    { type: 'heading', level: 2, text: 'First launch', id: 'first-launch' },
    { type: 'paragraph', text: 'In the desktop window, choose Set up Branespace. For a personal workspace, choose Personal in your browser and keep the default SQLite database. On later visits, open the desktop app and choose Open Branespace. To start it automatically when you sign in, choose Enable background startup in the desktop window.' },
    { type: 'heading', level: 3, text: 'Update a Personal desktop workspace', id: 'personal-desktop-updates' },
    { type: 'paragraph', text: 'After you install a desktop package that includes Core 0.1.0 hotfix 2, finish Set up Branespace for a new Personal workspace or choose Open Branespace for an existing one. Once the workspace opens, the app remembers it for future updates. You can leave background startup off. A workspace you stopped stays stopped during updates.' },
    {
      type: 'table',
      columns: ['How you installed Branespace', 'Updating an older Personal workspace'],
      rows: [
        ['Mac disk image, default workspace', 'If you previously paired your SQLite workspace at ~/.branespace, close the installed app window. Open Branespace on the hotfix 2 disk image and choose Update installed Branespace… to begin. If “Remember this workspace for updates?” appears, check the folder shown, choose Remember workspace, then confirm Update. Background startup stays off.'],
        ['Homebrew or a Linux package', 'If the package has already updated and your closed workspace was never remembered, choose Review storage… in the desktop app. In the browser, choose Review storage maintenance…, check that it names your workspace, then choose Apply storage update. Choose Open Branespace once to reopen your history and remember the workspace for future updates.'],
        ['Mac disk image, custom workspace folder', 'If the updater says your workspace has no update registration, select that workspace in the installed hotfix 1 app. Choose Enable background startup, then Stop Branespace… and confirm. Close the installed window. On the hotfix 2 disk image, choose Update installed Branespace… and confirm Update. In the updated app, choose Disable background startup… and confirm to turn startup at login back off.'],
      ],
    },
    { type: 'links', items: [{ label: 'Use a local SQL Server database', href: '/storage#sql-server-setup', description: 'Check the server version, snapshot isolation and login requirements before entering passwords.' }] },
    { type: 'heading', level: 3, text: 'Connect Anthropic and fetch models', id: 'anthropic-setup' },
    { type: 'paragraph', text: 'In the Inference step, choose Anthropic and enter a workspace-scoped Developer API key from the Claude Console. On a fresh connection, leave Base URL at its default and click Fetch models. Branespace supplies the API path. Select a model from the list. Full setup continues to an embedding provider. Chat only takes you directly to Review.' },
    { type: 'paragraph', text: 'Anthropic plugin 0.1.4 also accepts https://api.anthropic.com/ and https://api.anthropic.com/v1/messages. If you still have 0.1.3, enter exactly https://api.anthropic.com, re-enter your API key and click Fetch models. That version rejects a trailing slash and the full Messages URL before contacting Anthropic.' },
    { type: 'paragraph', text: 'If Anthropic came with the desktop, update Branespace first. To check the provider, open System → Settings → Plugins Manager, select Anthropic Provider and open Technical details. If Installed release is 0.1.3 and Source release is 0.1.4, choose Replace release, then Enable, Activate and Confirm activation. When 0.1.4 shows Activated and Loaded, setup can use it.' },
    { type: 'links', items: [{ label: 'Create a Claude API key', href: 'https://platform.claude.com/docs/en/get-api-key', description: 'Create a Developer API key scoped to the workspace whose models you want to use.', external: true }] },
    { type: 'heading', level: 3, text: 'Update an existing Ubuntu installation', id: 'ubuntu-arm64-onboarding' },
    { type: 'paragraph', text: 'Branespace 0.1.0-2 fixes two problems that could interrupt Save and review permissions in the first Ubuntu package. Some ARM64 virtual machines showed HTTP 502 after the local Core crashed. Some desktop sessions showed “Branespace could not publish the bounded onboarding runtime generation” when the Linux Computer plugin tried to start. The update covers Ubuntu 24.04 and 26.04 on ARM64 and Intel or AMD PCs.' },
    { type: 'paragraph', text: 'If you installed Branespace from Get Started, its APT repository is already configured. Run these commands to upgrade your installation and check the installed package revision.' },
    { type: 'code', language: 'shell', code: 'sudo apt update\nsudo apt install --only-upgrade branespace\ndpkg-query -W branespace' },
    { type: 'paragraph', text: 'After the upgrade, open Branespace from Applications as your usual desktop user. Return to the browser profile you used for setup and continue in the same workspace. Your saved provider connections carry over.' },
    { type: 'paragraph', text: 'The updated Ollama plugin uses your Linux home directory for the temporary runtime download. If Ollama 0.1.32 was already active, open System → Settings → Plugins and review the update to 0.1.33 before using it again.' },
    { type: 'links', items: [{ label: 'Review a plugin update', href: '/plugin-updates', description: 'Inspect the proposed version and any settings or permissions that need your review.' }] },
    { type: 'heading', level: 2, text: 'Package managers' },
    {
      type: 'table',
      columns: ['Manager', 'Command', 'Source'],
      rows: [
        ['Homebrew on macOS', 'brew install --cask branespaceai/tap/branespace', 'Choose Homebrew on Get Started for the current project tap. Use Homebrew 7.0.10 or later.'],
        ['Chocolatey on Windows', INSTALLATION.chocolateyLocal, 'Choose the signed Chocolatey package on Get Started, save it in an empty folder and run the command there in 64-bit administrator Windows PowerShell with Chocolatey installed.'],
        ['APT on Ubuntu', 'sudo apt install branespace', 'On a fresh system, run the Linux installer above once. It configures the signed APT repository for your Ubuntu release and CPU and installs Branespace.'],
        ['DNF on Red Hat Enterprise Linux or CentOS Stream', 'sudo dnf install branespace', 'On a fresh system, run the Linux installer above once. It configures the signed DNF repository for your distribution and CPU and installs Branespace.'],
      ],
    },
    { type: 'links', items: [{ label: 'Windows download options', href: 'https://branespace.ai/get-started?platform=windows', description: 'Download the PowerShell installer, the project’s Chocolatey package or the Core CLI.', external: true }] },
    { type: 'heading', level: 2, text: 'Build from source' },
    {
      type: 'paragraph',
      text: 'These commands use a macOS or Linux shell and CPython 3.14 (>=3.14,<3.15). Start from a source checkout and give the source installation its own temporary home.',
    },
    { type: 'heading', level: 3, text: 'Create a disposable home' },
    {
      type: 'code',
      language: 'shell',
      code: `python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -e ".[server]"

export BRANESPACE_DEMO_HOME="$(mktemp -d /tmp/branespace-demo.XXXXXX)"
branespace init --home "$BRANESPACE_DEMO_HOME"
branespace doctor \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins`,
    },
    {
      type: 'paragraph',
      text: 'Installing with pip may download dependencies from your package index. After that, init and doctor create and check a temporary home with its own SQLite database. They don’t activate plugins, contact a model or send any data anywhere. If you want to keep your data, use a private folder outside /tmp.',
    },
    { type: 'heading', level: 3, text: 'Inspect the source catalog' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace plugins list \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins`,
    },
    {
      type: 'paragraph',
      text: 'This lists the plugins found in your source folders together with their install state. Listing them doesn’t load or activate anything.',
    },
    { type: 'heading', level: 3, text: 'Run the personal HTTP node' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace serve \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins \
  --host 127.0.0.1 \
  --port 8765`,
    },
    {
      type: 'paragraph',
      text: 'The read-only status endpoint is at http://127.0.0.1:8765/api/v1/status and needs no sign-in. serve loads and starts the plugins already activated in that home; a fresh home has none. It starts the local API only, not the full Web Shell. Keep it on 127.0.0.1, because team deployments use their own authenticated setup.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Running the Web Shell from source',
      text: 'In source development, the Web Shell runs as its own process next to Core, and you open it with the one-time launch link that Core prints. You may need Node and Vite for this. Leave the proxy, browser pairing and supervisor between them as they are. Installed versions of branespace include the Shell, so none of this setup is needed there.',
    },
    {
      type: 'paragraph',
      text: 'The Core catalog on its own doesn’t include models or Agents. Add the plugin folders for the foundation and providers you want with extra --plugin-source-root options. On a fresh home, onboarding with matching plugin sources activates Core Conversations and Local Vector Relevance and sets up your chosen embedding model. Existing homes need their plugins, settings and permissions reviewed separately. When you test new skills, tools or retrieval, keep Core and the Agentic Engine or provider sources at matching versions.',
    },
    { type: 'heading', level: 3, text: 'Update a source build', id: 'source-updates-and-selected-storage' },
    {
      type: 'paragraph',
      text: 'After you change the source or update an artifact, stop everything that uses the home: Core, its Shell supervisor and any other commands. A developer launch running in the foreground stops with Ctrl+C. Then run maintenance on the same home and storage provider, and restart the way you launched it before.',
    },
    {
      type: 'code',
      language: 'shell',
      code: `branespace storage-maintain --home "$BRANESPACE_DEMO_HOME"
branespace doctor --home "$BRANESPACE_DEMO_HOME"`,
    },
    {
      type: 'paragraph',
      text: 'Run doctor while Core is still stopped, then start Core again. Maintenance keeps your existing database and applies its checked forward migrations. If it’s interrupted, keep the same version and follow its recovery steps instead of swapping in other binaries or starting a new home. This command won’t touch a team deployment’s database, which only its administrator maintains.',
    },
    {
      type: 'links',
      items: [
        { label: 'Choose another Core database', href: '/storage', description: 'Set up a new instance on another database, with driver and account requirements.' },
        { label: 'Set up message retrieval', href: '/related-messages#setup', description: 'Check message indexing, the embedding model and its permissions.' },
      ],
    },
  ],
};

export const managedHosts: DocPage = {
  slug: 'managed-hosts',
  title: 'Personal and Managed Hosts',
  summary: 'Use branespace on your own, or join a team deployment run by your administrator.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Personal branespace needs no braneID or online account, even if you put it on your own remote database. A managed host is different: it’s a team deployment that an administrator runs as a separate service. You sign in to that service, but you never receive its database passwords. Joining one doesn’t upload your personal conversations, merge your identities or change your personal storage.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Shared infrastructure, private resources',
      text: 'Joining a team deployment doesn’t give anyone access to your conversations, files or agents, and administrators don’t get that access automatically either. The people who run the database, servers, keys and backups do need to be trusted. Shared conversations and shared Agents aren’t part of team deployments yet.',
    },
    { type: 'heading', level: 2, text: 'Settings → Managed Hosts', id: 'settings' },
    {
      type: 'table',
      columns: ['Tab', 'What it controls'],
      rows: [
        ['Hosts', 'Import the configuration file your administrator gives you, or paste its JSON. Check the service and identity provider, sign in in your browser and complete the join. You can also see saved connections and sign-in attempts, rejoin or leave.'],
        ['braneID', 'See the identity linked to your managed hosts, and jump to host connections or Registries. This isn’t where public accounts are created.'],
        ['Database', 'See which database this Core uses, with its connection details, Core home, provider and store identity. Open Database maintenance for this home. The database of a team service you’ve joined is its administrator’s job.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Join a managed host', id: 'join' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Get the service configuration and access from your administrator. Set up your local Core and ask them to enroll it before you send team messages.',
        'Open Settings → Managed Hosts → Hosts and import the JSON file, or paste the JSON (up to 24 KiB). The file never contains passwords or tokens, so don’t add any.',
        'Check the service address, identity provider and connection details. Start sign-in in the browser, then click Complete workspace join.',
        'Select the team workspace to see its conversations. Your personal workspace is still there. Closing Settings doesn’t cancel a sign-in you’ve started, so if you’re not sure how it went, check the attempt.',
        'To disconnect, use Leave. Your data stays on the service; leaving doesn’t delete anything.',
      ],
    },
    { type: 'heading', level: 2, text: 'What team deployments include', id: 'scope' },
    {
      type: 'table',
      columns: ['Included', 'Not yet included'],
      rows: [
        ['Private conversations and model runs, carried out by your own enrolled Core.', 'Tools, computer use and shared Agents.'],
        ['Private file attachments, with a check of which model will receive them.', 'Agent attachment features, and file lists, downloads and reuse for completed turns.'],
        ['Prompt queues tied to their conversation and your Core, resumed while you’re signed in.', 'Schedules, channels and queues that run unattended.'],
        ['Private sharing with the models you approve, plus inspection tools for operators.', 'Memory, related messages, and team search and streaming.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Your queue pauses when you sign out, your sign-in expires or is replaced, the session is lost, or your Core restarts. Sign in again, check what happened and click Resume; signing in alone doesn’t restart the queue. Work that had already started carries on where it was. A lost session doesn’t mean a model call stopped, and Resume never repeats a handoff whose outcome is unclear.',
    },
    { type: 'heading', level: 2, text: 'Service ownership and recovery', id: 'ownership' },
    {
      type: 'paragraph',
      text: 'Each team deployment is owned by one designated service. Its operator chooses the database, sets up identity, enrolls each member’s Core and runs maintenance. Everyday credentials can’t change the schema, and members’ apps never run migrations or take over when the service is down.',
    },
    {
      type: 'paragraph',
      text: 'To recover, the operator restores the same deployment during maintenance, and branespace starts a new history generation. The operator reviews newer or unresolved work, keeps deleted items deleted and clears outstanding records before reopening with fresh access. A restore doesn’t undo or repeat anything that happened outside branespace. Moving or cloning a deployment, automatic failover and recovery when the latest history is missing aren’t supported.',
    },
    {
      type: 'links',
      items: [
        { label: 'Core database setup and maintenance', href: '/storage', description: 'Supported databases, account roles and recovery.' },
        { label: 'Identity', href: '/identity', description: 'How accounts work and what signing in does and doesn’t grant.' },
        { label: 'Conversation workspace', href: '/conversation-workspace', description: 'Team queues, attachments and your personal conversation tools.' },
        { label: 'Supported platforms', href: '/status-and-support', description: 'Operating systems, installation and what each deployment includes.' },
      ],
    },
  ],
};

export const coreStorage: DocPage = {
  slug: 'storage',
  title: 'Core database setup and recovery',
  summary: 'Choose a database for a new instance, keep its passwords safe, and know who maintains it.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'branespace keeps its core data in SQLite by default, and SQLite comes bundled. When you set up a new personal instance, you can choose PostgreSQL, Oracle, SQL Server or MySQL instead, and administrators choose one when they set up a team deployment. There’s no tool yet for moving an existing instance from one database engine to another.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Three separate storage choices',
      text: 'The selected Core database holds events, Core-local plugin records and the Local Vector conversation-search projection. For example, Simple CRM in Core-local mode keeps accounts as typed records there. A plugin can also use a separately selected data authority. File bytes and OS-vault credentials have their own storage. Selecting a remote database for personal Core does not create a managed team service.',
    },
    { type: 'heading', level: 2, text: 'Supported databases', id: 'engines' },
    {
      type: 'table',
      columns: ['Engine', 'Driver', 'Notes'],
      rows: [
        ['SQLite', 'Bundled', 'The default, for personal use only. There’s nothing to set up: no database accounts and no braneID.'],
        ['PostgreSQL', 'psycopg[binary] 3.3.6 (postgres extra)', 'Personal or team deployments.'],
        ['Oracle', 'python-oracledb 26.0.1 (oracle extra)', 'Oracle 23, for personal or team deployments. TLS needs a TCPS listener.'],
        ['SQL Server', 'pyodbc 5.3.0 (sqlserver extra), plus a driver manager and Microsoft ODBC Driver 18.1 or later', 'SQL Server 2025, for personal or team deployments. If the ODBC driver is missing, setup still lists SQL Server but shows what’s missing.'],
        ['MySQL', 'PyMySQL 1.2.3 (mysql extra)', 'MySQL 8.4, for personal or team deployments.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'PostgreSQL, Oracle and MySQL need their Python driver wherever Core runs, and SQL Server also needs its ODBC driver. Storage adapters that come as separate packages have to be admitted with storage-provider admit first, which is a separate step from activating ordinary plugins. These five adapters are for Core only; braneID has its own storage options.',
    },
    { type: 'heading', level: 2, text: 'Set up a new database', id: 'setup' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Database setup opens when you launch branespace on a fresh home, before Core starts. It only opens from a trusted local launch, so a bookmark or a braneID sign-in can’t open it. Choose Personal, or Managed team service if you’re the administrator setting that service up.',
        'Keep local SQLite for a zero-configuration start, or pick a server database. For a server database, ask your database administrator to create an empty Core namespace and two accounts first: one for runtime and one for migrations. branespace doesn’t create database logins itself.',
        'Enter the host without a URL scheme or port, then the port, then the database or schema fields for your engine. Passwords go only in the password fields.',
        'Check Connection security, then click Test connection. The test uses your details once and saves nothing. Passing it is a good sign, but Create still runs its own checks.',
        'Review your choices and click Create. Passwords are saved in the OS vault on the computer running Core, and Core keeps only references to them. When everything is ready, click Continue to branespace and finish the usual model and plugin setup.',
      ],
    },
    {
      type: 'paragraph',
      text: 'If setup is interrupted, reopen it and check the saved attempt before trying again. Closing the browser doesn’t necessarily stop an operation that has already started, so don’t create storage or replace credentials again until you know what happened. If the database is unreachable or isn’t the one branespace expects, setup stops; it never quietly creates a new SQLite home instead.',
    },
    { type: 'heading', level: 2, text: 'Account and destination fields', id: 'accounts' },
    {
      type: 'table',
      columns: ['Adapter', 'Fields to tell apart'],
      rows: [
        ['PostgreSQL', 'Database name is the existing database; Core namespace is the schema dedicated to branespace. The runtime and migration accounts are different logins.'],
        ['Oracle', 'Service name picks a database service or PDB; SID picks an instance and can’t pick a PDB. The Core schema owner must be the migration account. Use a separate, restricted runtime account.'],
        ['SQL Server', 'Core database and Core schema are different things. Create separate runtime and migration logins. You can enter a Certificate DNS name that differs from the connection host.'],
        ['MySQL', 'The Core database is dedicated to this instance. Each account’s host pattern is the host part of user@host, not the database server’s address, so enter the pattern that was actually set up.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'The runtime account is a restricted login that Core uses for everyday reads and writes. It works on the same database, not a second copy. The migration account handles setup and schema changes, and Core never uses it for normal work. Ask your database owner to grant exactly what the adapter needs; setup rejects runtime accounts with DBA or schema-changing privileges.',
    },
    {
      type: 'paragraph',
      text: 'For Oracle, use the service name your administrator gives you (for example FREEPDB1 for a suitable PDB), and choose SID only if your connection details name one. Schema-owner and account names use uppercase letters, digits and underscores. The schema owner and the migration account are the same dedicated user, and the runtime user is a different one. Don’t use SYS, SYSTEM or PUBLIC. The provisioning SQL depends on your deployment, so follow the current guidance for your database.',
    },
    { type: 'heading', level: 2, text: 'Set up SQL Server', id: 'sql-server-setup' },
    { type: 'paragraph', text: 'Use SQL Server 2025 (major version 17) with an empty database dedicated to this Branespace instance, the dbo schema and snapshot isolation enabled. Install Microsoft ODBC Driver 18 for SQL Server, version 18.1 or later, on the computer running Branespace. Enter the TCP host and port separately. For a named instance, use its configured TCP port.' },
    { type: 'paragraph', text: 'Connect to the intended database with your usual SQL client and run this read-only check. The expected results are 17 and ON. If snapshot isolation is off, ask the database owner to enable ALLOW_SNAPSHOT_ISOLATION on that database.' },
    { type: 'code', language: 'sql', code: "SELECT CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) AS server_major,\n       snapshot_isolation_state_desc\nFROM sys.databases\nWHERE database_id = DB_ID();" },
    { type: 'paragraph', text: 'Create separate SQL logins with passwords. The migration login must own the database. Membership in the db_owner role alone is insufficient. Give the runtime login only its required everyday access. In Branespace, Test connection checks these prerequisites along with the connection itself. A login that works in another SQL client can still fail one of these checks.' },
    { type: 'heading', level: 2, text: 'Connection security and passwords', id: 'connection-security' },
    {
      type: 'paragraph',
      text: 'TLS is on by default. It checks that you’re talking to the right database server and encrypts the connection, using your database driver’s trust settings. A password proves who you are to the server but says nothing about who the server is, so you need both. If your organization uses a private certificate authority, PostgreSQL, Oracle and MySQL setup lets you import its public CA certificate as PEM, and branespace records its checksum. Import the public certificate only, never a private key. Oracle TLS needs a TCPS listener.',
    },
    {
      type: 'paragraph',
      text: 'SQL Server uses the system certificate store on the computer running Core, so the administrator installs a private CA there instead of uploading it during setup. If you fill in the optional Certificate DNS name, it must match the server’s certificate. branespace never turns certificate checks off to get a connection working.',
    },
    {
      type: 'paragraph',
      text: 'Personal setup also has a Local TCP · this computer only option for databases at localhost, 127.0.0.1 or ::1. It’s unencrypted, works only on this computer, and you have to pick it yourself. Every other database connection, including all team deployments, uses verified TLS. Keep in mind that Local TCP can’t protect you from other software running under your own user account.',
    },
    {
      type: 'paragraph',
      text: 'Passwords you type stay in memory until you click Create; Test connection doesn’t save them. Create stores them in your OS vault. Passwords, and connection strings that contain them, never go into settings, URLs, logs, prompts or configuration exports. Runtime and migration passwords are stored separately, and if the vault isn’t available, branespace shows you how to recover instead of falling back to plain text.',
    },
    { type: 'heading', level: 2, text: 'Maintenance belongs to the instance owner', id: 'maintenance' },
    {
      type: 'paragraph',
      text: 'Settings → Managed Hosts → Database shows which database this Core uses. For a standalone Core installed with pip, stop Core and its supervisor for that home, run storage-maintain, then restart Core and check the database.',
    },
    { type: 'links', items: [{ label: 'Update a Personal desktop workspace', href: '/source-installation#personal-desktop-updates', description: 'Find the steps for a Mac disk image, Homebrew or a Linux package.' }] },
    {
      type: 'paragraph',
      text: 'A team deployment is maintained only by its operator. The operator drains the service, and the database blocks other transactions and schema changes while maintenance runs. Runtime accounts and members’ apps can’t migrate the shared database, and neither can an administrator who is simply signed in. If a migration fails or is interrupted, its recovery steps stay visible. Reinstalling an older version doesn’t roll the schema back.',
    },
    { type: 'heading', level: 2, text: 'Backup and recovery', id: 'recovery' },
    {
      type: 'table',
      columns: ['Setup', 'How recovery works'],
      rows: [
        ['Personal instance', 'Use branespace backup create with SQLite, PostgreSQL, Oracle, SQL Server or MySQL. The backup includes the selected database, referenced files and required non-secret startup configuration. Keep the recovery directory, secret vault and any separate plugin-owned databases under their own backup arrangements.'],
        ['Registered background instance', 'Backup pauses an idle instance and then restarts it. An active job postpones backup. A stopped instance stays stopped. Registered macOS instances also offer Back up… in the native app.'],
        ['Development instance', 'Stop the instance. On first backup, supply --admission-directory with a new private location outside the instance home and backup. Keep this directory for verification and recovery. Remote adapters need their configured maintenance access and native utilities.'],
        ['Team deployment', 'The operator restores the same deployment during maintenance. branespace starts a new history generation, keeps newer or unresolved work for review, and needs fresh access before reopening. A restore never repeats actions that already happened. The exact tools vary by database.'],
        ['braneID', 'Recovered separately by its operator. Restoring Core doesn’t restore braneID. Passwords are kept only when current records confirm them, and old sessions, one-time codes and signing keys never come back from a backup.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Verify a backup with branespace backup verify while the instance is stopped. To restore to the same instance and database, use backup restore prepare to take a safety copy, inspect the saved attempt and all review pages, then apply with the review digest. If replacement is unconfirmed, use backup restore reconcile on the same attempt. A successful restore starts a new history and requires fresh browser pairing.',
    },
    {
      type: 'links',
      items: [
        { label: 'Personal and Managed Hosts', href: '/managed-hosts', description: 'Joining a team deployment, private conversations and who runs the service.' },
        { label: 'Identity and recovery', href: '/identity', description: 'How braneID works and how it’s recovered.' },
        { label: 'Install branespace', href: '/source-installation', description: 'Install scripts, package managers and building from source.' },
        { label: 'Supported platforms', href: '/status-and-support', description: 'Operating systems, installation and what each deployment includes.' },
      ],
    },
  ],
};

export const pluginArchitecture: DocPage = {
  slug: 'plugin-architecture',
  title: 'Plugin architecture',
  summary: 'Plugins provide the real behavior; the kernel keeps the contracts, permissions and lifecycle.',
  availability: 'source',
  blocks: [
    {
      type: 'code',
      language: 'text',
      code: `source discovery
  -> install
  -> enable
  -> activate contracts
  -> runtime load
  -> mount / start
  -> operation-specific selection and authority`,
    },
    {
      type: 'paragraph',
      text: 'Every step in that chain is separate. A plugin can reach your content only after it has been installed, enabled, activated, loaded, selected for the task and granted permission, and none of those steps happens just because another one did.',
    },
    { type: 'heading', level: 2, text: 'Communication rule' },
    {
      type: 'paragraph',
      text: 'Plugins talk to each other only through the kernel: capabilities, events, branes, typed relations, projections, policies, settings and streams. A plugin never imports another plugin’s code, shares hidden state with it or writes to its tables. That’s what keeps every plugin replaceable.',
    },
    { type: 'heading', level: 2, text: 'Normal and Alternate law', id: 'operational-status' },
    {
      type: 'paragraph',
      text: 'branespace tracks operational problems the same way for every plugin. Normal means the status is complete and there are no unresolved failures. Alternate means a failure is still active, while everything it doesn’t affect keeps working. If the status can’t be read completely, it shows Status unavailable, never Normal. Neither state is a health check of every installed plugin.',
    },
    {
      type: 'table',
      columns: ['Who', 'Responsibility'],
      rows: [
        ['Plugin', 'Reports what happened through its contract. It never sets the status itself.'],
        ['Contract owner', 'Checks failure and recovery reports for the affected scope and publishes them to the shared lifecycle.'],
        ['Kernel', 'Matches each report to the right issue and revision, keeps the event history, and resolves only the issue that actually recovered.'],
        ['Status backend and dialog', 'Shows the current state and the available actions. They leave plugin protocols and recovery decisions to their owners.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'The shared status code treats every plugin the same way. A plugin ID can appear as a label or show where something came from, but it can’t trigger special clearing behavior, so adding a new provider for an existing contract needs no change to shared code.',
    },
    {
      type: 'paragraph',
      text: 'When normal work proves that something has recovered, the contract owner publishes that automatically. The lifecycle checks the issue’s revision, so a late result can’t clear a newer failure. If a plugin’s recovery reporting is missing, the fix belongs in its contract, not in a special dismiss button. Refresh and Continue only read and navigate; they don’t repair anything.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Recovery needs proof',
      text: 'Each operation path needs its own reporting and recovery wiring. A plugin that’s installed and running hasn’t necessarily recovered from an earlier failure. An issue can stay active when its history is incomplete or an effect is uncertain, and a later success can’t stand in for that proof or allow a retry. Recovery actions defined by an owner still follow their own contracts and permissions.',
    },
    { type: 'heading', level: 2, text: 'Plugin shapes' },
    {
      type: 'list',
      items: [
        'A manifest declares a plugin’s vocabulary: branes, relations, events, projections, streams, settings, capabilities, domain records, presentations, views, semantic facets, relevance routes, connections and authority. Declaring something doesn’t run anything.',
        'A runtime provider implements an existing contract, such as a model, Memory, computer use, a native tool, external records, relevance or public-text filtering.',
        'A skill-only plugin packages a SKILL.md and its supporting files, with no code to run. Once it’s enabled and activated, its skills are available to your conversation Agent Profiles automatically.',
        'A semantic source declares its event and projection types without running anything at activation. Core Conversations works this way for messages.',
        'A plugin can define its own transformation contract and register Construction History operators for it, run from the trusted local CLI.',
        'A CRM, ERP or any other application can combine its own record types, forms rendered by branespace, a sandboxed view that asks for consent, local or external data ownership, and relevance declarations.',
        'Plugin-local record ownership has a stable contract, but there’s no general way yet for external plugins to register a runtime for it.',
      ],
    },
    {
      type: 'note',
      tone: 'info',
      title: 'First-party code follows the same boundary',
      text: 'Features that the branespace team ships are plugins too. Shipping something first-party never moves it into the kernel.',
    },
  ],
};
