# Publish qualified native application downloads

Run this after release qualification with the exact approved Web main revision. The qualified native bytes, their independently verified signing receipts and the separately approved release selection are operator inputs. The shell bootstrap is public at `https://branespace.ai/install.sh` and PowerShell is at `https://branespace.ai/install.ps1`. The release selection names the stable version and packaging revision, for example `0.1.0/1`.

To publish macOS and Windows at different packaging revisions of the same stable version, add an explicit pair to the private sources file, for example `"desktopRevisions": {"macos": 2, "windows": 1}`. Keep the existing `--install-release` base when advancing one platform. Supply the newly qualified sources for that platform. The final store verifies both selected direct offers and any selected managed packages against their production advisories. It also checks the immutable files and macOS bootstrap. The protected version-2 selection and its store receipt bind both numbers. Reverse the pair for a Windows-first publication. A later Linux-only legacy selection at the same base retains the already active pair. To change either desktop alias after that, supply the explicit pair. Existing versioned URLs remain usable.

The Chocolatey download uses the selected Windows revision’s project-signed package and its four companion files. The Homebrew link follows the separately verified public tap recipe and its exact managed image. A new direct Mac revision can be offered while the verified earlier tap is still available in the active advisory.

## Prepare the private inputs

Use locked Node 24.16.0 and npm 11.13.0 on a POSIX operator host, from the Web repository after `npm ci`. Keep controls and receipts in a mode-0700 owner directory. Controls must be private regular files. Set `umask 077` and use new paths for each attempt.

Capture the exact current contents of the active Site download map in `$BASE`. Inspect the immutable Worker version selected by its active deployment. If there is no map binding, write exactly `{"schemaVersion":1,"files":[]}` without a trailing newline. For the legacy inline binding preserve its exact bytes. For a `sha256:<digest>` binding obtain the complete R2 object `sha256/<digest>` and check its SHA-256 first.

Provide `$SOURCES` as a JSON object with `schemaVersion: 1` and a `platforms` array. Its records use absolute, direct paths. Each platform has its own independently verified native observations. A caller may supply multiple architecture/format records. A duplicated public path must have identical bytes.

| Platform | Required fields besides `platform` |
| --- | --- |
| `macos` | `owner` (`direct` or `homebrew`), `notarization` (Core’s post-staple result), `package` (Core’s sealed package.json), `image` (the stapled DMG), `imageUrl`, `teamId` (the independently selected Apple Team ID), and `advisory` (described below). The direct row also requires its versioned `installer` script. A historical row containing only `notarization`, `image`, `installer`, `imageUrl` and `teamId` can still supply its original direct download. |
| `linux` | `repository` (Core's signed production repository.json), `public` (its public data directory), `installer`, `fingerprint` (independently selected uppercase OpenPGP fingerprint). Supply the prepared APT and DNF rows for the architectures actually qualified. |
| `windows` | `verification` (native full-payload verification), `payload` (directory containing payload.json, payload.cat, application.zip and BranespaceInstaller.exe), `installer` (the final Authenticode-signed install.ps1), `unsignedInstaller` (the independently rendered original), `bootstrapVerification` (Core's native `verify_bootstrap.ps1` observation for those exact files), `signerSha256` (independently selected publisher certificate SHA-256 pins) |
| `windows` with `owner: "direct"` or `"chocolatey"` | The Windows fields above plus `owner` and `advisory`. For Chocolatey also provide `package` (final signed .nupkg), `packageVerification` (Core's native NuGet author and timestamp observation from observe.ps1) and the recipe's embedded `tools/branespace.ps1` as `installer`. |

The Windows manifest contains the signed installer's byte count. Core's native observation binds its digest and both Authenticode signers. The Mac receipt must report the accepted, stapled bytes. Linux uses Core's `production-signing` result for the stable `branespace` package. For a live installation, complete the native checks on each OS and CPU advertised.

Each explicitly owned Windows source binds its signed application archive to its protected `distribution.json`, compatibility record and lock. The private `advisory` object names these files as `distribution`, `compatibility` and `lock`, plus the final shared `index` and any previously active `previous` index. Prepare the initial mapping with `--preview-payloads`. Run the index preparer in owner order with `--windows-manifest`, `--windows-owner direct` or `--windows-owner chocolatey` and `--production-distribution`. Supply each preceding result as `--previous` to the next preparer invocation. Both source rows use the same final index path and the same previously active index when one exists.

The five Chocolatey files are stored beneath `/downloads/windows/production/<core-version>/x86_64/<revision>/chocolatey/`. They are the signed recipe, its manifest, catalog, application archive and native installer. For Core `0.1.0` revision 1, the recipe filename is `branespace.0.1.0.1.nupkg`. The release may link this file for an explicit local-folder installation. Publishing a searchable Chocolatey Community Repository package is a later maintainer operation with its own approval.

New APT packages have one source record for each supported distribution and CPU. Core reads `apt_distribution` from the native package. It must be `ubuntu/24.04`, `ubuntu/26.04`, or `debian/13`. Each repository lives at `/downloads/linux/production/apt/<distribution>/<arm64|x86_64>/`. Each architecture's installer pins the exact set of distributions supplied together in this run. Use the system `/usr/bin/tar` on the publication host. The operator reads the control stanza from each actual DEB, compares it with `Packages`, verifies both plain and gzip indexes against their by-hash files and signed `Release` inventory, and checks `InRelease` against the approved bytes. Core's native signing verification and the separately approved selection authenticate these inputs. All feeds use the same selected signing key.

CentOS Stream 10 uses `/downloads/linux/production/dnf/centos/10/<arch>/` for its two signed RPMs. Red Hat Enterprise Linux 10.3 on x86_64 uses `/downloads/linux/production/dnf/rhel/10.3/x86_64/`. Supply each distribution's native report with its `transaction_helper`, `dnf4_library_sha256` and `dnf_distribution`. The publication host uses `/usr/bin/python3` and its standard XML parser to verify that the signed catalog and primary metadata select the application, its matching helper and the expected exact-version dependency. Core verifies both RPM signatures. Each per-architecture installer must pin the selected distributions in `DNF_DISTRIBUTIONS`. Portable DNF5 and previously selected generic feeds keep their existing paths.

For each CPU, select the native feeds the release will publish. For an Ubuntu 24.04 and CentOS Stream 10 release, render one per-CPU Core installer with `--apt-distribution ubuntu/24.04 --dnf-distribution centos/10` and supply both signed native reports. To include a qualified RHEL 10.3 x86_64 feed, also pass `--dnf-distribution rhel/10.3` on x86_64 and supply the matching report. Add `--generic-feed dnf5` when the release also includes a portable DNF5 repository. For DNF5 alone, use that flag without a distribution. The publisher requires a corresponding native report for every reachable feed, including the implicit fallbacks of older scripts. Existing portable APT installations retain their original download and update coordinates. New production DEBs require a verified distribution. The public bootstrap offers only CPUs with a mapped installer.

To advance a Linux package independently, add `linuxInstallers` to `$SOURCES` for the architectures being changed. For example, `{"arm64":{"bootstrap":2,"apt":2,"dnf":1}}` selects bootstrap revision 2 on ARM64, Debian packages at revision 2 and RPM packages at revision 1. Supply a stock installer with those exact pins and the verified repository for each feed it reaches. Use the existing global `--install-release` while advancing an individual architecture. The approved map binds `/downloads/linux/production/install/<version>/<arch>/current/install.sh` to the exact bytes at `<revision>/install.sh` in the same directory. The ordinary bootstrap fetches the immutable URL.

For an APT packaging revision, supply the native report's `apt_predecessor` with the immediately preceding package's exact `version`, `sha256` and `size` from the same upstream release. The active signed index identifies the full history for that distribution and CPU. Prepend the new stanza and preserve the original index bytes, DEBs and by-hash files. The current package uses `input_package_sha256`. Prepare its update advisory with the new native revision and the active advisory as `previous`. A retained RPM row can use its existing signed repository and active advisory.

Prepare the proposed public map offline.

```bash
node tools/production/application-files.mjs --preview --sources "$SOURCES" \
  --base "$BASE" --install-release "$VERSION/$REVISION" --workspace "$NEW_PREVIEW"
```

The preview writes `APPLICATION_DOWNLOADS.json` and `selection.json`.

### Prepare the macOS downloads and Homebrew tap

Prepare and sign one app per installation owner with Core’s app builder, using `--installation-owner direct` or `--installation-owner homebrew`. Keep each sealed app, its package.json, and its independent Apple submission, acceptance and stapling results together. The package records the exact protected distribution bytes and signed native helper. The Apple result connects the submitted DMG digest to the final stapled DMG digest. An earlier direct package can supply the historical direct download. A new owner-specific offer requires a package record that identifies the signed owner.

Both owners share `/downloads/<version>/macos-<minimum>/<arch>/<revision>/`. Place the direct image at `Branespace.dmg` and the Homebrew image at `homebrew/Branespace.dmg`. For each source row, use the protected `distribution.json`, `release/shell-compatibility.json` and `release/compatibility-lock.json` from its own signed app for `advisory.distribution`, `advisory.compatibility` and `advisory.lock`. Set both `advisory.index` paths to the same final index file in an owner-private directory. If the index is already live, set both `advisory.previous` paths to its exact active bytes.

Use `--preview-payloads` with the same options as `--preview` to obtain the offline download map before the index exists. Run the following command for each owner in the order of the source rows.

```bash
node apps/site/scripts/prepare-update-index.mjs --map "$PAYLOAD_PREVIEW/APPLICATION_DOWNLOADS.json" \
  --image "$OWNER_IMAGE_PATH" --macos-owner "$OWNER" --compatibility "$OWNER_COMPATIBILITY" \
  --lock "$OWNER_LOCK" --production-distribution "$OWNER_DISTRIBUTION" \
  --track stable --revision "$REVISION" --workspace "$OWNER_INDEX_WORKSPACE"
```

For the first owner, include `--previous "$ACTIVE_INDEX"` when the coordinate is already live. For the second owner, pass the first owner’s `index.json` as `--previous`. Use the resulting index as the common `advisory.index` and run the normal `--preview`. The publisher verifies the combined offers against both sealed distributions and the active index before admitting the release selection.

For the project tap, render `Casks/branespace.rb` with Core’s `tools/web_shell/delivery/macos_installer.py`. Supply the Homebrew app’s `--release`, `--expected-compatibility-sha256`, `--bundle-build`, `--team-id`, `--homebrew-cask`, signed `--package-helper`, `--package-record`, `--distribution`, `--notarization-result`, final `--image`, exact production `--image-url` and a fresh `--output` path. Review the rendered cask and confirm its version has the form `0.1.0,1`, which lets Homebrew distinguish new bundle revisions.

Once HTTPS GET and HEAD return the approved image and the native install, update and uninstall checks pass, publish the reviewed recipe to the project-operated `branespaceai/homebrew-tap` during the approved package-manager release step. Homebrew 7.0.10 or later can then run `brew install --cask branespaceai/tap/branespace` and `brew upgrade --cask branespaceai/tap/branespace`. A submission to the central Homebrew cask collection has its own acceptance process. [Homebrew taps](https://docs.brew.sh/Taps) · [Homebrew cask acceptance](https://docs.brew.sh/Acceptable-Casks)

### Prepare a native Linux update offer

Use the first preview's map, the same native repository, and the protected `distribution.json`, `release/shell-compatibility.json` and `release/compatibility-lock.json` from that application. For a refresh, supply `--previous "$CURRENT_INDEX"` containing the exact bytes at this advisory's active map coordinate.

```bash
node apps/site/scripts/prepare-update-index.mjs --map "$NEW_PREVIEW/APPLICATION_DOWNLOADS.json" \
  --linux-repository "$REPOSITORY" --compatibility "$COMPATIBILITY" --lock "$LOCK" \
  --production-distribution "$DISTRIBUTION" --track stable --revision "$REVISION" --workspace "$NEW_INDEX"
```

Add an `advisory` object to the corresponding Linux row in `$SOURCES`. Its `compatibility`, `lock`, `distribution`, and `index` fields are absolute paths to those three controls and `$NEW_INDEX/index.json`. Include `previous` whenever the coordinate already exists. Rerun the preview into a new directory with these inputs. The publisher reconstructs the exact index from the protected application, compatibility lock, native report and active advisory. In a scoped index, `linux_distribution` binds every offer to its exact native installer owner, distribution, CPU and immutable package bytes.

Ubuntu 24.04 on arm64, for example, checks `/downloads/updates/v1/stable/linux/apt/ubuntu/24.04/arm64.json`. CentOS Stream 10 on x86_64 checks `/downloads/updates/v1/stable/linux/dnf/centos/10/x86_64.json`. RHEL 10.3 on x86_64 checks `/downloads/updates/v1/stable/linux/dnf/rhel/10.3/x86_64.json`. Portable DNF5 checks the existing `/downloads/updates/v1/stable/linux/x86_64.json`. A generic advisory can only select package files under the original generic coordinate. Publish offers only for independently qualified hosts.

Final storage requires every scoped repository to have a mapped advisory. An existing active advisory can be retained when its R2 bytes contain the exact selected release, revision, compatibility hash and package. Native-only previews remain available for preparing those controls.

Review the final map against the independently obtained canonical native release records, including every script, feed index, advisory and native package. The protected release authority must approve the exact SHA-256 of the selection. It binds the install version/revision, prior map SHA-256 and selected public-map SHA-256. Convey that digest independently to the publisher as `$APPROVED_SHA256`. A value freshly computed by the uploader from its own proposed file is insufficient.

## Store and reconcile the exact bytes

Put the production account's static R2 S3 credentials in an owner-only regular `$CREDENTIALS` file under the named `[branespace-releases-production]` profile with `aws_access_key_id` and `aws_secret_access_key`. Supply credentials that can read/write the private `branespace-app-releases` bucket. The CLI pins the Cloudflare account, bucket and region, and sends one conditional PUT for a missing content digest.

```bash
node tools/production/application-files.mjs --sources "$SOURCES" --base "$BASE" \
  --selection "$APPROVED_SELECTION" --selection-sha256 "$APPROVED_SHA256" \
  --credentials "$CREDENTIALS" --workspace "$NEW_ATTEMPT"
```

Every selected native source must match its observation before any R2 request. The store verifies the size, SHA-256 checksum metadata and full GET bytes for every mapped object and the map itself. The successful result identifies both the native release and its `sha256:<digest>` map binding. Keeping the full map in the existing R2 bucket lets the Site read up to 64 KiB under this digest without exceeding Cloudflare's 5 KB environment-variable limit. [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/#environment-variables)

If a PUT acknowledgement is missing, read the object's own receipt. Existing immutable coordinates retain their original bytes. Reconcile the original attempt before preparing another one.

```bash
node tools/production/application-files.mjs --inspect "$NEW_ATTEMPT/receipts/$DIGEST.jsonl" \
  --credentials "$CREDENTIALS"
```

The map's own receipt is named `download-map.jsonl`. Preserve the original attempt directory. An absent point-in-time read after an uncertain write cannot prove a pending request will never finish.

### Use the protected GitHub publisher

Give **Store qualified native downloads** a dedicated [R2 access key](https://developers.cloudflare.com/r2/api/tokens/) with object read access to `branespace-app-releases-staging` and object read/write access to `branespace-app-releases`. Store the key ID and secret separately in the GitHub production environment as `NATIVE_R2_ACCESS_KEY_ID` and `NATIVE_R2_SECRET_ACCESS_KEY`. Keep the Worker deployment token separate.

Run **check** on the exact Web main revision to verify the active production map over S3. Staging reads and production writes are verified during **store**.

For **store**, stage the reviewed input archive in the private application staging bucket under its SHA-256. Set the production environment variable `APPROVED_NATIVE_STORE` to the independently verified archive SHA-256 and length (`archive`, `bytes`), predecessor map (`base`), candidate map (`map`), selection SHA-256 (`selection`) and route count (`paths`). The job compares the predecessor with the active Site selection, reproduces the preview, and runs the same native publisher described above. Download its receipts and clear the approval variable after checking them. An interrupted write uses the original object receipts for reconciliation.

## Activate and read back

Use the normal **Production Workers** Site workflow once to put the reviewed Worker and its custom apex domain in service. Set the protected GitHub production environment's two public variables to the exact approved selection bytes (base64) and successful store result. Check the final canonical Core, Plugins and Web revisions before dispatch.

```bash
base64 < "$APPROVED_SELECTION" | tr -d '\n' | \
  gh variable set SITE_APPROVED_SELECTION_BASE64 --repo branespaceai/branespace_web --env production
gh variable set SITE_NATIVE_STORE_RECEIPT --repo branespaceai/branespace_web --env production < "$NEW_ATTEMPT/result.json"
gh workflow run production-workers.yml --repo branespaceai/branespace_web --ref main \
  -f app=site -f revision="$WEB_REV" -f apply_migrations=false -f site_selection_sha256="$APPROVED_SHA256"
```

The store reads every selected APT distribution catalog back from R2, including any retained from the active map, and records their earliest signed expiry in its receipt. Refresh affected catalogs and obtain a new selection if that time passes. The workflow checks the selected digest, store receipt and live base before uploading. It checks the candidate's bindings, source revision and catalog freshness and rereads the active deployment before advancing exactly that version to 100%. It logs the version and deployment IDs before and after activation. Keep other production writers serialized during this ceremony. The version API provides no atomic compare-and-swap with an unrelated administrator. On interruption, inspect recorded IDs and current traffic before any retry.

Use HTTPS GET and HEAD on the bootstrap URLs and fetch each mapped file in full. Compare observed sizes and digests with the approved map, check the returned versioned URLs, and run the native installation on each supported host. The Linux bootstrap selects the native CPU; the pinned installer chooses and verifies APT or DNF. Any native store or package-manager submission has its own independent approval and receipt.
